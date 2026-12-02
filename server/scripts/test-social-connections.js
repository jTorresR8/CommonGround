const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
const { createHash } = require('node:crypto');
const createSocialConnectionRoutes = require('../routes/social-connections');

async function main() {
  for (const provider of ['LINKEDIN', 'INSTAGRAM', 'GITHUB', 'DISCORD']) {
    process.env[provider + '_CLIENT_ID'] = 'test-client';
    process.env[provider + '_CLIENT_SECRET'] = 'test-secret';
    process.env[provider + '_REDIRECT_URI'] =
      'https://example.test/api/social-connections/' + provider.toLowerCase() + '/callback';
  }
  process.env.CLIENT_URL = 'https://example.test';

  const csrfToken = 'f'.repeat(64);
  const sessions = {
    first: { userId: '1', csrfToken, save(callback) { callback(); } },
    second: { userId: '2', csrfToken, save(callback) { callback(); } },
  };
  const rows = [];
  let providerCalls = 0;
  let githubChallenge;
  const db = {
    async execute(sql, params) {
      if (sql.startsWith('SELECT provider_account_id')) {
        return [rows.filter(row => row.userId === params[0] && row.provider === params[1])
          .map(row => ({ accountId: row.id, displayName: row.displayName }))];
      }
      if (sql.startsWith('UPDATE')) {
        const [url, userId, provider, id] = params;
        const row = rows.find(row => row.userId === userId && row.provider === provider && row.id === id);
        if (row) row.discoveryUrl = url;
        return [{ affectedRows: row ? 1 : 0 }];
      }
      if (sql.startsWith('SELECT')) {
        return [rows.filter(row => row.userId === params[0]).map(
          ({ provider, displayName, discoveryUrl }) => ({ provider, displayName, discoveryUrl }),
        )];
      }
      if (sql.startsWith('INSERT')) {
        const [userId, provider, id, displayName] = params;
        if (rows.some(row => row.provider === provider && (row.userId === userId || row.id === id))) {
          throw Object.assign(new Error('Duplicate'), { code: 'ER_DUP_ENTRY' });
        }
        rows.push({ userId, provider, id, displayName, discoveryUrl: null });
        return [];
      }
      const [userId, provider] = params;
      const index = rows.findIndex(row => row.userId === userId && row.provider === provider);
      if (index !== -1) rows.splice(index, 1);
      return [];
    },
  };
  async function providerFetch(url, options) {
    providerCalls++;
    if (options.method === 'POST') {
      assert.equal(options.body.get('code'), 'sample-code');
      if (url === 'https://github.com/login/oauth/access_token') {
        assert.equal(options.headers.Accept, 'application/json');
        const verifier = options.body.get('code_verifier');
        assert.equal(createHash('sha256').update(verifier).digest('base64url'), githubChallenge);
      }
      return Response.json({ access_token: 'test-token' });
    }
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    if (url === 'https://api.github.com/user') {
      return Response.json({ id: 12345, login: 'test-coder' });
    }
    if (url === 'https://discord.com/api/v10/users/@me') {
      return Response.json({ id: '123456789012345678', username: 'test-discord' });
    }
    if (url.includes('instagram.com')) {
      return Response.json({ user_id: '123456789012345678', username: 'test-creator' });
    }
    return Response.json({ sub: 'linkedin-id', name: 'Test Member' });
  }

  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.session = sessions[req.get('X-Test-User')];
    next();
  });
  app.use('/api/social-connections', createSocialConnectionRoutes(db, providerFetch));
  const server = app.listen(0, '127.0.0.1');

  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port + '/api/social-connections';
    function request(path, user, method = 'GET', includeCsrf = true, data) {
      const headers = {};
      if (user) headers['X-Test-User'] = user;
      if (includeCsrf) headers['X-CSRF-Token'] = csrfToken;
      if (data) headers['Content-Type'] = 'application/json';
      return fetch(base + path, { method, headers, redirect: 'manual', body: JSON.stringify(data) });
    }

    async function start(provider, user, expectedScope) {
      const response = await request('/' + provider + '/start', user, 'POST');
      assert.equal(response.status, 200);
      const url = new URL((await response.json()).authorizationUrl);
      assert.equal(url.searchParams.get('scope'), expectedScope);
      assert.ok(url.searchParams.get('state'));
      if (provider === 'github') {
        assert.equal(url.origin, 'https://github.com');
        assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
        githubChallenge = url.searchParams.get('code_challenge');
        assert.ok(githubChallenge);
      }
      return '/' + provider + '/callback?code=sample-code&state=' + url.searchParams.get('state');
    }

    assert.equal((await request('/')).status, 401);
    assert.equal((await request('/linkedin/start', 'first', 'POST', false)).status, 403);

    const callback = await start('linkedin', 'first', 'openid profile');
    assert.equal((await request(callback, 'second')).status, 403);
    assert.equal(providerCalls, 0);
    const linked = await request(callback, 'first');
    assert.equal(linked.status, 303);
    assert.equal(new URL(linked.headers.get('location')).searchParams.get('social'), 'connected');
    assert.equal((await request(callback, 'first')).status, 403);
    assert.equal(providerCalls, 2);

    const linkedInUrl = 'https://www.linkedin.com/in/test-member/';
    const show = { show: true, profileUrl: linkedInUrl };
    assert.equal(rows[0].discoveryUrl, null);
    assert.equal((await request('/linkedin/discovery', 'first', 'PATCH', false, show)).status, 403);
    assert.equal((await request('/linkedin/discovery', 'second', 'PATCH', true, show)).status, 404);
    assert.equal((await request('/linkedin/discovery', 'first', 'PATCH', true, {
      show: true, profileUrl: 'https://example.test/in/test-member/',
    })).status, 400);
    const shared = await request('/linkedin/discovery', 'first', 'PATCH', true, show);
    assert.deepEqual(await shared.json(), { discoveryUrl: linkedInUrl });
    const hidden = await request('/linkedin/discovery', 'first', 'PATCH', true, { show: false });
    assert.deepEqual(await hidden.json(), { discoveryUrl: null });

    const duplicate = await start('linkedin', 'second', 'openid profile');
    const rejected = await request(duplicate, 'second');
    assert.equal(new URL(rejected.headers.get('location')).searchParams.get('social'), 'already-linked');
    assert.deepEqual((await (await request('/', 'second')).json()).connections, []);

    const instagram = await start('instagram', 'first', 'instagram_business_basic');
    const linkedInstagram = await request(instagram, 'first');
    assert.equal(new URL(linkedInstagram.headers.get('location')).searchParams.get('social'), 'connected');
    assert.equal((await request('/linkedin', 'first', 'DELETE', false)).status, 403);
    await request('/linkedin', 'second', 'DELETE');
    assert.equal((await (await request('/', 'first')).json()).connections.length, 2);

    assert.equal((await request('/linkedin', 'first', 'DELETE')).status, 204);
    assert.deepEqual((await (await request('/', 'first')).json()).connections, [
      { provider: 'instagram', displayName: 'test-creator', discoveryUrl: null },
    ]);
    for (const [provider, scope, expectedId, displayName] of [
      ['github', 'read:user', '12345', 'test-coder'],
      ['discord', 'identify', '123456789012345678', 'test-discord'],
    ]) {
      const callback = await start(provider, 'first', scope);
      const response = await request(callback, 'first');
      assert.equal(response.status, 303);
      assert.equal(new URL(response.headers.get('location')).searchParams.get('social'), 'connected');
      assert.equal(rows.find(row => row.provider === provider).id, expectedId);
      const { connections } = await (await request('/', 'first')).json();
      assert.ok(connections.some(link => link.provider === provider && link.displayName === displayName));
      assert.equal((await request('/' + provider, 'first', 'DELETE')).status, 204);
    }

    console.log('Social connection checks passed: LinkedIn, Instagram, GitHub, and Discord.');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
