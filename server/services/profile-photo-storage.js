const fs = require('node:fs/promises');
const path = require('node:path');

const PHOTO_DIRECTORY = path.join(__dirname, '..', 'uploads', 'profile-photos');

async function ensurePhotoDirectory() {
  await fs.mkdir(PHOTO_DIRECTORY, { recursive: true });
}

function getPhotoPath(storageKey) {
  if (!/^[a-f0-9-]+\.jpg$/.test(storageKey)) {
    throw new Error('Invalid photo storage key.');
  }
  return path.join(PHOTO_DIRECTORY, storageKey);
}

async function deletePhoto(storageKey) {
  await fs.rm(getPhotoPath(storageKey), { force: true });
}

module.exports = { ensurePhotoDirectory, getPhotoPath, deletePhoto };
