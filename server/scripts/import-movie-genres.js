const path = require('node:path');
require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});

const mysql = require('mysql2/promise');

async function main() {
  // Read genres from our running backend.
  const port = process.env.PORT || 5001;
  const response = await fetch(`http://127.0.0.1:${port}/api/movies/genres`, {
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`Genre request failed: HTTP ${response.status}`);
  }

  const { genres } = await response.json();

  if (
    !Array.isArray(genres) ||
    genres.length === 0 ||
    !genres.every(
      (genre) =>
        Number.isInteger(genre.id) &&
        typeof genre.name === 'string' &&
        genre.name.trim(),
    )
  ) {
    throw new Error('Invalid genre data');
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  try {
    await connection.beginTransaction();

    // Reuse existing interests when this script runs again.
    async function saveInterest(slug, name, kind) {
      const [result] = await connection.execute(
        `INSERT INTO interests (slug, name, kind)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
           id = LAST_INSERT_ID(id),
           name = VALUES(name)`,
        [slug, name, kind],
      );

      return result.insertId;
    }

    const moviesId = await saveInterest(
      'category-movies',
      'Movies',
      'category',
    );

    for (const genre of genres) {
      const genreId = await saveInterest(
        `tmdb-movie-genre-${genre.id}`,
        genre.name,
        'genre',
      );

      await connection.execute(
        `INSERT INTO interest_sources
           (interest_id, source_name, entity_type, external_id)
         VALUES (?, 'tmdb', 'movie_genre', ?)
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
        [genreId, String(genre.id)],
      );

      // Detect an existing source mapped to a different interest.
      const [sources] = await connection.execute(
        `SELECT interest_id FROM interest_sources
         WHERE source_name = 'tmdb'
           AND entity_type = 'movie_genre'
           AND external_id = ?`,
        [String(genre.id)],
      );

      if (String(sources[0].interest_id) !== String(genreId)) {
        throw new Error(`Conflicting mapping for genre ${genre.id}`);
      }

      await connection.execute(
        `INSERT INTO interest_relationships (parent_id, child_id)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE parent_id = VALUES(parent_id)`,
        [moviesId, genreId],
      );
    }

    await connection.commit();
    console.log(`Imported Movies and ${genres.length} movie genres.`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error('Import failed:', error.message);
  process.exitCode = 1;
});
