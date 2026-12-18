/**
 * Exige una sesión válida. Responde 401 en JSON para que el frontend
 * pueda redirigir al inicio de sesión.
 */
function requireAuth(req, res, next) {
  if (req.isAuthenticated && req.isAuthenticated() && req.user?.is_active) {
    return next();
  }
  return res.status(401).json({ error: "Debes iniciar sesión" });
}

module.exports = { requireAuth };
