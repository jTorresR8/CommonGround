// Look up by provider identity so namesakes never share a photo by accident.
async function artistImages(ids) {
  const images = new Map();
  const valid = ids.filter(id => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id));
  if (!valid.length) return images;
  const url = new URL('https://query.wikidata.org/sparql');
  url.searchParams.set('format', 'json');
  url.searchParams.set('query', `SELECT ?id ?photo WHERE {
    VALUES ?id { ${valid.map(id => JSON.stringify(id)).join(' ')} }
    ?artist wdt:P434 ?id ; wdt:P18 ?photo .
  }`);
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': process.env.MUSICBRAINZ_USER_AGENT || 'CommonGround/1.0' },
      signal: AbortSignal.timeout(4000),
    });
    if (response.ok) {
      for (const row of (await response.json()).results.bindings) {
        const file = new URL(row.photo.value);
        if (file.hostname !== 'commons.wikimedia.org' || !file.pathname.startsWith('/wiki/Special:FilePath/')) continue;
        file.protocol = 'https:';
        file.searchParams.set('width', '240');
        if (file.href.length <= 2048) images.set(row.id.value, file.href);
      }
    }
  } catch {
    // Artwork is optional. Search and save should survive a provider outage.
  }
  return images;
}
module.exports = { artistImages };
