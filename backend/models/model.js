const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { Sequelize, DataTypes } = require("sequelize");
const bcrypt = require("bcryptjs");

const sequelize = new Sequelize({
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  dialect: process.env.DB_DIALECT || "postgres",
  logging: false,
});

const { randomUUID } = require("crypto");
const uuidPk = () => ({ type: DataTypes.STRING(36), primaryKey: true, defaultValue: () => randomUUID() });

const Usuario = sequelize.define(
  "Usuario",
  {
    id: uuidPk(),
    password: { type: DataTypes.STRING(128), allowNull: false },
    correo: {
      type: DataTypes.STRING(254),
      allowNull: false,
      unique: true,
      validate: { isEmail: { msg: "Debe ser un correo válido" } },
    },
    last_login: { type: DataTypes.DATE, allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
    date_joined: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  { tableName: "usuario", timestamps: false },
);

Usuario.prototype.validarContrasena = function (contrasena) {
  return bcrypt.compare(contrasena, this.password);
};

Usuario.prototype.toPublic = function () {
  return { id: this.id, correo: this.correo };
};

// Empresa = negocio + kit de marca que usan los agentes
const Empresa = sequelize.define(
  "Empresa",
  {
    id: uuidPk(),
    nombre: {
      type: DataTypes.STRING(200),
      allowNull: false,
      validate: { notEmpty: { msg: "El nombre es requerido" } },
    },
    giro: {
      type: DataTypes.STRING(150),
      allowNull: false,
      validate: { notEmpty: { msg: "El giro es requerido" } },
    },
    descripcion: { type: DataTypes.STRING(500), allowNull: false, defaultValue: "" },
    telefono: { type: DataTypes.STRING(30), allowNull: true },
    direccion: { type: DataTypes.STRING(300), allowNull: true },
    instagram: { type: DataTypes.STRING(100), allowNull: true },
    colores: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    tipografia: { type: DataTypes.STRING(30), allowNull: false, defaultValue: "moderna" },
    voz: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: { cercania: 60, humor: 40, premium: 50 },
    },
    palabras_si: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    palabras_no: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    logo: { type: DataTypes.BLOB, allowNull: true },
    usuario_id: { type: DataTypes.STRING(36), allowNull: false },
    created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  { tableName: "empresa", timestamps: false, indexes: [{ fields: ["usuario_id"] }] },
);

Empresa.prototype.toPublic = function () {
  const { logo, ...rest } = this.get({ plain: true });
  return { ...rest, tiene_logo: !!logo };
};

// Lo que se anuncia: un producto, un servicio, una suscripción, un curso, un
// evento, una comunidad (p. ej. una red de compra-venta)…
const TIPOS_OFERTA = ["producto", "servicio", "suscripcion", "curso", "evento", "comunidad", "promocion", "otro"];

const Producto = sequelize.define(
  "Producto",
  {
    id: uuidPk(),
    tipo: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "producto",
      validate: { isIn: { args: [TIPOS_OFERTA], msg: "Tipo de oferta no válido" } },
    },
    nombre: {
      type: DataTypes.STRING(200),
      allowNull: false,
      validate: { notEmpty: { msg: "El nombre es requerido" } },
    },
    precio: {
      type: DataTypes.FLOAT,
      allowNull: true, // null = sin precio (p. ej. una comunidad o un anuncio general)
      validate: { min: { args: [0], msg: "El precio no puede ser negativo" } },
    },
    descripcion: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
    atributos: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    detalles: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} }, // {"Modalidad": "En línea", …}
    enlace: { type: DataTypes.STRING(500), allowNull: true }, // dónde comprar / inscribirse / unirse
    empresa_id: { type: DataTypes.STRING(36), allowNull: false },
    created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  { tableName: "producto", timestamps: false, indexes: [{ fields: ["empresa_id"] }] },
);

const Imagen = sequelize.define(
  "Imagen",
  {
    id: uuidPk(),
    foto: { type: DataTypes.BLOB, allowNull: false },
    nombre: { type: DataTypes.STRING(200), allowNull: false },
    producto_id: { type: DataTypes.STRING(36), allowNull: false },
  },
  { tableName: "imagen", timestamps: false },
);

const Publicidad = sequelize.define(
  "Publicidad",
  {
    id: uuidPk(),
    medio: { type: DataTypes.BLOB, allowNull: true }, // imagen generada (png)
    mime: { type: DataTypes.STRING(40), allowNull: false, defaultValue: "image/png" },
    texto: { type: DataTypes.TEXT, allowNull: true }, // frase principal
    caption: { type: DataTypes.TEXT, allowNull: true },
    formato: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "post" },
    objetivo: { type: DataTypes.STRING(40), allowNull: true },
    tono: { type: DataTypes.STRING(40), allowNull: true },
    puntaje: { type: DataTypes.FLOAT, allowNull: true },
    revision: { type: DataTypes.JSONB, allowNull: true }, // resultado del revisor visual
    frases: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] }, // frases evaluadas
    estado: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "borrador",
      validate: { isIn: [["borrador", "programado", "publicado"]] },
    },
    producto_id: { type: DataTypes.STRING(36), allowNull: false },
    foto_id: { type: DataTypes.STRING(36), allowNull: true },
    created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  { tableName: "publicidad", timestamps: false, indexes: [{ fields: ["producto_id"] }] },
);

Publicidad.prototype.toPublic = function () {
  const { medio, producto: _producto, ...rest } = this.get({ plain: true });
  return { ...rest, tiene_imagen: !!medio };
};

const REDES = ["instagram", "facebook", "tiktok"];

// Cuenta de promoción de un negocio (empresa): perfil de Instagram, página de
// Facebook o cuenta de TikTok. Cada empresa puede tener varias por red, y una
// misma cuenta solo puede estar en una empresa del usuario.
const CuentaSocial = sequelize.define(
  "CuentaSocial",
  {
    id: uuidPk(),
    empresa_id: { type: DataTypes.STRING(36), allowNull: false },
    red: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [REDES] } },
    externo_id: { type: DataTypes.STRING(128), allowNull: false }, // id de IG, de la página o open_id de TikTok
    pagina_id: { type: DataTypes.STRING(64), allowNull: true }, // página de Facebook ligada (IG)
    nombre: { type: DataTypes.STRING(200), allowNull: false },
    usuario: { type: DataTypes.STRING(100), allowNull: true }, // @usuario de Instagram
    avatar_url: { type: DataTypes.TEXT, allowNull: true },
    seguidores: { type: DataTypes.INTEGER, allowNull: true },
    token_cifrado: { type: DataTypes.TEXT, allowNull: false }, // AES-256-GCM, nunca sale del servidor
    token_expira: { type: DataTypes.DATE, allowNull: true }, // null = no vence (páginas de Facebook)
    refresh_cifrado: { type: DataTypes.TEXT, allowNull: true }, // TikTok: para renovar el token
    refresh_expira: { type: DataTypes.DATE, allowNull: true },
    estadisticas: { type: DataTypes.JSONB, allowNull: true }, // TikTok: me gusta y videos totales
    created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  {
    tableName: "cuenta_social",
    timestamps: false,
    indexes: [{ unique: true, fields: ["empresa_id", "red", "externo_id"] }],
  },
);

CuentaSocial.prototype.toPublic = function () {
  const { token_cifrado: _t, refresh_cifrado: _r, refresh_expira: _re, token_expira: _te, empresa: _e, ...rest } =
    this.get({ plain: true });
  // Hay que volver a conectar cuando ya no se puede renovar el token
  const ahora = new Date();
  const vence = this.refresh_cifrado ? this.refresh_expira : this.token_expira;
  return { ...rest, reconectar: Boolean(vence && vence < ahora) };
};

// procesando = TikTok aún descarga/procesa la imagen; enviada = quedó en los borradores de TikTok
const ESTADOS_PUBLICACION = ["programada", "publicando", "procesando", "enviada", "publicada", "error", "cancelada"];

// Un anuncio publicado (o por publicar) en una cuenta concreta
const PublicacionSocial = sequelize.define(
  "PublicacionSocial",
  {
    id: uuidPk(),
    publicidad_id: { type: DataTypes.STRING(36), allowNull: false },
    cuenta_id: { type: DataTypes.STRING(36), allowNull: false },
    red: { type: DataTypes.STRING(20), allowNull: false },
    estado: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [ESTADOS_PUBLICACION] } },
    programada_para: { type: DataTypes.DATE, allowNull: false },
    publicada_en: { type: DataTypes.DATE, allowNull: true },
    externo_id: { type: DataTypes.STRING(100), allowNull: true },
    envio_id: { type: DataTypes.STRING(100), allowNull: true }, // publish_id de TikTok
    opciones: { type: DataTypes.JSONB, allowNull: true }, // TikTok: { modo, privacidad }
    permalink: { type: DataTypes.TEXT, allowNull: true },
    caption: { type: DataTypes.TEXT, allowNull: true },
    error: { type: DataTypes.TEXT, allowNull: true },
    intentos: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    metricas: { type: DataTypes.JSONB, allowNull: true },
    metricas_en: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  {
    tableName: "publicacion_social",
    timestamps: false,
    indexes: [{ fields: ["publicidad_id"] }, { fields: ["cuenta_id"] }, { fields: ["estado", "programada_para"] }],
  },
);

Usuario.hasMany(Empresa, { foreignKey: "usuario_id", as: "empresas", onDelete: "CASCADE" });
Empresa.belongsTo(Usuario, { foreignKey: "usuario_id", as: "usuario" });

Empresa.hasMany(Producto, { foreignKey: "empresa_id", as: "productos", onDelete: "CASCADE" });
Producto.belongsTo(Empresa, { foreignKey: "empresa_id", as: "empresa" });

Producto.hasMany(Imagen, { foreignKey: "producto_id", as: "imagenes", onDelete: "CASCADE" });
Imagen.belongsTo(Producto, { foreignKey: "producto_id", as: "producto" });

Producto.hasMany(Publicidad, { foreignKey: "producto_id", as: "publicidades", onDelete: "CASCADE" });
Publicidad.belongsTo(Producto, { foreignKey: "producto_id", as: "producto" });

Empresa.hasMany(CuentaSocial, { foreignKey: "empresa_id", as: "cuentas", onDelete: "CASCADE" });
CuentaSocial.belongsTo(Empresa, { foreignKey: "empresa_id", as: "empresa" });

Publicidad.hasMany(PublicacionSocial, { foreignKey: "publicidad_id", as: "publicaciones", onDelete: "CASCADE" });
PublicacionSocial.belongsTo(Publicidad, { foreignKey: "publicidad_id", as: "publicidad" });
CuentaSocial.hasMany(PublicacionSocial, { foreignKey: "cuenta_id", as: "publicaciones", onDelete: "CASCADE" });
PublicacionSocial.belongsTo(CuentaSocial, { foreignKey: "cuenta_id", as: "cuenta" });

module.exports = {
  sequelize,
  Usuario,
  Empresa,
  Producto,
  Imagen,
  Publicidad,
  CuentaSocial,
  PublicacionSocial,
  TIPOS_OFERTA,
  REDES,
};
