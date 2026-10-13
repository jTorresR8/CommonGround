// Exercise HTTP behavior without MariaDB or external API calls.
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
const createCatalogRoutes = require('../routes/catalog');
async function main() {
  const calls = [];
  const db = {
    execute: async (sql, params) => {
      calls.push({ sql, params });
      return [[{ id: '1', name: 'Result' }]];
    },
  };
  const app = express();
  app.use('/api', createCatalogRoutes(db));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const suffix of ['', '?q=', '?q=a&q=b']) {
      assert.equal(
        (await fetch(`${base}/api/interests/search${suffix}`)).status,
        400,
      );
    }
    assert.equal(calls.length, 0);
    assert.equal((await fetch(`${base}/api/health`)).status, 200);
    const response = await fetch(`${base}/api/courses/search?q=CEN%203031`);
    assert.equal(response.status, 200);
    assert.deepEqual(calls[0].params, [
      'CEN3031',
      'CEN 3031',
      'CEN3031',
      'CEN3031',
    ]);
    const text = "' OR 1=1 --";
    assert.equal(
      (
        await fetch(
          `${base}/api/interests/search?q=${encodeURIComponent(text)}`,
        )
      ).status,
      200,
    );
    assert.deepEqual(calls[1].params, [text, text, text]);
    assert.ok(!calls[1].sql.includes(text));
    console.log(
      'Catalog route checks passed: validation, health passthrough, course normalization, parameter binding.',
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
