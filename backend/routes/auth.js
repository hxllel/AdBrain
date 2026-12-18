const express = require("express");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit").rateLimit;
const { Usuario } = require("../models/model");

const DIA = 1000 * 60 * 60 * 24;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = function (passport, cookieName) {
  const router = express.Router();

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." },
  });

  // Inicia la sesión. req.login regenera el id de sesión (evita fijación de sesión).
  function iniciarSesion(req, res, next, user, recordar, status = 200) {
    req.login(user, (err) => {
      if (err) return next(err);
      req.session.cookie.maxAge = recordar ? 30 * DIA : DIA;
      user.update({ last_login: new Date() }).catch(() => {});
      res.status(status).json({ user: user.toPublic() });
    });
  }

  router.post("/login", limiter, (req, res, next) => {
    passport.authenticate("local-login", (err, user, info) => {
      if (err) return next(err);
      if (!user) return res.status(401).json({ error: info?.message || "Correo o contraseña incorrectos" });
      iniciarSesion(req, res, next, user, !!req.body.recordar);
    })(req, res, next);
  });

  router.post("/register", limiter, async (req, res, next) => {
    const correo = String(req.body.correo || "").trim().toLowerCase();
    const contrasena = String(req.body.contrasena || "");

    if (!EMAIL_RE.test(correo)) return res.status(400).json({ error: "Escribe un correo válido" });
    if (contrasena.length < 8) {
      return res.status(400).json({ error: "La contraseña debe tener al menos 8 caracteres" });
    }
    if (await Usuario.findOne({ where: { correo } })) {
      return res.status(409).json({ error: "Ese correo ya tiene una cuenta" });
    }

    const user = await Usuario.create({ correo, password: await bcrypt.hash(contrasena, 12) });
    iniciarSesion(req, res, next, user, false, 201);
  });

  router.post("/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      req.session.destroy(() => {
        res.clearCookie(cookieName);
        res.json({ ok: true });
      });
    });
  });

  router.get("/me", (req, res) => {
    if (req.isAuthenticated() && req.user?.is_active) return res.json({ user: req.user.toPublic() });
    res.status(401).json({ error: "Sin sesión" });
  });

  return router;
};
