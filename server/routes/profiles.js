const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const requireCsrf = require('../middleware/requireCsrf');
const { discoverProfiles } = require('../services/discovery');
const { importMovie } = require('../services/import-movie');
const { importBook } = require('../services/import-book');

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
        `SELECT
           u.email,
           d.display_name AS displayName,
           d.phone_number AS phoneNumber,
           d.profile_email AS profileEmail,
           d.profile_age AS age,
           d.gender
         FROM users u
         LEFT JOIN user_details d ON d.user_id = u.id
         WHERE u.id = ?`,
        [req.session.userId],
      );

      if (!rows.length) {
        return res.status(404).json({
          error: 'Account not found.',
        });
      }

      res.json({
        details: {
          email: rows[0].email,
          displayName: rows[0].displayName ?? null,
          phoneNumber: rows[0].phoneNumber ?? null,
          profileEmail: rows[0].profileEmail ?? null,
          age: rows[0].age ?? null,
          gender: rows[0].gender ?? null,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const [profiles] = await pool.execute(
                `SELECT
           CAST(p.id AS CHAR) AS id,
           p.mode,
           COALESCE(d.display_name, p.display_name) AS displayName,
           p.bio,
           p.is_active AS isActive
         FROM profiles p
         LEFT JOIN user_details d ON d.user_id = p.user_id
         WHERE p.user_id = ?
         ORDER BY p.id`,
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
      Object.keys(body).some(
      (key) => !['gender', 'displayName', 'phoneNumber', 'profileEmail', 'age'].includes(key),
      ) ||
      !['man', 'woman', 'other'].includes(body.gender)
    ) {
      return res.status(400).json({
        error: 'Provide valid account details and choose a gender.',
      });
    }

    const hasName = Object.hasOwn(body, 'displayName');
    const hasPhone = Object.hasOwn(body, 'phoneNumber');
    const hasProfileEmail = Object.hasOwn(body, 'profileEmail');
    const hasAge = Object.hasOwn(body, 'age');

    if (
      hasName &&
      (
        typeof body.displayName !== 'string' ||
        !body.displayName.trim() ||
        body.displayName.trim().length > 100
      )
    ) {
      return res.status(400).json({
        error: 'Display name must contain 1–100 characters.',
      });
    }

    if (
      hasPhone &&
      (
        typeof body.phoneNumber !== 'string' ||
        body.phoneNumber.trim().length > 32
      )
    ) {
      return res.status(400).json({
        error: 'Phone number must be no longer than 32 characters.',
      });
    }

    if (
      hasProfileEmail &&
      (
        typeof body.profileEmail !== 'string' ||
        body.profileEmail.trim().length > 254 ||
        (body.profileEmail.trim() &&
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.profileEmail.trim()))
      )
    ) {
      return res.status(400).json({
        error: 'Provide a valid public email address.',
      });
    }

    if (
      hasAge &&
      body.age !== null &&
      (!Number.isInteger(body.age) || body.age < 13 || body.age > 120)
    ) {
      return res.status(400).json({
        error: 'Age must be a whole number between 13 and 120.',
      });
    }

    const displayName = hasName ? body.displayName.trim() : null;
    const phoneNumber = hasPhone
      ? body.phoneNumber.trim() || null
      : null;
    const profileEmail = hasProfileEmail
      ? body.profileEmail.trim() || null
      : null;
    const age = hasAge ? body.age || null : null;

    try {
      await pool.execute(
        `INSERT INTO user_details
           (user_id, gender, display_name, phone_number, profile_email, profile_age)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           gender = VALUES(gender),
           display_name = IF(?, VALUES(display_name), display_name),
           phone_number = IF(?, VALUES(phone_number), phone_number),
           profile_email = IF(?, VALUES(profile_email), profile_email),
           profile_age = IF(?, VALUES(profile_age), profile_age)`,
        [
          req.session.userId,
          body.gender,
          displayName,
          phoneNumber,
          profileEmail,
          age,
          hasName,
          hasPhone,
          hasProfileEmail,
          hasAge,
        ],
      );

      const [rows] = await pool.execute(
        `SELECT
           u.email,
           d.display_name AS displayName,
           d.phone_number AS phoneNumber,
           d.profile_email AS profileEmail,
           d.profile_age AS age,
           d.gender
         FROM users u
         JOIN user_details d ON d.user_id = u.id
         WHERE u.id = ?`,
        [req.session.userId],
      );

      res.json({ details: rows[0] });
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
      Object.keys(body).some(
        (key) => !['mode', 'displayName'].includes(key),
      ) ||
      !MODES.has(body.mode)
    ) {
      return res.status(400).json({
        error: 'Choose a valid profile mode.',
      });
    }

    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
        const [accountRows] = await connection.execute(
        `SELECT display_name AS displayName
         FROM user_details
         WHERE user_id = ?
         FOR UPDATE`,
        [req.session.userId],
      );

      const sharedName = accountRows[0]?.displayName?.trim();

      if (!sharedName) {
        await connection.rollback();

        return res.status(422).json({
          error: 'Save your display name in General before creating a profile.',
        });
      }
      await connection.execute(
        `INSERT INTO profiles (user_id, mode, display_name) VALUES (?, ?, ?)`,
                [req.session.userId, body.mode, sharedName],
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

  router.post('/:targetProfileId/report', requireCsrf, async (req, res, next) => {
    const { reason, comment } = req.body || {};
    if (
      typeof reason !== 'string' ||
      !reason.trim() ||
      reason.trim().length > 255 ||
      typeof comment !== 'string' ||
      comment.trim().length > 2000
    ) {
      return res.status(400).json({ error: 'Provide a report reason and optional comment.' });
    }
    try {
      const [profiles] = await pool.execute(
        'SELECT user_id FROM profiles WHERE id = ? AND user_id <> ?',
        [req.params.targetProfileId, req.session.userId],
      );
      if (!profiles.length) return res.status(404).json({ error: 'Profile not found.' });
      await pool.execute(
        `INSERT INTO profile_reports (profile_id, reporter_user_id, reason, comment)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE reason = VALUES(reason), comment = VALUES(comment), status = 'open', reviewed_at = NULL`,
        [req.params.profileId, req.session.userId, reason.trim(), comment.trim() || null],
      );
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:profileId', requireCsrf, async (req, res, next) => {
    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      const [matches] = await connection.execute(
        `SELECT id
         FROM profile_matches
         WHERE profile_low_id = ? OR profile_high_id = ?`,
        [req.params.profileId, req.params.profileId],
      );
      const matchIds = matches.map((match) => match.id);

      if (matchIds.length) {
        const placeholders = matchIds.map(() => '?').join(', ');
        await connection.execute(
          `DELETE FROM match_messages WHERE match_id IN (${placeholders})`,
          matchIds,
        );
        await connection.execute(
          `DELETE FROM profile_matches WHERE id IN (${placeholders})`,
          matchIds,
        );
      }

      await connection.execute(
        `DELETE FROM profile_connections
         WHERE profile_id = ? OR target_profile_id = ?`,
        [req.params.profileId, req.params.profileId],
      );
      await connection.execute(
        `DELETE FROM profile_skips
         WHERE profile_id = ? OR skipped_profile_id = ?`,
        [req.params.profileId, req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profile_interest_overrides WHERE profile_id = ?',
        [req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profile_discovery_settings WHERE profile_id = ?',
        [req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profile_interests WHERE profile_id = ?',
        [req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profile_photos WHERE profile_id = ?',
        [req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profiles WHERE id = ? AND user_id = ?',
        [req.params.targetProfileId, req.session.userId],
      );

      await connection.commit();
      res.status(204).end();
    } catch (error) {
      if (connection) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          return next(rollbackError);
        }
      }
      next(error);
    } finally {
      if (connection) connection.release();
    }
  });

  router.get('/:profileId/matches', async (req, res, next) => {
    try {
      const [matches] = await pool.execute(
        `SELECT
           CAST(m.id AS CHAR) AS matchId,
           CAST(other.id AS CHAR) AS profileId,
           COALESCE(d.display_name, other.display_name) AS displayName,
           other.mode,
           m.created_at AS matchedAt
         FROM profile_matches m
         JOIN profiles mine
           ON mine.id = ?
         JOIN profiles other
           ON other.id = CASE
             WHEN m.profile_low_id = mine.id
               THEN m.profile_high_id
             ELSE m.profile_low_id
           END
         LEFT JOIN user_details d
           ON d.user_id = other.user_id
         WHERE mine.user_id = ?
           AND (m.profile_low_id = mine.id
                OR m.profile_high_id = mine.id)
           AND m.ended_at IS NULL
           AND mine.is_active = 1
           AND other.is_active = 1
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks b
             WHERE (b.blocker_user_id = mine.user_id
                    AND b.blocked_user_id = other.user_id)
                OR (b.blocker_user_id = other.user_id
                    AND b.blocked_user_id = mine.user_id)
           )
         ORDER BY m.created_at DESC, m.id DESC`,
        [req.params.profileId, req.session.userId],
      );

      res.json({ matches });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:profileId/conversations', async (req, res, next) => {
    try {
      const [conversations] = await pool.execute(
        `SELECT
           CAST(m.id AS CHAR) AS matchId,
           CAST(other.id AS CHAR) AS profileId,
           COALESCE(d.display_name, other.display_name) AS displayName,
           other.mode,
           last_message.body AS lastMessage,
           last_message.created_at AS lastMessageAt,
           CAST(last_message.sender_profile_id AS CHAR)
             AS lastSenderProfileId
         FROM profile_matches m
         JOIN profiles mine
           ON mine.id = ?
         JOIN profiles other
           ON other.id = CASE
             WHEN m.profile_low_id = mine.id
               THEN m.profile_high_id
             ELSE m.profile_low_id
           END
         LEFT JOIN user_details d
           ON d.user_id = other.user_id
         JOIN match_messages last_message
           ON last_message.id = (
             SELECT MAX(mm.id)
             FROM match_messages mm
             WHERE mm.match_id = m.id
           )
         WHERE mine.user_id = ?
           AND (m.profile_low_id = mine.id
                OR m.profile_high_id = mine.id)
           AND m.ended_at IS NULL
           AND mine.is_active = 1
           AND other.is_active = 1
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks b
             WHERE (b.blocker_user_id = mine.user_id
                    AND b.blocked_user_id = other.user_id)
                OR (b.blocker_user_id = other.user_id
                    AND b.blocked_user_id = mine.user_id)
           )
         ORDER BY last_message.created_at DESC, last_message.id DESC`,
        [req.params.profileId, req.session.userId],
      );

      res.json({ conversations });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/:profileId/decision',
    requireCsrf,
    async (req, res, next) => {
      const { targetProfileId, decision } = req.body ?? {};

      if (
        typeof targetProfileId !== 'string' ||
        !/^[1-9]\d{0,19}$/.test(targetProfileId) ||
        BigInt(targetProfileId) > 18446744073709551615n ||
        !['connect', 'skip'].includes(decision) ||
        targetProfileId === req.params.profileId
      ) {
        return res.status(400).json({
          error: 'Choose a valid profile and decision.',
        });
      }

      const profileId = req.params.profileId;
      const pair = [profileId, targetProfileId].sort((a, b) =>
        BigInt(a) < BigInt(b) ? -1 : 1,
      );

      let connection;

      try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        // Lock in a consistent order, including for simultaneous clicks.
        const lockedProfiles = [];

        for (const id of pair) {
          const [rows] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    CAST(user_id AS CHAR) AS userId,
                    mode, is_active AS isActive
             FROM profiles
             WHERE id = ?
             FOR UPDATE`,
            [id],
          );

          if (rows[0]) lockedProfiles.push(rows[0]);
        }

        const source = lockedProfiles.find((p) => p.id === profileId);
        const target = lockedProfiles.find((p) => p.id === targetProfileId);

        if (
          !source ||
          source.userId !== String(req.session.userId) ||
          !target ||
          !source.isActive ||
          !target.isActive ||
          source.userId === target.userId ||
          source.mode !== target.mode ||
          !['friends', 'dating'].includes(source.mode)
        ) {
          await connection.rollback();
          return res.status(404).json({
            error: 'This profile is unavailable.',
          });
        }

        const [blocks] = await connection.execute(
          `SELECT 1 FROM user_blocks
           WHERE (blocker_user_id = ? AND blocked_user_id = ?)
              OR (blocker_user_id = ? AND blocked_user_id = ?)
           LIMIT 1`,
          [source.userId, target.userId, target.userId, source.userId],
        );

        if (blocks.length) {
          await connection.rollback();
          return res.status(404).json({
            error: 'This profile is unavailable.',
          });
        }

        const [existingMatches] = await connection.execute(
          `SELECT CAST(id AS CHAR) AS id, ended_at AS endedAt
           FROM profile_matches
           WHERE profile_low_id = ? AND profile_high_id = ?
           FOR UPDATE`,
          pair,
        );

        const existingMatch = existingMatches[0];

        if (existingMatch) {
          await connection.commit();

          if (existingMatch.endedAt !== null) {
            return res.status(409).json({
              error: 'This match has ended.',
            });
          }

          return res.json({
            matched: true,
            matchId: existingMatch.id,
          });
        }

        if (decision === 'skip') {
          await connection.execute(
            `DELETE FROM profile_connections
             WHERE profile_id = ? AND target_profile_id = ?`,
            [profileId, targetProfileId],
          );

          await connection.execute(
            `INSERT INTO profile_skips
               (profile_id, skipped_profile_id, expires_at)
             VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 7 DAY))
             ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)`,
            [profileId, targetProfileId],
          );

          await connection.commit();
          return res.json({ matched: false, skipped: true });
        }

        await connection.execute(
          `DELETE FROM profile_skips
           WHERE profile_id = ? AND skipped_profile_id = ?`,
          [profileId, targetProfileId],
        );

        await connection.execute(
          `INSERT INTO profile_connections (profile_id, target_profile_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE profile_id = VALUES(profile_id)`,
          [profileId, targetProfileId],
        );

        const [reciprocal] = await connection.execute(
          `SELECT 1 FROM profile_connections
           WHERE profile_id = ? AND target_profile_id = ?
           FOR UPDATE`,
          [targetProfileId, profileId],
        );

        let matchId = null;

        if (reciprocal.length) {
          await connection.execute(
            `INSERT INTO profile_matches
               (profile_low_id, profile_high_id)
             VALUES (?, ?)`,
            pair,
          );

          const [matches] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id
             FROM profile_matches
             WHERE profile_low_id = ? AND profile_high_id = ?`,
            pair,
          );

          matchId = matches[0].id;
        }

        await connection.commit();
        return res.json({
          matched: matchId !== null,
          matchId,
        });
      } catch (error) {
        if (connection) {
          try {
            await connection.rollback();
          } catch (rollbackError) {
            return next(rollbackError);
          }
        }

        next(error);
      } finally {
        if (connection) connection.release();
      }
    },
  );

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

    router.post(
    '/:profileId/interests/movie',
    requireCsrf,
    async (req, res, next) => {
      const body = req.body;

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some((key) => key !== 'externalId') ||
        typeof body.externalId !== 'string' ||
        !/^[1-9]\d{0,19}$/.test(body.externalId)
      ) {
        return res.status(400).json({
          error: 'Provide a valid movie ID.',
        });
      }

      let connection;

      try {
        connection = await pool.getConnection();

        const interestId = await importMovie(
          connection,
          body.externalId,
        );

        await connection.execute(
          `INSERT INTO profile_interests (profile_id, interest_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE interest_id = VALUES(interest_id)`,
          [req.params.profileId, interestId],
        );

        const [rows] = await connection.execute(
          `SELECT CAST(id AS CHAR) AS id, slug, name, kind
           FROM interests WHERE id = ?`,
          [interestId],
        );

        res.json({ interest: rows[0] });
      } catch (error) {
        next(error);
      } finally {
        if (connection) connection.release();
      }
    },
  );

  router.post(
    '/:profileId/interests/book',
    requireCsrf,
    async (req, res, next) => {
      const body = req.body;

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some((key) => key !== 'externalId') ||
        typeof body.externalId !== 'string' ||
        !/^OL\d+W$/.test(body.externalId)
      ) {
        return res.status(400).json({
          error: 'Provide a valid Open Library work ID.',
        });
      }

      let connection;

      try {
        connection = await pool.getConnection();

        const interestId = await importBook(
          connection,
          body.externalId,
        );

        await connection.execute(
          `INSERT INTO profile_interests (profile_id, interest_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE interest_id = VALUES(interest_id)`,
          [req.params.profileId, interestId],
        );

        const [rows] = await connection.execute(
          `SELECT CAST(id AS CHAR) AS id, slug, name, kind
           FROM interests WHERE id = ?`,
          [interestId],
        );

        res.json({ interest: rows[0] });
      } catch (error) {
        next(error);
      } finally {
        if (connection) connection.release();
      }
    },
  );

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
