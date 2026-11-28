const { artistImages } = require('../services/artist-images');
const express = require('express');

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
      error: 'Enter an artist search between 1 and 200 characters.',
    });
  }

  const userAgent = process.env.MUSICBRAINZ_USER_AGENT?.trim();

  if (!userAgent) {
    return res.status(503).json({
      error: 'Music search is not configured.',
    });
  }

  const now = Date.now();

  if (now < nextRequestAt) {
    res.set('Retry-After', '2');

    return res.status(429).json({
      error: 'Please wait a moment before searching again.',
    });
  }

  nextRequestAt = now + 1100;

  const url = new URL('https://musicbrainz.org/ws/2/artist/');
  url.searchParams.set('query', query.trim());
  url.searchParams.set('fmt', 'json');
  url.searchParams.set('limit', '20');

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.error('MusicBrainz search failed:', response.status);

      return res.status(502).json({
        error: 'Music search is temporarily unavailable.',
      });
    }

    const data = await response.json();

    if (!Array.isArray(data.artists)) {
      throw new Error('Unexpected artist search response');
    }

    const results = data.artists.flatMap((artist) => {
      if (
        typeof artist.id !== 'string' ||
        typeof artist.name !== 'string' ||
        !artist.name.trim()
      ) {
        return [];
      }

      return [{
        source: 'musicbrainz',
        entityType: 'artist',
        externalId: artist.id,
        name: artist.name,
        artistType: artist.type || null,
        country: artist.country || null,
        disambiguation: artist.disambiguation || '',
      }];
    });

    const images = await artistImages(results.map(artist => artist.externalId));
    return res.json({ results: results.map(artist => ({
      ...artist, imageUrl: images.get(artist.externalId) ?? null,
    })) });
  } catch (error) {
    const timedOut = error.name === 'TimeoutError';

    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? 'Music search timed out. Please try again.'
        : 'Unable to contact the music service.',
    });
  }
});

module.exports = router;