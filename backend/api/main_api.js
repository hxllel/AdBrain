const express = require("express");
const { Usuario, Empresa, Producto, Publicidad } = require("../models/model");
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcryptjs");

module.exports = function (passport) {
  const router = express.Router();

  router.post(
    "/IniciarSesion",
    passport.authenticate("local-login"),
    (req, res) => {
      const user = req.user;

      if (req.body.remember) {
        req.session.cookie.maxAge = 1000 * 60 * 60 * 3;
      } else {
        req.session.cookie.expires = false;
      }

      return res.json({
        success: true,
        user: { id: user.id, correo: user.correo },
      });
    },
  );

  router.post("/CerrarSesion", (req, res) => {
    req.logout((err) => {
      if (err) {
        return res.status(500).json({ error: "Error al cerrar sesión" });
      }
      res.json({ message: "Sesión cerrada exitosamente" });
    });
    req.session.destroy((err) => {
      if (err) {
        console.error("Error al destruir la sesión:", err);
      }
    });
  });

  router.post("/Registrarse", async (req, res) => {
    const { correo, contrasena } = req.body;

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(contrasena, salt);
    console.log("Intentando registrar usuario con email:", correo);
    console.log("contrasena: ", contrasena);

    try {
      const existingUser = await Usuario.findOne({ where: { correo } });
      if (existingUser) {
        return res.status(400).json({ error: "El correo ya está registrado" });
      }
      const newUser = await Usuario.create({
        id: uuidv4(),
        correo: correo,
        password: hashedPassword,
      });
      res
        .status(201)
        .json({ msg: "Usuario registrado exitosamente", success: true });
    } catch (err) {
      console.error("Error al registrar usuario:", err);
      res.status(500).json({ msg: "Error al registrar usuario" });
    }
  });

  return router;
};
