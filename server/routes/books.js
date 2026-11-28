const express = require('express');
const {
  rememberBookMetadata,
} = require('../services/book-search-metadata');

const router = express.Router();
let nextRequestAt = 0;

router.get('/search', async (req, res) => {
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

  const userAgent = process.env.OPEN_LIBRARY_USER_AGENT?.trim();

  if (!userAgent) {
    return res.status(503).json({
      error: 'Book search is not configured.',
    });
  }

  // Limit this server process to at most one provider request per 1.1 seconds.
  const now = Date.now();

  if (now < nextRequestAt) {
    res.set('Retry-After', '2');

    return res.status(429).json({
      error: 'Please wait a moment before searching again.',
    });
  }

  nextRequestAt = now + 1100;

  const url = new URL('https://openlibrary.org/search.json');
  url.searchParams.set('q', query.trim());
  url.searchParams.set('limit', '20');
  url.searchParams.set(
    'fields',
    'key,title,author_name,first_publish_year,cover_i'
  );

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.error('Open Library search failed:', response.status);

      return res.status(502).json({
        error: 'Book search is temporarily unavailable.',
      });
    }

    const data = await response.json();

    if (!Array.isArray(data.docs)) {
      throw new Error('Unexpected book search response');
    }

    const results = data.docs.flatMap((book) => {
      const externalId =
        typeof book.key === 'string'
          ? book.key.replace(/^\/works\//, '')
          : '';

      if (
        !/^OL\d+W$/.test(externalId) ||
        typeof book.title !== 'string' ||
        !book.title.trim()
      ) {
        return [];
      }

      return [{
        source: 'openlibrary',
        entityType: 'work',
        externalId,
        title: book.title,
        authors: Array.isArray(book.author_name)
          ? book.author_name.filter((name) => typeof name === 'string')
          : [],
        firstPublishYear: book.first_publish_year ?? null,
        imageUrl: Number.isInteger(book.cover_i) && book.cover_i > 0
          ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg?default=false`
          : null,
      }];
    });

    rememberBookMetadata(results);

    return res.json({ results });
  } catch (error) {
    const timedOut = error.name === 'TimeoutError';

    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? 'Book search timed out. Please try again.'
        : 'Unable to contact the book service.',
    });
  }
});

module.exports = router;