const express = require('express');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { rateLimit } = require('express-rate-limit');
const { hashPassword, verifyPassword } = require('../services/passwords');
const {
  validateRegistration,
} = require('../services/registration-input');

const ADMIN_EMAIL = 'admincg@gmail.com';
const ADMIN_PASSWORD = 'password';

module.exports = function createAuthRoutes(pool) {
  const router = express.Router();

  // Authentication responses should not be cached.
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const csrfLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    skip: (req) => Boolean(req.session.userId && req.session.csrfToken),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again later.' },
  });

  const registrationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'Too many registration attempts. Please try again later.',
    },
  });

  const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'Too many login attempts. Please try again later.',
  },
});

// Unknown accounts still perform a password verification.
// This reduces the timing difference between unknown and known emails.
const dummyHashPromise = hashPassword(randomBytes(32).toString('hex'));
dummyHashPromise.catch(() => {
  console.error('Authentication password setup failed.');
});

  router.get('/csrf', csrfLimiter, (req, res, next) => {
    if (req.session.csrfToken) {
      return res.json({ csrfToken: req.session.csrfToken });
    }
    req.session.csrfToken = randomBytes(32).toString('hex');

    // Confirm the token is stored before returning it.
    req.session.save((error) => {
      if (error) return next(error);

      res.json({ csrfToken: req.session.csrfToken });
    });
  });

  function requireCsrf(req, res, next) {
    const supplied = req.get('X-CSRF-Token');
    const expected = req.session.csrfToken;

    if (
      typeof supplied !== 'string' ||
      typeof expected !== 'string' ||
      !/^[a-f0-9]{64}$/.test(supplied) ||
      !/^[a-f0-9]{64}$/.test(expected) ||
      !timingSafeEqual(
        Buffer.from(supplied, 'hex'),
        Buffer.from(expected, 'hex'),
      )
    ) {
      return res.status(403).json({
        error: 'Invalid request token. Refresh and try again.',
      });
    }

    next();
  }

  router.post(
    '/register',
    registrationLimiter,
    requireCsrf,
    async (req, res, next) => {
      const input = validateRegistration(req.body);

      if (input.error) {
        return res.status(400).json({ error: input.error });
      }

      try {
        const passwordHash = await hashPassword(input.password);

        await pool.execute(
          `INSERT INTO users (email, password_hash)
           VALUES (?, ?)`,
          [input.email, passwordHash],
        );

        return res.status(201).json({
          message: 'Account created. You can now sign in.',
        });
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
          return res.status(409).json({
            error: 'Unable to register with that email.',
          });
        }

        next(error);
      }
    },
  );

  router.post('/login', loginLimiter, requireCsrf, async (req, res, next) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    email.trim().length > 254 ||
    password.length === 0 ||
    password.length > 128
  ) {
    return res.status(400).json({
      error: 'Provide an email and password.',
    });

  }

  try {
    const [rows] = await pool.execute(
      `SELECT CAST(id AS CHAR) AS id, email, password_hash
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [email.trim().toLowerCase()],
    );

    const account = rows[0];
    const hash = account
      ? account.password_hash
      : await dummyHashPromise;

    const validPassword = await verifyPassword(hash, password);

    if (!account || !validPassword) {
      return res.status(401).json({
        error: 'Invalid email or password.',
      });

    }

    // Replace the anonymous session to prevent session fixation.
    await new Promise((resolve, reject) => {
      req.session.regenerate((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    req.session.userId = account.id;
    req.session.csrfToken = randomBytes(32).toString('hex');

    await new Promise((resolve, reject) => {
      req.session.save((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    res.json({
      user: {
        id: account.id,
        email: account.email,
        role: 'member',
      },
      csrfToken: req.session.csrfToken,
    });
  } catch (error) {
    next(error);
  }
});

  router.post('/admin-login', loginLimiter, requireCsrf, async (req, res, next) => {
    const { email, password } = req.body || {};

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      email.trim().toLowerCase() !== ADMIN_EMAIL ||
      password !== ADMIN_PASSWORD
    ) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    try {
      await new Promise((resolve, reject) => {
        req.session.regenerate((error) => (error ? reject(error) : resolve()));
      });
      req.session.isAdmin = true;
      req.session.adminEmail = ADMIN_EMAIL;
      req.session.csrfToken = randomBytes(32).toString('hex');
      await new Promise((resolve, reject) => {
        req.session.save((error) => (error ? reject(error) : resolve()));
      });
      res.json({
        user: { id: 'admin', email: req.session.adminEmail, role: 'admin' },
        csrfToken: req.session.csrfToken,
      });
    } catch (error) {
      next(error);
    }
  });

router.get('/me', async (req, res, next) => {
  if (req.session.isAdmin) {
    return res.json({
      user: { id: 'admin', email: req.session.adminEmail, role: 'admin' },
    });
  }

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Please sign in.' });
  }

  try {
    const [rows] = await pool.execute(
      `SELECT CAST(id AS CHAR) AS id, email
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [req.session.userId],
    );

    if (!rows.length) {
      return req.session.destroy((error) => {
        if (error) return next(error);

        res.clearCookie('commonground.sid', {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
        });

        res.status(401).json({ error: 'Please sign in.' });
      });
    }

    res.json({
      user: {
        id: rows[0].id,
        email: rows[0].email,
        role: 'member',
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', requireCsrf, (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);

    res.clearCookie('commonground.sid', {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });

    res.status(204).end();
  });
});

  // Do not return database errors, SQL, or credentials to the client.
  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    console.error('Authentication request failed.');
    res.status(500).json({
      error: 'Unable to complete the request. Please try again later.',
    });
  });

  return router;
};