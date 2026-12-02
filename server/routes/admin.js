const express = require('express');
const { timingSafeEqual } = require('node:crypto');
const requireAuth = require('../middleware/requireAuth');
const requireAdmin = require('../middleware/requireAdmin');

function requireCsrf(req, res, next) {
  const supplied = req.get('X-CSRF-Token');
  const expected = req.session.csrfToken;
  if (
    typeof supplied !== 'string' ||
    typeof expected !== 'string' ||
    supplied.length !== expected.length ||
    !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
  ) {
    return res.status(403).json({ error: 'Invalid request token. Refresh and try again.' });
  }
  next();
}

module.exports = function createAdminRoutes(pool) {
  const router = express.Router();
  router.use(requireAuth, requireAdmin);

  router.get('/accounts', async (req, res, next) => {
    try {
      const [rows] = await pool.execute(
        `SELECT
           CAST(u.id AS CHAR) AS userId,
           u.email,
           CAST(p.id AS CHAR) AS profileId,
           p.mode,
           COALESCE(d.display_name, p.display_name) AS displayName
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         LEFT JOIN user_details d ON d.user_id = u.id
         WHERE u.email <> ?
         ORDER BY u.created_at DESC, p.id`,
        [req.session.adminEmail],
      );
      res.json({ accounts: rows });
    } catch (error) {
      next(error);
    }
  });

  router.get('/reports', async (req, res, next) => {
    try {
      const [rows] = await pool.execute(
        `SELECT
           CAST(r.id AS CHAR) AS id,
           CAST(r.profile_id AS CHAR) AS profileId,
           p.mode,
           COALESCE(d.display_name, p.display_name) AS displayName,
           u.email AS reporterEmail,
           r.reason,
           r.comment,
           r.created_at AS createdAt
         FROM profile_reports r
         JOIN profiles p ON p.id = r.profile_id
         JOIN users u ON u.id = r.reporter_user_id
         LEFT JOIN user_details d ON d.user_id = p.user_id
         WHERE r.status = 'open'
         ORDER BY r.created_at DESC`,
      );
      res.json({ reports: rows });
    } catch (error) {
      next(error);
    }
  });

  router.get('/profiles/:profileId', async (req, res, next) => {
    try {
      const [profiles] = await pool.execute(
        `SELECT CAST(p.id AS CHAR) AS profileId,
                p.mode,
                COALESCE(d.display_name, p.display_name) AS displayName,
                d.gender,
                d.profile_age AS age,
                p.bio,
                u.email
         FROM profiles p
         JOIN users u ON u.id = p.user_id
         LEFT JOIN user_details d ON d.user_id = p.user_id
         WHERE p.id = ?`,
        [req.params.profileId],
      );
      if (!profiles.length) return res.status(404).json({ error: 'Profile not found.' });
      const [interests] = await pool.execute(
        `SELECT i.name
         FROM profile_interests pi
         JOIN interests i ON i.id = pi.interest_id
         WHERE pi.profile_id = ?
         ORDER BY i.name`,
        [req.params.profileId],
      );
      const [photos] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS photoId
         FROM profile_photos
         WHERE profile_id = ?
         ORDER BY position, id`,
        [req.params.profileId],
      );
      res.json({
        profile: {
          ...profiles[0],
          interests: interests.map((interest) => interest.name),
          photoUrls: photos.map((photo) => `/api/photos/${photo.photoId}`),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/reports/:reportId', requireCsrf, async (req, res, next) => {
    try {
      await pool.execute(
        `UPDATE profile_reports
         SET status = 'dismissed', reviewed_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [req.params.reportId],
      );
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.delete('/profiles/:profileId', requireCsrf, async (req, res, next) => {
    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
      const [matches] = await connection.execute(
        'SELECT id FROM profile_matches WHERE profile_low_id = ? OR profile_high_id = ?',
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
      for (const query of [
        'DELETE FROM profile_connections WHERE profile_id = ? OR target_profile_id = ?',
        'DELETE FROM profile_skips WHERE profile_id = ? OR skipped_profile_id = ?',
        'DELETE FROM profile_interest_overrides WHERE profile_id = ?',
        'DELETE FROM profile_discovery_settings WHERE profile_id = ?',
        'DELETE FROM profile_interests WHERE profile_id = ?',
        'DELETE FROM profile_photos WHERE profile_id = ?',
        'DELETE FROM profiles WHERE id = ?',
      ]) {
        const values = query.includes(' OR ') ? [req.params.profileId, req.params.profileId] : [req.params.profileId];
        await connection.execute(query, values);
      }
      await connection.commit();
      res.status(204).end();
    } catch (error) {
      if (connection) await connection.rollback();
      next(error);
    } finally {
      if (connection) connection.release();
    }
  });

  return router;
};
