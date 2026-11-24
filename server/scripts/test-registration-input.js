const assert = require('node:assert/strict');
const {
  validateRegistration,
} = require('../services/registration-input');

const password = 'A sample password for testing!';

const valid = validateRegistration({
  email: '  Student@ufl.edu ',
  password,
});

assert.equal(valid.error, undefined);
assert.equal(valid.email, 'student@ufl.edu');
assert.equal(valid.password, password);
console.log('PASS: Email normalized and password preserved.');

for (const body of [
  null,
  [],
  {},
  { email: 'invalid', password },
  { email: 'student@ufl.edu', password: 'short' },
  { email: 'student@ufl.edu', password: 'x'.repeat(129) },
  { email: 'student@ufl.edu', password, role: 'admin' },
]) {
  assert.equal(typeof validateRegistration(body).error, 'string');
}

console.log('PASS: Invalid input and extra registration fields rejected.');