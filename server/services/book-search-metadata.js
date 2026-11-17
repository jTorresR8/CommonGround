const entries = new Map();
const MAX_ENTRIES = 500;
const TTL_MS = 30 * 60 * 1000;

function rememberBookMetadata(results) {
  const expiresAt = Date.now() + TTL_MS;

  for (const book of results) {
    entries.delete(book.externalId);

    entries.set(book.externalId, {
      authors: [...book.authors],
      firstPublishYear: book.firstPublishYear,
      imageUrl: book.imageUrl,
      expiresAt,
    });

    while (entries.size > MAX_ENTRIES) {
      entries.delete(entries.keys().next().value);
    }
  }
}

function getBookMetadata(externalId) {
  const entry = entries.get(externalId);

  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    entries.delete(externalId);
    return null;
  }

  return {
    authors: [...entry.authors],
    firstPublishYear: entry.firstPublishYear,
    imageUrl: entry.imageUrl,
  };
}

module.exports = {
  rememberBookMetadata,
  getBookMetadata,
};