const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const express = require("express");
const session = require("express-session");
const PgStore = require("connect-pg-simple")(session);
const { Pool } = require("pg");
const passport = require("passport");
const cors = require("cors");
const multer = require("multer");
const { ValidationError } = require("sequelize");

const { requireAuth } = require("./middleware/auth");
const { HttpError } = require("./middleware/ownership");
const { MetaError } = require("./services/meta");
const { TikTokError } = require("./services/tiktok");
const { TokenIlegible } = require("./services/cifrado");

const isProd = process.env.NODE_ENV === "production";
// Cookie "secure" solo viaja por HTTPS. En producción va activada salvo que se
// indique COOKIE_SECURE=false (p. ej. probar el docker-compose en http://localhost).
const cookieSecure = process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : isProd;
const PORT = process.env.PORT || 3000;
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  console.error("SESSION_SECRET falta o es demasiado corto (mínimo 32 caracteres). Revisa backend/.env");
  process.exit(1);
}

const app = express();
app.disable("x-powered-by");
// Detrás de nginx / un balanceador: confiar en X-Forwarded-* (IP real para el límite
// de intentos y protocolo HTTPS para la cookie secure)
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
else if (isProd) app.set("trust proxy", 1);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// El frontend usa el proxy de Vite (/api → backend), así que en desarrollo las
// peticiones son del mismo origen. CORS queda limitado al origen del frontend.
app.use(cors({ origin: FRONTEND_ORIGIN, credentials: true }));

// Sesiones guardadas en Postgres: sobreviven reinicios del backend y no se
// mezclan entre usuarios (cada cookie apunta a una fila de la tabla "session").
const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

const SESSION_COOKIE = "adbrain.sid";
app.use(
  session({
    name: SESSION_COOKIE,
    store: new PgStore({ pool, tableName: "session", createTableIfMissing: true }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: cookieSecure,
      maxAge: 1000 * 60 * 60 * 24, // 1 día; "Recordarme" lo amplía a 30
    },
  }),
);

require("./config/passport")(passport);
app.use(passport.initialize());
app.use(passport.session());

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api/auth", require("./routes/auth")(passport, SESSION_COOKIE));
// Antes que las demás: incluye rutas sin sesión (imagen firmada para Instagram y
// regreso de Facebook) y aplica requireAuth ruta por ruta.
app.use("/api", require("./routes/redes"));
app.use("/api", requireAuth, require("./routes/empresas"));
app.use("/api", requireAuth, require("./routes/productos"));
app.use("/api", requireAuth, require("./routes/anuncios"));
app.use("/api", requireAuth, require("./routes/generacion"));

app.use("/api", (req, res) => res.status(404).json({ error: "Ruta no encontrada" }));

// Manejo de errores centralizado (Express 5 propaga errores de funciones async)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof MetaError) return res.status(502).json({ error: `Meta: ${err.message}` });
  if (err instanceof TikTokError) return res.status(502).json({ error: err.message });
  if (err instanceof TokenIlegible) return res.status(409).json({ error: err.message });
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.message });
  if (err instanceof ValidationError) {
    return res.status(400).json({ error: err.errors.map((e) => e.message).join(". ") });
  }
  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
});

app.listen(PORT, () => {
  console.log(`AdBrain API en http://localhost:${PORT} (${isProd ? "producción" : "desarrollo"})`);
  // Publicaciones programadas y métricas (COLA_DESACTIVADA=true si corres varias réplicas
  // y quieres que solo una procese la cola; la toma de trabajos ya es segura entre procesos)
  if (process.env.COLA_DESACTIVADA !== "true") require("./services/publicador").iniciarCola();
});
