const {timingSafeEqual} = require('node:crypto');

module.exports = function requireCsrf(req, res, next) {
    const supplied = req.get('x-csrf-token');
    const expected = req.session?.csrfToken;

    if (
        typeof supplied !== 'string' ||
        typeof expected !== 'string' ||
        !/^[a-f0-9]{64}$/.test(supplied) ||
        !/^[a-f0-9]{64}$/.test(expected) ||
        !timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(expected, 'hex'))
    ) {
        return res.status(403).json({ error: 'Invalid request token. Refresh and try again.' });
    }

    next();
};