const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const requireCsrf = require('../middleware/requireCsrf');
const { discoverProfiles } = require('../services/discovery');

const MODES = new Set([
  'dating',
  'friends',
  'study_buddy',
  'organizations',
]);

module.exports = function createProfileRoutes(pool) {
  const router = express.Router();

  router.use(requireAuth);
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/details', async (req, res, next) => {
    try {
        const [rows] = await pool.execute(
            'SELECT gender FROM user_details WHERE user_id = ?',
            [req.session.userId],
        );

        res.json({
            details: {
                gender: rows[0]?.gender ?? null,
            },
        });
    } catch (error) {
        next(error);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const [profiles] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, mode,
                display_name AS displayName, bio, is_active AS isActive
         FROM profiles WHERE user_id = ? ORDER BY id`,
        [req.session.userId],
      );
      res.json({ profiles });
    } catch (error) {
      next(error);
    }
  });

    router.put('/details', requireCsrf, async (req, res, next) => {
        const body = req.body;

        if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some((key) => key !== 'gender') ||
        !['man', 'woman', 'other'].includes(body.gender)
        ) {
        return res.status(400).json({
            error: 'Choose a valid gender.',
        });
        }

        try {
        await pool.execute(
            `INSERT INTO user_details (user_id, gender)
            VALUES (?, ?)
            ON DUPLICATE KEY UPDATE gender = VALUES(gender)`,
            [req.session.userId, body.gender],
        );

        res.json({
            details: {
            gender: body.gender,
            },
        });
        } catch (error) {
        next(error);
        }
    });

  router.post('/', requireCsrf, async (req, res, next) => {
    const body = req.body;
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => !['mode', 'displayName'].includes(key)) ||
      !MODES.has(body.mode) ||
      typeof body.displayName !== 'string' ||
      !body.displayName.trim() ||
      body.displayName.trim().length > 100
    ) {
      return res.status(400).json({
        error: 'Choose a valid mode and a display name of 1–100 characters.',
      });
    }

    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
      await connection.execute(
        `INSERT INTO profiles (user_id, mode, display_name) VALUES (?, ?, ?)`,
        [req.session.userId, body.mode, body.displayName.trim()],
      );

      // Read BIGINT IDs as strings to preserve their precision.
      const [rows] = await connection.execute(
        `SELECT CAST(id AS CHAR) AS id, mode, display_name AS displayName
         FROM profiles WHERE user_id = ? AND mode = ?`,
        [req.session.userId, body.mode],
      );
      const profile = rows[0];

      await connection.execute(
        'INSERT INTO profile_discovery_settings (profile_id) VALUES (?)',
        [profile.id],
      );
      await connection.execute(
        `INSERT INTO user_details (user_id) VALUES (?)
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)`,
        [req.session.userId],
      );

      await connection.commit();
      res.status(201).json({ profile });
    } catch (error) {
      if (connection) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          return next(rollbackError);
        }
      }
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          error: 'You already have a profile for that mode.',
        });
      }
      next(error);
    } finally {
      if (connection) connection.release();
    }
  });

    // Check ownership before accessing a profile's saved interests.
  router.param('profileId', async (req, res, next, profileId) => {
    if (!/^[1-9]\d{0,19}$/.test(profileId)) {
      return res.status(400).json({ error: 'Invalid profile ID.' });
    }

    try {
      const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id
         FROM profiles
         WHERE id = ? AND user_id = ?`,
        [profileId, req.session.userId],
      );

      if (!rows.length) {
        return res.status(404).json({ error: 'Profile not found.' });
      }

      next();
    } catch (error) {
      next(error);
    }
  });

  router.get('/:profileId/discovery', async (req, res, next) => {
    const rawMinimum = req.query.minimum;

    if (
      rawMinimum !== undefined &&
      (
        typeof rawMinimum !== 'string' ||
        !/^(?:100|[1-9]?\d)$/.test(rawMinimum)
      )
    ) {
      return res.status(400).json({
        error: 'Minimum compatibility must be an integer from 0 to 100.',
      });
    }

    const options = rawMinimum === undefined
      ? {}
      : { minimum: Number(rawMinimum) };

    let connection;

    try {
        connection = await pool.getConnection();

        await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ',
        );
        await connection.query('START TRANSACTION READ ONLY');

        const discovery = await discoverProfiles(
            connection,
            req.params.profileId,
            options,
        );

        await connection.commit();
        res.json(discovery);
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                return next(rollbackError)
            }
        }

        const setupErrors = [
            'Choose an active Friends or Dating profile.',
            'Complete your gender, settings, and three interest selections first.',
        ];

        if (setupErrors.includes(error.message)) {
            return res.status(422).json({ error: error.message});
        }
        next(error);
    } finally {
        if (connection) connection.release();
    }
  });

  router.get('/:profileId/interests', async (req, res, next) => {
    try {
      const [interests] = await pool.execute(
        `SELECT CAST(i.id AS CHAR) AS id, i.slug, i.name, i.kind
         FROM profile_interests pi
         JOIN interests i ON i.id = pi.interest_id
         WHERE pi.profile_id = ?
         ORDER BY i.name, i.id`,
        [req.params.profileId],
      );

      res.json({ interests });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/:profileId/interests',
    requireCsrf,
    async (req, res, next) => {
      const body = req.body;

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some((key) => key !== 'interestId') ||
        typeof body.interestId !== 'string' ||
        !/^[1-9]\d{0,19}$/.test(body.interestId)
      ) {
        return res.status(400).json({
          error: 'Provide a valid interest ID.',
        });
      }

      try {
        const [rows] = await pool.execute(
          `SELECT CAST(id AS CHAR) AS id, slug, name, kind
           FROM interests WHERE id = ?`,
          [body.interestId],
        );

        if (!rows.length) {
          return res.status(404).json({
            error: 'Interest not found.',
          });
        }

        // Adding the same interest twice keeps one saved selection.
        await pool.execute(
          `INSERT INTO profile_interests (profile_id, interest_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE interest_id = VALUES(interest_id)`,
          [req.params.profileId, body.interestId],
        );

        res.json({ interest: rows[0] });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    '/:profileId/interests/:interestId',
    requireCsrf,
    async (req, res, next) => {
      if (!/^[1-9]\d{0,19}$/.test(req.params.interestId)) {
        return res.status(400).json({
          error: 'Invalid interest ID.',
        });
      }

      try {
        await pool.execute(
          `DELETE FROM profile_interests
           WHERE profile_id = ? AND interest_id = ?`,
          [req.params.profileId, req.params.interestId],
        );

        res.status(204).end();
      } catch (error) {
        next(error);
      }
    },
  );

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error('Profile request failed:', error.code || error.name);
    res.status(500).json({
      error: 'Unable to complete the profile request. Please try again.',
    });
  });

  return router;
};
