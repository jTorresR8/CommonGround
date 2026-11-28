module.exports = function requireAdmin(req, res, next) {
  if (!req.session?.isAdmin) {
    return res.status(403).json({ error: 'Administrator access required.' });
  }

  next();
};
