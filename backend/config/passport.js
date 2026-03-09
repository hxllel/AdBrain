const LocalStrategy = require("passport-local").Strategy;
const { Usuario } = require("../models/model");

module.exports = function (passport) {
  passport.use(
    "local-login",
    new LocalStrategy(
      {
        usernameField: "email",
        passwordField: "password",
      },
      async (email, password, done) => {
        try {
          const user = await Usuario.findOne({ where: { correo: email } });

          if (!user) {
            return done(null, false, { message: "Usuario no encontrado" });
          }
          const isMatch = await user.validarContrasena(password);
          if (!isMatch) {
            return done(null, false, { message: "Contraseña incorrecta" });
          }
          return done(null, user);
        } catch (err) {
          return done(err);
        }
      },
    ),
  );

  passport.serializeUser((user, done) => {
    done(null, user.id);
  });

  passport.deserializeUser(async (id, done) => {
    try {
      const user = await Usuario.findByPk(id);
      done(null, user);
    } catch (err) {
      done(err);
    }
  });
};
