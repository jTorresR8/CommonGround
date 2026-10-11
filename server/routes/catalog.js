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

  return router;
};
