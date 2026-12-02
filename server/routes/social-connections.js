const express = require('express');
const { createHash, randomBytes } = require('node:crypto');
const requireAuth = require('../middleware/requireAuth');
const requireCsrf = require('../middleware/requireCsrf');

const providers = {
  github: {
    authorize: 'https://github.com/login/oauth/authorize',
    token: 'https://github.com/login/oauth/access_token',
    profile: 'https://api.github.com/user',
    scope: 'read:user',
    idField: 'id',
    nameField: 'login',
  },
  discord: {
    authorize: 'https://discord.com/oauth2/authorize',
    token: 'https://discord.com/api/oauth2/token',
    profile: 'https://discord.com/api/v10/users/@me',
    scope: 'identify',
    idField: 'id',
    nameField: 'username',
  },
  linkedin: {
    authorize: 'https://www.linkedin.com/oauth/v2/authorization',
    token: 'https://www.linkedin.com/oauth/v2/accessToken',
    profile: 'https://api.linkedin.com/v2/userinfo',
    scope: 'openid profile',
    idField: 'sub',
    nameField: 'name',
  },
  instagram: {
    authorize: 'https://www.instagram.com/oauth/authorize',
    token: 'https://api.instagram.com/oauth/access_token',
    profile: 'https://graph.instagram.com/me?fields=user_id,username',
    scope: 'instagram_business_basic',
    idField: 'user_id',
    nameField: 'username',
  },
};

function providerConfig(name) {
  if (!Object.hasOwn(providers, name)) return null;

  const prefix = name.toUpperCase();
  const clientId = process.env[prefix + '_CLIENT_ID'];
  const clientSecret = process.env[prefix + '_CLIENT_SECRET'];
  const redirectUri = process.env[prefix + '_REDIRECT_URI'];
  let redirect;
  try {
    redirect = new URL(redirectUri);
  } catch {
    return null;
  }
  if (!clientId || !clientSecret || !redirect ||
      redirect.username || redirect.password ||
      redirect.pathname !== '/api/social-connections/' + name + '/callback') {
    return null;
  }
  if (redirect.protocol !== 'https:' &&
      !(redirect.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(redirect.hostname))) {
    return null;
  }

  return { ...providers[name], clientId, clientSecret, redirectUri };
}

function saveSession(session) {
  return new Promise((resolve, reject) => {
    session.save(error => error ? reject(error) : resolve());
  });
}

module.exports = function createSocialConnectionRoutes(db, providerFetch = fetch) {
  const router = express.Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const [connections] = await db.execute(
      'SELECT provider, display_name AS displayName, discovery_url AS discoveryUrl FROM social_connections WHERE user_id = ?',
      [req.session.userId],
    );
    const availableProviders = Object.keys(providers).filter(providerConfig);
    res.json({ connections, availableProviders });
  });

  router.post('/:provider/start', requireCsrf, async (req, res) => {
    const { provider } = req.params;
    if (!Object.hasOwn(providers, provider)) {
      return res.status(404).json({ error: 'Unknown provider.' });
    }
    const config = providerConfig(provider);
    if (!config) {
      return res.status(503).json({ error: 'This connection is not set up yet.' });
    }

    const state = randomBytes(32).toString('hex');
    const codeVerifier = provider === 'github' ? randomBytes(32).toString('base64url') : null;
    req.session.socialConnection = {
      codeVerifier,
      provider,
      state,
      expiresAt: Date.now() + 10 * 60 * 1000,
    };
    await saveSession(req.session);

    const url = new URL(config.authorize);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      scope: config.scope,
      state,
    }).toString();
    if (codeVerifier) {
      const challenge = createHash('sha256').update(codeVerifier).digest('base64url');
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
    }
    res.json({ authorizationUrl: url.toString() });
  });

  router.get('/:provider/callback', async (req, res) => {
    const { provider } = req.params;
    const config = providerConfig(provider);
    const flow = req.session.socialConnection;
    if (!config || !flow || flow.provider !== provider ||
        flow.expiresAt <= Date.now() || flow.state !== req.query.state) {
      return res.status(403).json({ error: 'Start a new connection from your profile.' });
    }

    const returnUrl = new URL('/profile', process.env.CLIENT_URL || 'http://localhost:5173');
    function returnToProfile(status) {
      returnUrl.searchParams.set('social', status);
      return res.redirect(303, returnUrl.toString());
    }

    delete req.session.socialConnection;
    await saveSession(req.session);
    if (req.query.error || typeof req.query.code !== 'string' || !req.query.code) {
      return returnToProfile('canceled');
    }

    try {
      const fields = {
        grant_type: 'authorization_code',
        code: req.query.code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
      };
      if (flow.codeVerifier) fields.code_verifier = flow.codeVerifier;
      let body = new URLSearchParams(fields);
      if (provider === 'instagram') {
        body = new FormData();
        for (const [key, value] of Object.entries(fields)) body.set(key, value);
      }

      const tokenResponse = await providerFetch(config.token, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      if (!tokenResponse.ok) return returnToProfile('failed');
      const token = await tokenResponse.json();
      const accessToken = token.access_token ?? token.data?.[0]?.access_token;
      if (typeof accessToken !== 'string' || !accessToken) return returnToProfile('failed');

      const profileResponse = await providerFetch(config.profile, {
        headers: { Authorization: 'Bearer ' + accessToken },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      if (!profileResponse.ok) return returnToProfile('failed');
      const profile = await profileResponse.json();
      let accountId = profile[config.idField];
      // GitHub returns a number. Discord IDs are strings and may exceed JS integer precision.
      if (provider === 'github' && Number.isSafeInteger(accountId) && accountId > 0) {
        accountId = String(accountId);
      }
      if (typeof accountId !== 'string' || !accountId || accountId.length > 255) {
        return returnToProfile('failed');
      }
      const name = profile[config.nameField];
      const displayName = typeof name === 'string' ? name.slice(0, 255) : null;

      await db.execute(
        `INSERT INTO social_connections (user_id, provider, provider_account_id, display_name)
         VALUES (?, ?, ?, ?)`,
        [req.session.userId, provider, accountId, displayName],
      );
      return returnToProfile('connected');
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return returnToProfile('already-linked');
      console.error('Social connection failed for ' + provider);
      return returnToProfile('failed');
    }
  });

  router.patch('/:provider/discovery', requireCsrf, async (req, res) => {
    const { provider } = req.params;
    const { show, profileUrl } = req.body ?? {};
    if (!Object.hasOwn(providers, provider) || typeof show !== 'boolean') {
      return res.status(400).json({ error: 'Choose a provider and whether to share it.' });
    }

    const [rows] = await db.execute(
      'SELECT provider_account_id AS accountId, display_name AS displayName FROM social_connections WHERE user_id = ? AND provider = ?',
      [req.session.userId, provider],
    );
    const link = rows[0];
    if (!link) return res.status(404).json({ error: 'Connect this account first.' });

    let discoveryUrl = null;
    if (show) {
      const name = link.displayName ?? '';
      if (provider === 'github' && /^[a-z0-9-]{1,39}$/i.test(name)) {
        discoveryUrl = 'https://github.com/' + name;
      } else if (provider === 'discord' && /^\d{1,20}$/.test(link.accountId)) {
        discoveryUrl = 'https://discord.com/users/' + link.accountId;
      } else if (provider === 'instagram' && /^[a-z0-9_][a-z0-9_.]{0,29}$/i.test(name)) {
        discoveryUrl = 'https://www.instagram.com/' + name + '/';
      } else if (provider === 'linkedin' && typeof profileUrl === 'string') {
        const match = /^https:\/\/(?:www\.)?linkedin\.com\/in\/([a-z0-9_%\-]+)\/?(?:\?[^#]*)?$/i.exec(profileUrl.trim());
        if (match && match[1].length <= 200 && !/%(?:2e|2f|5c)/i.test(match[1])) {
          discoveryUrl = 'https://www.linkedin.com/in/' + match[1] + '/';
        }
      }
      if (!discoveryUrl) {
        return res.status(400).json({
          error: provider === 'linkedin'
            ? 'Enter your public LinkedIn profile URL (linkedin.com/in/...).'
            : 'Reconnect this account to share its profile link.',
        });
      }
    }

    const [result] = await db.execute(
      'UPDATE social_connections SET discovery_url = ? WHERE user_id = ? AND provider = ? AND provider_account_id = ?',
      [discoveryUrl, req.session.userId, provider, link.accountId],
    );
    if (!result.affectedRows) {
      return res.status(404).json({ error: 'The connection changed. Refresh and try again.' });
    }
    res.json({ discoveryUrl });
  });

  router.delete('/:provider', requireCsrf, async (req, res) => {
    const { provider } = req.params;
    if (!Object.hasOwn(providers, provider)) {
      return res.status(404).json({ error: 'Unknown provider.' });
    }
    await db.execute('DELETE FROM social_connections WHERE user_id = ? AND provider = ?', [
      req.session.userId, provider,
    ]);
    res.sendStatus(204);
  });

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error('Social connection request failed.');
    res.status(500).json({ error: 'Unable to manage social connections.' });
  });

  return router;
};
