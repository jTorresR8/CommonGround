const argon2 = require('argon2');

async function hashPassword(password) {
  if (
    typeof password !== 'string' ||
    password.length < 15 ||
    password.length > 128
  ) {
    throw new Error('Password must be between 15 and 128 characters.');
  }

  // Preserve the exact password, including spaces.
  // Argon2 generates a random salt for each hash.
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

async function verifyPassword(hash, password) {
  if (
    typeof hash !== 'string' ||
    typeof password !== 'string' ||
    password.length > 128
  ) {
    return false;
  }

  try {
    return await argon2.verify(hash, password);
  } catch {
    // Invalid hashes must not authenticate anyone.
    return false;
  }
}

module.exports = { hashPassword, verifyPassword };