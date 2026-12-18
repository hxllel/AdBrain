const LocalStrategy = require("passport-local").Strategy;
const { Usuario } = require("../models/model");

module.exports = function (passport) {
  passport.use(
    "local-login",
    new LocalStrategy(
      { usernameField: "correo", passwordField: "contrasena" },
      async (correo, contrasena, done) => {
        try {
          const user = await Usuario.findOne({
            where: { correo: String(correo).trim().toLowerCase() },
          });
          // Mismo mensaje para correo o contraseña incorrectos (no revela qué cuentas existen)
          if (!user || !user.is_active || !(await user.validarContrasena(contrasena))) {
            return done(null, false, { message: "Correo o contraseña incorrectos" });
          }
          return done(null, user);
        } catch (err) {
          return done(err);
        }
      },
    ),
  );

  // En la sesión solo se guarda el id; el usuario se vuelve a leer en cada petición
  passport.serializeUser((user, done) => done(null, user.id));

  passport.deserializeUser(async (id, done) => {
    try {
      const user = await Usuario.findByPk(id);
      done(null, user || false);
    } catch (err) {
      done(err);
    }
  });
};
