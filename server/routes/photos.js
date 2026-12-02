const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const { getPhotoPath } = require('../services/profile-photo-storage');

module.exports = function createPhotoRoutes(pool) {
  const router = express.Router();

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });

  router.use(requireAuth);

  router.get('/:photoId', async (req, res, next) => {
    const { photoId } = req.params;

    if (
      !/^[1-9]\d{0,19}$/.test(photoId) ||
      BigInt(photoId) > 18446744073709551615n
    ) {
      return res.status(400).json({ error: 'Invalid photo.' });
    }

    try {
      const viewerId = req.session.userId ?? null;
      const [photos] = await pool.execute(
        `SELECT photo.storage_key AS storageKey
         FROM profile_photos photo
         JOIN profiles owner ON owner.id = photo.profile_id
         WHERE photo.id = ?
           AND (
             ? = 1
             OR owner.user_id = ?
             OR (
               owner.is_active = 1
               AND NOT EXISTS (
                 SELECT 1 FROM user_blocks b
                 WHERE (b.blocker_user_id = ?
                        AND b.blocked_user_id = owner.user_id)
                    OR (b.blocker_user_id = owner.user_id
                        AND b.blocked_user_id = ?)
               )
               AND EXISTS (
                 SELECT 1 FROM profiles viewer
                 WHERE viewer.user_id = ?
                   AND viewer.is_active = 1
                   AND viewer.mode = owner.mode
                   AND NOT EXISTS (
                     SELECT 1 FROM profile_matches m
                     WHERE m.profile_low_id = LEAST(viewer.id, owner.id)
                       AND m.profile_high_id = GREATEST(viewer.id, owner.id)
                       AND m.ended_at IS NOT NULL
                   )
               )
             )
           )`,
        [
          photoId,
          req.session.isAdmin === true ? 1 : 0,
          viewerId,
          viewerId,
          viewerId,
          viewerId,
        ],
      );

      if (!photos.length) {
        return res.status(404).json({ error: 'Photo unavailable.' });
      }

      res.sendFile(
        getPhotoPath(photos[0].storageKey),
        {
          cacheControl: false,
          headers: {
            'Content-Type': 'image/jpeg',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        },
        (error) => {
          if (!error) return;

          if (res.headersSent) {
            return next(error);
          }

          if (error.code === 'ENOENT' || error.status === 404) {
            return res.status(404).json({
              error: 'Photo unavailable.',
            });
          }

          next(error);
        },
      );
    } catch (error) {
      next(error);
    }
  });

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    console.error('Photo read failed:', error.code ?? error.name);

    res.status(500).json({
      error: 'Unable to load this photo.',
    });
  });

  return router;
};