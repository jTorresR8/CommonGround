const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');

const PHOTO_DIRECTORY = path.join(
  __dirname,
  '..',
  'uploads',
  'profile-photos',
);

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function invalidPhoto(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function getPhotoPath(storageKey) {
  if (
    typeof storageKey !== 'string' ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.jpg$/.test(
      storageKey,
    )
  ) {
    throw new Error('Invalid photo storage key.');
  }

  return path.join(PHOTO_DIRECTORY, storageKey);
}

async function savePhoto(buffer) {
  if (
    !Buffer.isBuffer(buffer) ||
    buffer.length === 0 ||
    buffer.length > MAX_UPLOAD_BYTES
  ) {
    throw invalidPhoto('Choose an image smaller than 10 MB.');
  }

  let processed;

  try {
    const image = sharp(buffer, {
      limitInputPixels: 50_000_000,
      failOn: 'warning',
    });

    const metadata = await image.metadata();

    if (
      !['jpeg', 'png', 'webp'].includes(metadata.format) ||
      (metadata.pages ?? 1) > 1
    ) {
      throw new Error('Unsupported image format.');
    }

    processed = await image
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    throw invalidPhoto(
      'Choose a valid JPG, PNG, or WebP photo under 50 megapixels.',
    );
  }

  await fs.mkdir(PHOTO_DIRECTORY, { recursive: true });

  const storageKey = `${randomUUID()}.jpg`;

  await fs.writeFile(getPhotoPath(storageKey), processed, {
    flag: 'wx',
  });

  return storageKey;
}

async function deletePhoto(storageKey) {
  try {
    await fs.unlink(getPhotoPath(storageKey));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

module.exports = {
  MAX_UPLOAD_BYTES,
  getPhotoPath,
  savePhoto,
  deletePhoto,
};