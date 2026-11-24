const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);

module.exports = async function createSessionMiddleware(pool) {
  const secret = process.env.SESSION_SECRET;

  if (typeof secret !== 'string' || secret.trim().length < 64) {
    throw new Error(
      'SESSION_SECRET must contain the generated 64-character value.',
    );
  }

  const store = new MySQLStore(
    {
      createDatabaseTable: false,
      clearExpired: true,
      checkExpirationInterval: 15 * 60 * 1000,
      expiration: 8 * 60 * 60 * 1000,
      endConnectionOnClose: false,
    },
    pool,
  );

  await store.onReady();

  return session({
    name: 'commonground.sid',
    secret,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000,
      path: '/',
    },
  });
};