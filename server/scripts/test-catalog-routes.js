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
    // A search containing only spaces will be rejected
    assert.equal(
    (await fetch(`${base}/api/interests/search?q=%20%20%20`)).status,
    400,
    );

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
    // Extra spaces surrounding a valid query will be trimmed and accepted
    const Responce_trim=await fetch(`${base}/api/interests/search?q=%20running%20`);
    assert.equal(Responce_trim.status, 200);
    assert.deepEqual(calls.at(-1).params, ['running', 'running', 'running']);
    // Database errors should return a server error instead of crashing the server.
    const base_plan=db.execute;
    db.execute=async () =>{
        throw new Error('Database error - simulation');
    };
    try{
        const Response= await fetch(
            `${base}/api/interests/search?q=running`
        );
        assert.equal(Response.status, 500);
    // Server should still respond to other requests after a database error.
    const db_health= await fetch(`${base}/api/health`);
    assert.equal(db_health.status, 200);
    }
    finally{
        db.execute=base_plan;
    }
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
