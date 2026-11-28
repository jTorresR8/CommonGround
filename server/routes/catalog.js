const express = require('express');

module.exports = function createCatalogRoutes(pool) {
  const router = express.Router();

  // Both searches require a text query between 1 and 100 characters.
  router.get(['/interests/search', '/courses/search'], (req, res, next) => {
    const query = req.query.q;

    if (
      typeof query !== 'string' ||
      !query.trim() ||
      query.trim().length > 100
    ) {
      return res.status(400).json({
        error: 'Enter a search query between 1 and 100 characters.',
      });
    }

    res.locals.searchQuery = query.trim();
    next();
  });

  router.get('/interests/search', async (req, res) => {
    const query = res.locals.searchQuery;

    try {
      const [results] = await pool.execute(
        `SELECT
           CAST(id AS CHAR) AS id,
           slug,
           name,
           kind
         FROM interests
         WHERE INSTR(name, ?) > 0
           ${req.query.scope === 'general' ? "AND kind IN ('category', 'activity', 'topic')" : ''}
         ORDER BY
           (name = ?) DESC,
           (INSTR(name, ?) = 1) DESC,
           name,
           id
         LIMIT 25`,
        [query, query, query],
      );

      res.json({ results });
    } catch (error) {
      console.error('Interest search failed:', error.code);
      res.status(500).json({
        error: 'Unable to search interests right now.',
      });
    }
  });

  router.get('/courses/search', async (req, res) => {
    const query = res.locals.searchQuery;

    // "CEN 3031" and "CEN3031" should find the same course.
    const courseCode = query.replace(/\s+/g, '').toUpperCase();

    try {
      const [results] = await pool.execute(
        `SELECT
           CAST(id AS CHAR) AS id,
           institution_code AS institutionCode,
           course_code AS courseCode,
           title,
           credits,
           catalog_year AS catalogYear
         FROM courses
         WHERE institution_code = 'UF'
           AND (
             INSTR(course_code, ?) > 0
             OR INSTR(title, ?) > 0
           )
         ORDER BY
           (course_code = ?) DESC,
           (INSTR(course_code, ?) = 1) DESC,
           course_code,
           id
         LIMIT 25`,
        [courseCode, query, courseCode, courseCode],
      );

      res.json({ results });
    } catch (error) {
      console.error('Course search failed:', error.code);
      res.status(500).json({
        error: 'Unable to search courses right now.',
      });
    }
  });

  router.get(['/movies/local-search', '/music/local-search'], async (req, res, next) => {
    const text = typeof req.query.q === 'string' && req.query.q.trim();
    if (!text || text.length > 200) return res.status(400).json({ error: 'Enter 1–200 characters.' });
    const movie = req.path.startsWith('/movies/');
    try {
      const [results] = await pool.execute(
        `SELECT CAST(i.id AS CHAR) AS id, i.name, s.external_id AS externalId,
                s.source_name AS source, s.entity_type AS entityType,
                ${movie ? "DATE_FORMAT(m.release_date, '%Y-%m-%d') AS releaseDate, m.poster_url" : 'm.image_url'} AS imageUrl
         FROM interests i JOIN interest_sources s ON s.interest_id = i.id
         LEFT JOIN ${movie ? 'movie_metadata' : 'artist_metadata'} m ON m.interest_id = i.id
         WHERE s.source_name = ? AND s.entity_type = ? AND INSTR(i.name, ?) > 0
         ORDER BY (i.name = ?) DESC, (INSTR(i.name, ?) = 1) DESC, i.name, i.id LIMIT 20`,
        [movie ? 'tmdb' : 'musicbrainz', movie ? 'movie' : 'artist', text, text, text],
      );
      res.json({ results });
    } catch (error) {
      next(error);
    }
  });

  router.get('/books/local-search', async (req, res) => {
    const query = req.query.q;

    if (
      typeof query !== 'string' ||
      !query.trim() ||
      query.trim().length > 200
    ) {
      return res.status(400).json({
        error: 'Enter a book search between 1 and 200 characters.',
      });
    }

    const text = query.trim();

    try {
      const [rows] = await pool.execute(
        `SELECT
          CAST(i.id AS CHAR) AS id,
          i.name AS title,
          s.external_id AS externalId,
          b.authors_json AS authorsJson,
          b.first_publish_year AS firstPublishYear,
          b.image_url AS imageUrl
        FROM interests i
        JOIN interest_sources s
          ON s.interest_id = i.id
        JOIN book_metadata b
          ON b.interest_id = i.id
        WHERE i.kind = 'book'
          AND s.source_name = 'openlibrary'
          AND s.entity_type = 'work'
          AND INSTR(i.name, ?) > 0
        ORDER BY
          (i.name = ?) DESC,
          (INSTR(i.name, ?) = 1) DESC,
          i.name,
          i.id
        LIMIT 20`,
        [text, text, text],
      );

      res.json({
        results: rows.map((book) => ({
          id: book.id,
          source: 'openlibrary',
          entityType: 'work',
          externalId: book.externalId,
          title: book.title,
          authors: JSON.parse(book.authorsJson),
          firstPublishYear: book.firstPublishYear == null
            ? null
            : Number(book.firstPublishYear),
          imageUrl: book.imageUrl,
        })),
      });
    } catch (error) {
      console.error('Local book search failed:', error.code || error.name);
      res.status(500).json({
        error: 'Unable to search saved books right now.',
      });
    }
  });

  return router;
};
