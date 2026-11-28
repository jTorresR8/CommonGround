async function importMovie(connection, externalId) {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();

  if (!externalId || !/^[1-9]\d*$/.test(externalId)) {
    throw new Error('Usage: node scripts/import-movie.js MOVIE_ID');
  }

  if (!token) {
    throw new Error('Missing TMDB_READ_ACCESS_TOKEN in .env');
  }

  const response = await fetch(
    `https://api.themoviedb.org/3/movie/${externalId}?language=en-US`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    },
  );

  if (!response.ok) {
    throw new Error(`TMDB request failed: HTTP ${response.status}`);
  }

  const movie = await response.json();

  if (
    String(movie.id) !== externalId ||
    typeof movie.title !== 'string' ||
    !movie.title.trim() ||
    !Array.isArray(movie.genres) ||
    !movie.genres.every(
      (genre) => Number.isInteger(genre.id) && typeof genre.name === 'string',
    )
  ) {
    throw new Error('Unexpected movie data');
  }

  try {
    await connection.beginTransaction();

    // Find the genres imported in the previous step.
    const genreInterestIds = [];

    for (const genre of movie.genres) {
      const [rows] = await connection.execute(
        `SELECT interest_id FROM interest_sources
         WHERE source_name = 'tmdb'
           AND entity_type = 'movie_genre'
           AND external_id = ?`,
        [String(genre.id)],
      );

      if (rows.length === 0) {
        throw new Error(
          `Missing genre ${genre.name}. Run import-movie-genres.js first.`,
        );
      }

      genreInterestIds.push(rows[0].interest_id);
    }

    const [result] = await connection.execute(
      `INSERT INTO interests (slug, name, kind)
       VALUES (?, ?, 'movie')
       ON DUPLICATE KEY UPDATE
         id = LAST_INSERT_ID(id),
         name = VALUES(name)`,
      [`tmdb-movie-${externalId}`, movie.title],
    );

    const movieInterestId = result.insertId;

    await connection.execute(
      `INSERT INTO interest_sources
         (interest_id, source_name, entity_type, external_id)
       VALUES (?, 'tmdb', 'movie', ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [movieInterestId, externalId],
    );

    const [sources] = await connection.execute(
      `SELECT interest_id FROM interest_sources
       WHERE source_name = 'tmdb'
         AND entity_type = 'movie'
         AND external_id = ?`,
      [externalId],
    );

    if (String(sources[0].interest_id) !== String(movieInterestId)) {
      throw new Error('Movie source is mapped to another interest');
    }

    for (const genreInterestId of genreInterestIds) {
      await connection.execute(
        `INSERT INTO interest_relationships (parent_id, child_id)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE parent_id = VALUES(parent_id)`,
        [genreInterestId, movieInterestId],
      );
    }

    const posterUrl =
      typeof movie.poster_path === 'string' &&
      /^\/[a-zA-Z0-9._-]+$/.test(movie.poster_path)
        ? `https://image.tmdb.org/t/p/w185${movie.poster_path}`
        : null;

    const releaseDate =
      typeof movie.release_date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(movie.release_date)
        ? movie.release_date
        : null;

    await connection.execute(
      `INSERT INTO movie_metadata
        (interest_id, release_date, poster_url)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE
        release_date = COALESCE(VALUES(release_date), release_date),
        poster_url = COALESCE(VALUES(poster_url), poster_url)`,
      [movieInterestId, releaseDate, posterUrl],
    );

    await connection.commit();

    return String(movieInterestId);
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

module.exports = {importMovie}
