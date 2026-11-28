const { artistImages } = require('../services/artist-images');
// Only map recognized genres. Other MusicBrainz genres are reported below.
const genreMappings = [
  { slug: 'music-genre-pop', name: 'Pop', aliases: ['pop'] },
  { slug: 'music-genre-rock', name: 'Rock', aliases: ['rock'] },
  { slug: 'music-genre-country', name: 'Country', aliases: ['country'] },
  { slug: 'music-genre-hip-hop', name: 'Hip-Hop', aliases: ['hip hop', 'hip-hop'] },
  { slug: 'music-genre-rnb', name: 'R&B', aliases: ['r&b', 'rhythm and blues'] },
  { slug: 'music-genre-electronic', name: 'Electronic', aliases: ['electronic'] },
  { slug: 'music-genre-classical', name: 'Classical', aliases: ['classical'] },
  { slug: 'music-genre-metal', name: 'Metal', aliases: ['metal', 'heavy metal'] },
  { slug: 'music-genre-folk', name: 'Folk', aliases: ['folk'] },
  { slug: 'music-genre-blues', name: 'Blues', aliases: ['blues'] },
  { slug: 'topic-jazz', name: 'Jazz', aliases: ['jazz'] },
  { slug: 'topic-k-pop', name: 'K-Pop', aliases: ['k-pop'] },
  { slug: 'topic-j-pop', name: 'J-Pop', aliases: ['j-pop'] },
];

async function importArtist(db, externalId) {
  const userAgent = process.env.MUSICBRAINZ_USER_AGENT?.trim();

  if (
    !externalId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(externalId)
  ) {
    throw new Error('Provide a valid MusicBrainz artist ID.');
  }

  if (!userAgent) {
    throw new Error('Missing MUSICBRAINZ_USER_AGENT in server/.env.');
  }

  const url = new URL(
    `https://musicbrainz.org/ws/2/artist/${externalId}`,
  );
  url.searchParams.set('inc', 'genres');
  url.searchParams.set('fmt', 'json');

  const response = await fetch(url, {
    headers: {
      'User-Agent': userAgent,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`MusicBrainz returned HTTP ${response.status}.`);
  }

  const artist = await response.json();
  const images = await artistImages([externalId]);

  if (
    artist.id !== externalId ||
    typeof artist.name !== 'string' ||
    !artist.name.trim() ||
    artist.name.trim().length > 255
  ) {
    throw new Error('Invalid artist identity or name.');
  }

  if (
    artist.genres !== undefined &&
    (
      !Array.isArray(artist.genres) ||
      !artist.genres.every(
        (genre) => genre && typeof genre.name === 'string',
      )
    )
  ) {
    throw new Error('Unexpected artist genres.');
  }

  const genreNames = new Set(
    (artist.genres || []).map((genre) =>
      genre.name.trim().toLowerCase(),
    ),
  );

  const matchedGenres = genreMappings.filter((genre) =>
    genre.aliases.some((alias) => genreNames.has(alias)),
  );

  try {
    await db.beginTransaction();

    async function ensureInterest(slug, name, kind) {
      await db.execute(
        `INSERT INTO interests (slug, name, kind)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE slug = VALUES(slug)`,
        [slug, name, kind],
      );

      const [rows] = await db.execute(
        'SELECT CAST(id AS CHAR) AS id FROM interests WHERE slug = ?',
        [slug],
      );

      return rows[0].id;
    }

    async function link(parentId, childId) {
      await db.execute(
        `INSERT INTO interest_relationships (parent_id, child_id)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE parent_id = VALUES(parent_id)`,
        [parentId, childId],
      );
    }

    const musicId = await ensureInterest(
      'category-music',
      'Music',
      'category',
    );

    const artistId = await ensureInterest(
      `musicbrainz-artist-${externalId}`,
      artist.name.trim(),
      'artist',
    );

    await db.execute(
      `INSERT INTO interest_sources
         (interest_id, source_name, entity_type, external_id)
       VALUES (?, 'musicbrainz', 'artist', ?)
       ON DUPLICATE KEY UPDATE external_id = VALUES(external_id)`,
      [artistId, externalId],
    );

    const [sources] = await db.execute(
      `SELECT CAST(interest_id AS CHAR) AS interest_id
       FROM interest_sources
       WHERE source_name = 'musicbrainz'
         AND entity_type = 'artist'
         AND external_id = ?`,
      [externalId],
    );

    if (sources[0].interest_id !== artistId) {
      throw new Error('This MusicBrainz artist maps to another interest.');
    }

    // Artists remain under Music even when no genre is recognized.
    await link(musicId, artistId);

    for (const genre of matchedGenres) {
      const genreId = await ensureInterest(
        genre.slug,
        genre.name,
        'genre',
      );

      await link(musicId, genreId);
      await link(genreId, artistId);
    }

    if (images.has(externalId)) {
      await db.execute(
        'INSERT INTO artist_metadata (interest_id, image_url) VALUES (?, ?) ON DUPLICATE KEY UPDATE image_url = VALUES(image_url)',
        [artistId, images.get(externalId)],
      );
    }
    await db.commit();

    return artistId;
  } catch (error) {
    await db.rollback();
    throw error;
  }
}

module.exports = { importArtist };
