const path = require('node:path');
const mysql = require('mysql2/promise');
const {
  getBookMetadata,
} = require('./book-search-metadata');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
  quiet: true,
});

// Controlled mappings: Open Library subjects are not all genres.
const genreMappings = [
  {
    slug: 'book-genre-fantasy',
    name: 'Fantasy Books',
    subjects: ['fantasy', 'fantasy fiction'],
  },
  {
    slug: 'book-genre-science-fiction',
    name: 'Science Fiction Books',
    subjects: ['science fiction'],
  },
  {
    slug: 'topic-mystery-fiction',
    name: 'Mystery & Detective Fiction',
    subjects: ['mystery fiction', 'detective and mystery stories'],
  },
];

async function saveBookMetadata(db, interestId, metadata) {
  if (!metadata) return;

  const authors = metadata.authors
    .filter((name) => typeof name === 'string' && name.trim())
    .map((name) => name.trim());

  const year = Number.isInteger(metadata.firstPublishYear) &&
    metadata.firstPublishYear > 0 &&
    metadata.firstPublishYear <= 9999
    ? metadata.firstPublishYear
    : null;

  await db.execute(
    `INSERT INTO book_metadata
       (interest_id, authors_json, first_publish_year, image_url)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       authors_json = IF(
         JSON_LENGTH(VALUES(authors_json)) > 0,
         VALUES(authors_json),
         authors_json
       ),
       first_publish_year = COALESCE(
         VALUES(first_publish_year), first_publish_year
       ),
       image_url = COALESCE(VALUES(image_url), image_url)`,
    [
      interestId,
      JSON.stringify(authors),
      year,
      metadata.imageUrl,
    ],
  );
}

async function importBook(db, externalId) {
  const userAgent = process.env.OPEN_LIBRARY_USER_AGENT?.trim();

  if (typeof externalId !== 'string' || !/^OL\d+W$/.test(externalId)) {
    throw new Error('Provide a valid Open Library work ID.');
  }

  const metadata = getBookMetadata(externalId);

  const [existingBooks] = await db.execute(
    `SELECT CAST(i.id AS CHAR) AS id
    FROM interest_sources s
    JOIN interests i ON i.id = s.interest_id
    WHERE s.source_name = 'openlibrary'
      AND s.entity_type = 'work'
      AND s.external_id = ?
      AND i.kind = 'book'
    LIMIT 1`,
    [externalId],
  );

  if (existingBooks.length) {
    const interestId = existingBooks[0].id;

    await saveBookMetadata(db, interestId, metadata);

    return interestId;
  }

  if (!userAgent) {
    throw new Error('Missing OPEN_LIBRARY_USER_AGENT in server/.env.');
  }

  const response = await fetch(
    `https://openlibrary.org/works/${externalId}.json`,
    {
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    },
  );

  if (!response.ok) {
    throw new Error(`Open Library returned HTTP ${response.status}.`);
  }

  const book = await response.json();

  if (
    book.key !== `/works/${externalId}` ||
    typeof book.title !== 'string' ||
    !book.title.trim() ||
    book.title.trim().length > 255
  ) {
    throw new Error('Invalid book identity or title.');
  }

  if (
    book.subjects !== undefined &&
    (!Array.isArray(book.subjects) ||
      !book.subjects.every((subject) => typeof subject === 'string'))
  ) {
    throw new Error('Unexpected book subjects.');
  }

  const subjects = new Set(
    (book.subjects || []).map((subject) =>
      subject.trim().toLowerCase().replace(/\s+/g, ' '),
    ),
  );

  const matchedGenres = genreMappings.filter((genre) =>
    genre.subjects.some((subject) => subjects.has(subject)),
  );

  try {
    await db.beginTransaction();

    // Look IDs up as strings rather than assuming a particular local ID.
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

    const readingId = await ensureInterest(
      'category-reading',
      'Reading',
      'category',
    );

    const bookId = await ensureInterest(
      `openlibrary-work-${externalId}`,
      book.title.trim(),
      'book',
    );

    await db.execute(
      `INSERT INTO interest_sources
         (interest_id, source_name, entity_type, external_id)
       VALUES (?, 'openlibrary', 'work', ?)
       ON DUPLICATE KEY UPDATE external_id = VALUES(external_id)`,
      [bookId, externalId],
    );

    const [sources] = await db.execute(
      `SELECT CAST(interest_id AS CHAR) AS interest_id
       FROM interest_sources
       WHERE source_name = 'openlibrary'
         AND entity_type = 'work'
         AND external_id = ?`,
      [externalId],
    );

    if (sources[0].interest_id !== bookId) {
      throw new Error('This Open Library work maps to another interest.');
    }

    // Every book belongs to Reading, including books without mapped genres.
    await link(readingId, bookId);

    for (const genre of matchedGenres) {
      const genreId = await ensureInterest(
        genre.slug,
        genre.name,
        'genre',
      );

      await link(readingId, genreId);
      await link(genreId, bookId);
    }

    await saveBookMetadata(db, bookId, metadata);

    await db.commit();

    return String(bookId);
  } catch (error) {
    await db.rollback();
    throw error;
  } 
}

module.exports = { importBook };