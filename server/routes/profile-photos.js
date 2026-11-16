const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const { randomUUID } = require('node:crypto');
const requireAuth = require('../middleware/requireAuth');
const requireCsrf = require('../middleware/requireCsrf');
const { ensurePhotoDirectory, getPhotoPath, deletePhoto } = require('../services/profile-photo-storage');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => callback(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});

module.exports = function createProfilePhotoRoutes(pool) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/:profileId/photos', async (req, res, next) => {
    try {
      const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, position
         FROM profile_photos WHERE profile_id = ? ORDER BY position`,
        [req.params.profileId],
      );
      res.json({
        photos: rows.map((photo) => ({
          ...photo,
          url: `/api/photos/${photo.id}`,
        })),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:profileId/photos', requireCsrf, upload.single('photo'), async (req, res, next) => {
    if (!req.file) return res.status(400).json({ error: 'Choose a JPG, PNG, or WebP image.' });
    try {
      const [profiles] = await pool.execute(
        'SELECT id FROM profiles WHERE id = ? AND user_id = ?',
        [req.params.profileId, req.session.userId],
      );
      if (!profiles.length) return res.status(404).json({ error: 'Profile not found.' });
      const [positions] = await pool.execute(
        'SELECT position FROM profile_photos WHERE profile_id = ? ORDER BY position',
        [req.params.profileId],
      );
      const position = Array.from({ length: 9 }, (_, index) => index + 1)
        .find((value) => !positions.some((photo) => photo.position === value));
      if (!position) return res.status(409).json({ error: 'All photo slots are filled.' });

      await ensurePhotoDirectory();
      const storageKey = `${randomUUID()}.jpg`;
      await sharp(req.file.buffer).rotate().resize(1200, 1200, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toFile(getPhotoPath(storageKey));
      const [result] = await pool.execute(
        'INSERT INTO profile_photos (profile_id, storage_key, position) VALUES (?, ?, ?)',
        [req.params.profileId, storageKey, position],
      );
      res.status(201).json({ photo: { id: String(result.insertId), position, url: `/api/photos/${result.insertId}` } });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:profileId/photos/:photoId', requireCsrf, async (req, res, next) => {
    try {
      const [photos] = await pool.execute(
        `SELECT storage_key FROM profile_photos p
         JOIN profiles owner ON owner.id = p.profile_id
         WHERE p.id = ? AND p.profile_id = ? AND owner.user_id = ?`,
        [req.params.photoId, req.params.profileId, req.session.userId],
      );
      if (!photos.length) return res.status(404).json({ error: 'Photo not found.' });
      await pool.execute('DELETE FROM profile_photos WHERE id = ?', [req.params.photoId]);
      await deletePhoto(photos[0].storage_key);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  return router;
};
