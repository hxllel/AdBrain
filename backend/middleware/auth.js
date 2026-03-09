/**
 * @param {Object} req
 * @param {Object} res
 * @param {Function} next
 */
function requireAuth(req, res, next) {
  if (req.isAuthenticated && req.isAuthenticated()) {
    return next();
  }
  return res.status(401).json({
    error: "No autenticado",
    message: "Debes iniciar sesión para acceder a este recurso",
  });
}

/**
 * @param {string} paramName - El nombre del parámetro en la URL que contiene el ID del usuario
 * @returns {Function} Middleware de Express
 */
function requireSelf(paramName = "id") {
  return (req, res, next) => {
    if (!req.isAuthenticated || !req.isAuthenticated()) {
      return res.status(401).json({
        error: "No autenticado",
        message: "Debes iniciar sesión para acceder a este recurso",
      });
    }

    const requestedId = req.params[paramName];
    const userId = req.user.id;

    // Permitir acceso si es el mismo usuario o si es administrador
    if (requestedId === userId) {
      return next();
    }

    return res.status(403).json({
      error: "Acceso denegado",
      message: "No tienes permisos para acceder a los datos de otro usuario",
    });
  };
}

/**
 * Middleware combinado: requiere autenticación y rol específico
 * Útil para rutas que necesitan ambas verificaciones
 * @param {Array<string>} roles - Array de roles permitidos
 * @returns {Array<Function>} Array de middlewares
 */
function requireAuthAndRole(roles) {
  return [requireAuth, requireRole(roles)];
}

module.exports = {
  requireAuth,
  requireRole,
  requireSelf,
  requireAuthAndRole,
};
