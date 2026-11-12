require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const movieRoutes = require('./routes/movies');
const bookRoutes = require('./routes/books');
const musicRoutes = require('./routes/music');
const createCatalogRoutes = require('./routes/catalog');
const createAuthRoutes = require('./routes/auth');
const createSessionMiddleware = require('./middleware/session');
const createProfileRoutes = require('./routes/profiles');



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
  // Authentication and protected profile routes will go here.

  app.use('/api/profiles', createProfileRoutes(pool));

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch(async (error) => {
  console.error('Server startup failed:', error.message);
  await pool.end();
  process.exitCode = 1;
});