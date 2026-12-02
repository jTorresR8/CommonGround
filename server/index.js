require('dotenv').config({
  path: require('node:path').join(__dirname, '.env'),
});
const express = require('express');
const cors = require('cors');
const path = require('node:path');
const mysql = require('mysql2/promise');
const movieRoutes = require('./routes/movies');
const bookRoutes = require('./routes/books');
const musicRoutes = require('./routes/music');
const createCatalogRoutes = require('./routes/catalog');
const createAuthRoutes = require('./routes/auth');
const createSocialConnectionRoutes = require('./routes/social-connections');
const createSessionMiddleware = require('./middleware/session');
const createProfileRoutes = require('./routes/profiles');
const createMessageRoutes = require('./routes/messages');
const { createServer } = require('node:http');
const { Server } = require('socket.io');
const createAdminRoutes = require('./routes/admin');
const createProfilePhotoRoutes = require('./routes/profile-photos');
const createPhotoRoutes = require('./routes/photos');
const createClubRoutes = require('./routes/clubs');

const corsOptions = {
  origin: (origin, callback) => {
    const allowedOrigins = [
      process.env.CLIENT_URL,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:5174',
      'http://127.0.0.1:5174',
      'http://localhost:5175',
      'http://127.0.0.1:5175',
    ].filter(Boolean);

    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
};
const app = express();
app.set('trust proxy', 1);
app.use(cors(corsOptions));
app.use(express.json());
app.use('/api/movies', movieRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/music', musicRoutes);

const PORT = process.env.PORT || 5000;

// Basic DB connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

app.use('/api', createCatalogRoutes(pool));


app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});



async function startServer() {
  const sessionMiddleware = await createSessionMiddleware(pool);

  app.use(sessionMiddleware);
  app.use('/api/auth', createAuthRoutes(pool));
  app.use('/api/social-connections', createSocialConnectionRoutes(pool));
  app.use('/api/admin', createAdminRoutes(pool));
  // Authentication and protected profile routes will go here.

  app.use('/api/club-media', createProfilePhotoRoutes(pool, 'club'));
  app.use('/api/clubs', createClubRoutes(pool));
  app.use('/api/profiles', createProfileRoutes(pool));
  app.use('/api/profiles', createProfilePhotoRoutes(pool));
  app.use('/api/photos', createPhotoRoutes(pool));
  app.use('/api/matches', createMessageRoutes(pool));

  if (process.env.NODE_ENV === 'production') {
    const clientDirectory = path.join(__dirname, '..', 'client', 'dist');

    // Keep unknown API requests from returning the website's HTML.
    app.use('/api', (req, res) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });

    app.use(express.static(clientDirectory));

    app.get('/{*path}', (req, res) => {
      res.sendFile(path.join(clientDirectory, 'index.html'));
    });
  }

  const httpServer = createServer(app);

  const io = new Server(httpServer, {
    cors: corsOptions,
    maxHttpBufferSize: 16 * 1024,
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;

      if (!origin) {
        const requestUrl = new URL(req.url, 'http://localhost');
        callback(null, requestUrl.searchParams.get('transport') === 'polling');
        return;
      }

      corsOptions.origin(origin, (error, allowed) => {
        callback(null, !error && allowed === true);
      });
    },
  });

  // Share the existing login session.
  io.engine.use(sessionMiddleware);

  io.use((socket, next) => {
    const session = socket.request.session;
    const suppliedToken = socket.handshake.auth?.csrfToken;

    if (
      !session?.userId ||
      typeof suppliedToken !== 'string' ||
      !/^[a-f0-9]{64}$/.test(suppliedToken) ||
      suppliedToken !== session.csrfToken
    ) {
      return next(new Error('Please sign in again.'));
    }

    next();
  });

  io.on('connection', (socket) => {
    const userId = String(socket.request.session.userId);

    // Only the server chooses which account receives notifications.
    socket.join(`user:${userId}`);

    let checkingSession = false;

    const sessionCheck = setInterval(() => {
      if (checkingSession) return;
      checkingSession = true;

      socket.request.session.reload((error) => {
        checkingSession = false;

        if (
          error ||
          String(socket.request.session?.userId) !== userId
        ) {
          socket.disconnect(true);
        }
      });
    }, 30_000);

    socket.on('disconnect', () => {
      clearInterval(sessionCheck);
    });
  });

  app.set('io', io);

  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch(async (error) => {
  console.error('Server startup failed:', error.message);
  await pool.end();
  process.exitCode = 1;
});