const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const { getPhotoPath } = require('../services/profile-photo-storage');

module.exports = function createPhotoRoutes(pool) {
  const router = express.Router();
  router.use(requireAuth);
  router.get('/:photoId', async (req, res, next) => {
    try {
      const [photos] = await pool.execute('SELECT storage_key FROM profile_photos WHERE id = ?', [req.params.photoId]);
      if (!photos.length) return res.status(404).json({ error: 'Photo unavailable.' });
      res.sendFile(getPhotoPath(photos[0].storage_key), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } }, next);
    } catch (error) {
      next(error);
    }
  });
  return router;
};
