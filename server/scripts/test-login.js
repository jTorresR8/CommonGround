const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');
const { hashPassword } = require('../services/passwords');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});

async function main() {
  const base = `http://localhost:${process.env.PORT || 5000}`;

  // No session cookie is sent, so this request is anonymous.
  const response = await fetch(`${base}/api/auth/me`, {
    signal: AbortSignal.timeout(10000),
  });

  assert.equal(
    response.status,
    401,
    'An anonymous request should return HTTP 401.',
  );

  console.log(
    `PASS: Anonymous /api/auth/me returned HTTP ${response.status}; expected 401.`,
  );

    const csrfResponse = await fetch(`${base}/api/auth/csrf`, {
    signal: AbortSignal.timeout(10000),
  });

  assert.equal(csrfResponse.status, 200);

  const { csrfToken } = await csrfResponse.json();
  assert.match(csrfToken, /^[a-f0-9]{64}$/);

  const sessionCookie = csrfResponse.headers
    .getSetCookie()
    .find((value) => value.startsWith('commonground.sid='));

  assert.ok(sessionCookie, 'Expected a session cookie.');
  assert.match(sessionCookie, /;\s*HttpOnly/i);
  assert.match(sessionCookie, /;\s*SameSite=Lax/i);

  console.log(
    'PASS: CSRF endpoint returned a valid token and an HttpOnly, SameSite=Lax session cookie.',
  );

    // Send the session cookie, but deliberately omit the CSRF header.
  const rejectedLogin = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie.split(';')[0],
    },
    body: JSON.stringify({
      email: 'login-test@example.com',
      password: 'Test-password-only-123',
    }),
    signal: AbortSignal.timeout(10000),
  });

  assert.equal(
    rejectedLogin.status,
    403,
    'Login without a CSRF token should return HTTP 403.',
  );

  console.log(
    `PASS: Login without CSRF returned HTTP ${rejectedLogin.status}; expected 403.`,
  );

    const email = `login-test-${randomUUID()}@example.com`;
  const password = `Test-only-${randomUUID()}`;

  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  let authenticatedCookie;
  let authenticatedToken;

  try {
    // Create an isolated account with a real password hash.
    await db.execute(
      'INSERT INTO users (email, password_hash) VALUES (?, ?)',
      [email, await hashPassword(password)],
    );

        const wrongPasswordResponse = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie.split(';')[0],
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({
        email,
        password: 'Deliberately-wrong-password',
      }),
      signal: AbortSignal.timeout(10000),
    });

    assert.equal(wrongPasswordResponse.status, 401);

    const afterFailedLogin = await fetch(`${base}/api/auth/me`, {
      headers: {
        Cookie: sessionCookie.split(';')[0],
      },
      signal: AbortSignal.timeout(10000),
    });

    assert.equal(afterFailedLogin.status, 401);

    console.log(
      'PASS: Incorrect password rejected; session remained unauthenticated.',
    );

    const loginResponse = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie.split(';')[0],
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(10000),
    });

    const loginData = await loginResponse.json();

    // Keep these for cleanup before checking the response.
    authenticatedCookie = loginResponse.headers
      .getSetCookie()
      .find((value) => value.startsWith('commonground.sid='))
      ?.split(';')[0];

    authenticatedToken = loginData.csrfToken;

    assert.equal(loginResponse.status, 200);
    assert.equal(loginData.user.email, email);
    assert.ok(authenticatedCookie, 'Expected a new session cookie.');
    assert.notEqual(
      authenticatedCookie,
      sessionCookie.split(';')[0],
      'Login should replace the anonymous session.',
    );
    assert.match(authenticatedToken, /^[a-f0-9]{64}$/);
    assert.notEqual(authenticatedToken, csrfToken);

    console.log(
      'PASS: Correct password accepted; session cookie and CSRF token replaced.',
    );

        const meResponse = await fetch(`${base}/api/auth/me`, {
      headers: {
        Cookie: authenticatedCookie,
      },
      signal: AbortSignal.timeout(10000),
    });

    assert.equal(meResponse.status, 200);

    const meData = await meResponse.json();
    assert.equal(meData.user.id, loginData.user.id);
    assert.equal(meData.user.email, email);
    assert.equal('password_hash' in meData.user, false);

    console.log(
      'PASS: /me recognized the logged-in user without returning a password hash.',
    );

  } finally {
    try {
      // End the test session if login succeeded.
      if (authenticatedCookie && authenticatedToken) {
        const logoutResponse = await fetch(`${base}/api/auth/logout`, {
          method: 'POST',
          headers: {
            Cookie: authenticatedCookie,
            'X-CSRF-Token': authenticatedToken,
          },
          signal: AbortSignal.timeout(10000),
        });

        assert.equal(logoutResponse.status, 204);

                // Reuse the old cookie to prove the server invalidated it.
        const afterLogout = await fetch(`${base}/api/auth/me`, {
          headers: {
            Cookie: authenticatedCookie,
          },
          signal: AbortSignal.timeout(10000),
        });

        assert.equal(afterLogout.status, 401);
        console.log(
            'PASS: Logout returned HTTP 204; the previous session now returns HTTP 401.',
        );
      }
    } finally {
      try {
        await db.execute('DELETE FROM users WHERE email = ?', [email]);
        console.log('Temporary test account removed.');
      } finally {
        await db.end();
      }
    }
  }
}

main().catch((error) => {
  console.error('Login test failed:', error.message);
  process.exitCode = 1;
});