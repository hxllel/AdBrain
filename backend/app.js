const express = require("express");
const path = require("path"); // ← IMPORTANTE: importar path
const session = require("express-session");
const passport = require("passport");
const cors = require("cors");

// Cargar variables de entorno ANTES que cualquier cosa
require("dotenv").config({ path: path.resolve(__dirname, ".env") }); // ← El .env está en backend/

const app = express();

const rutamain = require("./api/main_api")(passport);
const ruta_api = require("./api/api_user")(passport);

// 1. Middlewares básicos PRIMERO
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 2. CORS después
app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  }),
);

// 3. Configuración de sesión (¡SIN Cookie!)
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-secret-key", // ← valor por defecto
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: false, // false para desarrollo (sin HTTPS)
      httpOnly: true,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60, // 1 hora
    },
  }),
);

// 4. Passport después de la sesión
require("./config/passport")(passport);
app.use(passport.initialize());
app.use(passport.session());

// 5. Puerto
const PORT = process.env.PORT || 3000;
app.set("port", PORT);

// Logger para debug
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

// 6. Rutas
app.use("/", rutamain);

app.use("/", ruta_api);

// 7. Iniciar servidor
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Modo: ${process.env.NODE_ENV || "development"}`);
});
