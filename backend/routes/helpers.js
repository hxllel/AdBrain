const multer = require("multer");
const sharp = require("sharp");
const { HttpError } = require("../middleware/ownership");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/.test(file.mimetype)) cb(null, true);
    else cb(new HttpError(400, "Solo se permiten imágenes (JPG, PNG, WEBP)"));
  },
});

const fotoProducto = (buffer) =>
  sharp(buffer).rotate().resize(1200, 1200, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();

const logoPng = (buffer) =>
  sharp(buffer).resize(512, 512, { fit: "inside", withoutEnlargement: true }).png().toBuffer();

function texto(valor, max, { requerido = false, campo = "Campo" } = {}) {
  if (valor === undefined || valor === null) {
    if (requerido) throw new HttpError(400, `${campo} es requerido`);
    return undefined;
  }
  const s = String(valor).trim();
  if (requerido && !s) throw new HttpError(400, `${campo} es requerido`);
  if (s.length > max) throw new HttpError(400, `${campo} admite máximo ${max} caracteres`);
  return s;
}

function listaTextos(valor, maxItems, maxLen) {
  if (valor === undefined) return undefined;
  let arr = valor;
  if (typeof valor === "string") {
    try {
      arr = JSON.parse(valor);
    } catch {
      arr = valor.split(",");
    }
  }
  if (!Array.isArray(arr)) throw new HttpError(400, "Formato de lista inválido");
  return arr
    .map((v) => String(v).trim())
    .filter(Boolean)
    .slice(0, maxItems)
    .map((v) => v.slice(0, maxLen));
}

function objetoTextos(valor, maxItems, maxClave, maxValor) {
  if (valor === undefined) return undefined;
  let obj = valor;
  if (typeof valor === "string") {
    try {
      obj = JSON.parse(valor || "{}");
    } catch {
      throw new HttpError(400, "Formato de detalles inválido");
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new HttpError(400, "Formato de detalles inválido");
  return Object.fromEntries(
    Object.entries(obj)
      .map(([k, v]) => [String(k).trim().slice(0, maxClave), String(v ?? "").trim().slice(0, maxValor)])
      .filter(([k, v]) => k && v)
      .slice(0, maxItems),
  );
}

/** Campos de una oferta (producto, curso, suscripción…) desde un formulario. */
function datosOferta(body, tiposValidos, { nuevo = false } = {}) {
  const datos = {
    nombre: texto(body.nombre, 200, { requerido: nuevo, campo: "El nombre" }),
    descripcion: texto(body.descripcion, 2000, { campo: "La descripción" }),
    atributos: listaTextos(body.atributos, 12, 60),
    detalles: objetoTextos(body.detalles, 12, 40, 200),
  };
  if (body.tipo !== undefined) {
    if (!tiposValidos.includes(body.tipo)) throw new HttpError(400, "Tipo de oferta no válido");
    datos.tipo = body.tipo;
  }
  if (body.precio !== undefined) {
    if (body.precio === "" || body.precio === null || body.precio === "null") datos.precio = null;
    else {
      const precio = Number(body.precio);
      if (!Number.isFinite(precio) || precio < 0) throw new HttpError(400, "Escribe un precio válido");
      datos.precio = precio;
    }
  }
  if (body.enlace !== undefined) {
    const enlace = texto(body.enlace, 500, { campo: "El enlace" });
    if (enlace && !/^https?:\/\/[^\s]+$/i.test(enlace)) throw new HttpError(400, "El enlace debe empezar con https://");
    datos.enlace = enlace || null;
  }
  if (nuevo) {
    datos.descripcion ??= "";
    datos.atributos ??= [];
    datos.detalles ??= {};
  }
  Object.keys(datos).forEach((k) => datos[k] === undefined && delete datos[k]);
  return datos;
}

function enviarImagen(res, buffer, mime, nombreDescarga) {
  res.set("Content-Type", mime);
  res.set("Cache-Control", "private, max-age=300");
  if (nombreDescarga) res.set("Content-Disposition", `attachment; filename="${nombreDescarga}"`);
  res.send(buffer);
}

module.exports = { upload, fotoProducto, logoPng, texto, listaTextos, objetoTextos, datosOferta, enviarImagen };
