const assert = require('node:assert/strict');
const {
  hashPassword,
  verifyPassword,
} = require('../services/passwords');

async function main() {
  // Test value only. Do not use this as a real account password.
  const password = 'A sample password for testing!';
  const firstHash = await hashPassword(password);
  const secondHash = await hashPassword(password);

  assert.notEqual(firstHash, password);
  assert.ok(firstHash.startsWith('$argon2id$'));
  assert.notEqual(firstHash, secondHash);
  assert.ok(firstHash.length <= 255);
  console.log('PASS: Passwords use salted Argon2id hashes that fit the database.');

  assert.equal(await verifyPassword(firstHash, password), true);
  assert.equal(await verifyPassword(firstHash, 'Incorrect password!'), false);
  assert.equal(await verifyPassword(firstHash, `${password} `), false);
  console.log('PASS: Correct password accepted; incorrect passwords rejected.');

  assert.equal(await verifyPassword('invalid-hash', password), false);
  console.log('PASS: Invalid stored hash rejected.');

  await assert.rejects(() => hashPassword('short'));
  await assert.rejects(() => hashPassword('x'.repeat(129)));
  console.log('PASS: Password length limits enforced.');
}

main().catch((error) => {
  console.error('Password checks failed:', error.message);
  process.exitCode = 1;
});