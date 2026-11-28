module.exports = function requireAuth(req, res, next) {
    if (!req.session?.userId && !req.session?.isAdmin) {
        return res.status(401).json({ error: 'Please sign in',
         });
        }
        next();
};
