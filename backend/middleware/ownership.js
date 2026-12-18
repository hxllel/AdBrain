const { Empresa, Producto, Imagen, Publicidad, CuentaSocial, PublicacionSocial } = require("../models/model");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Todas las búsquedas filtran por el usuario de la sesión. Si el recurso es de
// otro usuario se responde 404 (no se revela que existe).

async function getEmpresa(req, id, { withLogo = false } = {}) {
  const empresa = await Empresa.findOne({
    where: { id, usuario_id: req.user.id },
    attributes: withLogo ? undefined : { exclude: ["logo"] },
  });
  if (!empresa) throw new HttpError(404, "Negocio no encontrado");
  return empresa;
}

// required: true en cada nivel: sin él, Sequelize hace LEFT JOIN y devolvería
// el recurso aunque la empresa no sea del usuario.
const empresaDelUsuario = (req) => ({
  model: Empresa,
  as: "empresa",
  where: { usuario_id: req.user.id },
  attributes: { exclude: ["logo"] },
  required: true,
});

async function getProducto(req, id) {
  const producto = await Producto.findOne({ where: { id }, include: [empresaDelUsuario(req)] });
  if (!producto) throw new HttpError(404, "Producto no encontrado");
  return producto;
}

async function getImagen(req, id) {
  const imagen = await Imagen.findOne({
    where: { id },
    include: [{ model: Producto, as: "producto", attributes: ["id"], required: true, include: [empresaDelUsuario(req)] }],
  });
  if (!imagen) throw new HttpError(404, "Imagen no encontrada");
  return imagen;
}

async function getAnuncio(req, id) {
  const anuncio = await Publicidad.findOne({
    where: { id },
    include: [
      {
        model: Producto,
        as: "producto",
        attributes: ["id", "nombre", "empresa_id"],
        required: true,
        include: [empresaDelUsuario(req)],
      },
    ],
  });
  if (!anuncio) throw new HttpError(404, "Anuncio no encontrado");
  return anuncio;
}

async function getCuenta(req, id) {
  const cuenta = await CuentaSocial.findOne({ where: { id }, include: [empresaDelUsuario(req)] });
  if (!cuenta) throw new HttpError(404, "Cuenta no encontrada");
  return cuenta;
}

async function getPublicacion(req, id) {
  const pub = await PublicacionSocial.findOne({
    where: { id },
    include: [{ model: CuentaSocial, as: "cuenta", required: true, include: [empresaDelUsuario(req)] }],
  });
  if (!pub) throw new HttpError(404, "Publicación no encontrada");
  return pub;
}

module.exports = { HttpError, getEmpresa, getProducto, getImagen, getAnuncio, getCuenta, getPublicacion };
