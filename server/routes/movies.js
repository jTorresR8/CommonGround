const express = require('express');

const router = express.Router();

router.get('/search', async (req, res) => {
  const query = req.query.q;

  if (typeof query !== 'string' || !query.trim() || query.trim().length > 200) {
    return res.status(400).json({
      error: 'Enter a movie title between 1 and 200 characters.',
    });
  }

  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();

  if (!token) {
    return res.status(503).json({
      error: 'Movie search is not configured.',
    });
  }

  const url = new URL('https://api.themoviedb.org/3/search/movie');
  url.searchParams.set('query', query.trim());
  url.searchParams.set('include_adult', 'false');
  url.searchParams.set('language', 'en-US');
  url.searchParams.set('page', '1');

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.error('TMDB search failed. HTTP status:', response.status);

      return res.status(502).json({
        error: 'Movie search is temporarily unavailable.',
      });
    }

    const data = await response.json();

    if (!Array.isArray(data.results)) {
      throw new Error('Unexpected movie search response');
    }

    return res.json({
      results: data.results.map((movie) => ({
        source: 'tmdb',
        externalId: String(movie.id),
        imageUrl: movie.poster_path
          ? `https://image.tmdb.org/t/p/w185${movie.poster_path}`
          : null,
        title: movie.title,
        releaseDate: movie.release_date || null,
        overview: movie.overview || '',
        genreIds: movie.genre_ids || [],
      })),
      page: data.page,
      totalPages: data.total_pages,
    });
  } catch (error) {
    const timedOut = error.name === 'TimeoutError';

    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? 'Movie search timed out. Please try again.'
        : 'Unable to contact the movie service.',
    });
  }
});

router.get('/genres', async (req, res) => {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();

  if (!token) {
    return res.status(503).json({
      error: 'Movie genres are not configured.',
    });
  }

  try {
    const response = await fetch(
      'https://api.themoviedb.org/3/genre/movie/list?language=en',
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(10000),
      },
    );

    if (!response.ok) {
      console.error('TMDB genres failed. HTTP status:', response.status);

      return res.status(502).json({
        error: 'Movie genres are temporarily unavailable.',
      });
    }

    const data = await response.json();

    if (
      !Array.isArray(data.genres) ||
      !data.genres.every(
        (genre) => Number.isInteger(genre.id) && typeof genre.name === 'string',
      )
    ) {
      throw new Error('Unexpected genre response');
    }

    return res.json({ genres: data.genres });
  } catch (error) {
    const timedOut = error.name === 'TimeoutError';

    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? 'Genre request timed out. Please try again.'
        : 'Unable to retrieve movie genres.',
    });
  }
});

module.exports = router;
