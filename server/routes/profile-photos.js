const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const requireAuth = require('../middleware/requireAuth');
const requireCsrf = require('../middleware/requireCsrf');
const {
  MAX_UPLOAD_BYTES,
  savePhoto,
  deletePhoto,
} = require('../services/profile-photo-storage');

module.exports = function createProfilePhotoRoutes(pool, owner = 'profile') {
  const router = express.Router();

  const club = owner === 'club';
  const parentTable = club ? 'clubs' : 'profiles';
  const managerColumn = club ? 'manager_user_id' : 'user_id';
  const photoTable = club ? 'club_photos' : 'profile_photos';
  const parentColumn = club ? 'club_id' : 'profile_id';
  const photoBase = club ? '/api/clubs/images' : '/api/photos';

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
      files: 1,
      fields: 0,
      parts: 1,
    },
  });

  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => String(req.session.userId),
    message: {
      error: 'Too many photo uploads. Try again later.',
    },
  });

  router.use(requireAuth);

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.param('profileId', async (req, res, next, profileId) => {
    if (
      !/^[1-9]\d{0,19}$/.test(profileId) ||
      BigInt(profileId) > 18446744073709551615n
    ) {
      return res.status(400).json({ error: 'Invalid profile.' });
    }

    try {
      const [profiles] = await pool.execute(
        `SELECT id FROM ${parentTable} WHERE id = ? AND ${managerColumn} = ?`,
        [profileId, req.session.userId],
      );

      if (!profiles.length) {
        return res.status(404).json({ error: 'Profile unavailable.' });
      }

      next();
    } catch (error) {
      next(error);
    }
  });

  router.get('/:profileId/photos', async (req, res, next) => {
    try {
      const [photos] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, position
         FROM ${photoTable}
         WHERE ${parentColumn} = ?
         ORDER BY position`,
        [req.params.profileId],
      );

      res.json({
        photos: photos.map((photo) => ({
          ...photo,
          url: `${photoBase}/${photo.id}`,
        })),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/:profileId/photos',
    requireCsrf,
    uploadLimiter,
    upload.single('photo'),
    async (req, res, next) => {
      if (!req.file) {
        return res.status(400).json({ error: 'Choose a photo to upload.' });
      }

      let connection;
      let storageKey;
      let committed = false;

      try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [profiles] = await connection.execute(
          `SELECT id FROM ${parentTable}
           WHERE id = ? AND ${managerColumn} = ?
           FOR UPDATE`,
          [req.params.profileId, req.session.userId],
        );

        if (!profiles.length) {
          await connection.rollback();
          return res.status(404).json({ error: 'Profile unavailable.' });
        }

        const [existing] = await connection.execute(
          `SELECT position FROM ${photoTable}
           WHERE ${parentColumn} = ?
           FOR UPDATE`,
          [req.params.profileId],
        );

        const occupied = new Set(
          existing.map((photo) => Number(photo.position)),
        );

        const position = Array.from(
          { length: 9 },
          (_, index) => index + 1,
        ).find((slot) => !occupied.has(slot));

        if (position === undefined) {
          await connection.rollback();
          return res.status(409).json({
            error: 'The gallery already has nine photos.',
          });
        }

        storageKey = await savePhoto(req.file.buffer);

        await connection.execute(
          `INSERT INTO ${photoTable}
             (${parentColumn}, storage_key, position)
           VALUES (?, ?, ?)`,
          [req.params.profileId, storageKey, position],
        );

        const [photos] = await connection.execute(
          `SELECT CAST(id AS CHAR) AS id, position
           FROM ${photoTable}
           WHERE storage_key = ?`,
          [storageKey],
        );

        await connection.commit();
        committed = true;

        const photo = photos[0];

        return res.status(201).json({
          photo: {
            ...photo,
            url: `${photoBase}/${photo.id}`,
          },
        });
      } catch (error) {
        if (connection && !committed) {
          try {
            await connection.rollback();
          } catch (rollbackError) {
            console.error('Photo rollback failed:', rollbackError.code);
          }
        }

        if (storageKey && !committed) {
          try {
            await deletePhoto(storageKey);
          } catch (cleanupError) {
            console.error('Photo cleanup failed:', cleanupError.code);
          }
        }

        next(error);
      } finally {
        if (connection) connection.release();
      }
    },
  );

    router.delete(
        '/:profileId/photos/:photoId',
        requireCsrf,
        async (req, res, next) => {
        const { profileId, photoId } = req.params;

        if (
            !/^[1-9]\d{0,19}$/.test(photoId) ||
            BigInt(photoId) > 18446744073709551615n
        ) {
            return res.status(400).json({ error: 'Invalid photo.' });
        }

        let connection;
        let committed = false;

        try {
            connection = await pool.getConnection();
            await connection.beginTransaction();

            const [profiles] = await connection.execute(
            `SELECT id FROM ${parentTable}
            WHERE id = ? AND ${managerColumn} = ?
            FOR UPDATE`,
            [profileId, req.session.userId],
            );

            if (!profiles.length) {
            await connection.rollback();
            return res.status(404).json({
                error: 'Profile unavailable.',
            });
            }

            const [photos] = await connection.execute(
            `SELECT storage_key AS storageKey
            FROM ${photoTable}
            WHERE id = ? AND ${parentColumn} = ?
            FOR UPDATE`,
            [photoId, profileId],
            );

            if (!photos.length) {
            await connection.rollback();
            return res.status(404).json({
                error: 'Photo unavailable.',
            });
            }

            await connection.execute(
            `DELETE FROM ${photoTable} WHERE id = ? AND ${parentColumn} = ?`,
            [photoId, profileId],
            );

            await connection.commit();
            committed = true;

            // Remove access in the database before deleting the file.
            try {
            await deletePhoto(photos[0].storageKey);
            } catch (cleanupError) {
            console.error('Photo file cleanup failed:', cleanupError.code);
            }

            return res.sendStatus(204);
        } catch (error) {
            if (connection && !committed) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error('Photo rollback failed:', rollbackError.code);
            }
            }

            next(error);
        } finally {
            if (connection) connection.release();
        }
        },
    );

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    if (error instanceof multer.MulterError) {
      return res.status(400).json({
        error: error.code === 'LIMIT_FILE_SIZE'
          ? 'Choose a photo smaller than 10 MB.'
          : 'Upload one photo at a time using the photo field.',
      });
    }

    if (error.status === 400) {
      return res.status(400).json({ error: error.message });
    }

    console.error('Photo request failed:', error.code ?? error.name);

    res.status(500).json({
      error: 'Unable to complete the photo request.',
    });
  });

  return router;
};