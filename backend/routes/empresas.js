const express = require("express");
const { fn, col, Op } = require("sequelize");
const { Empresa, Producto, Imagen, Publicidad, CuentaSocial, PublicacionSocial, TIPOS_OFERTA } = require("../models/model");
const { getEmpresa, HttpError } = require("../middleware/ownership");
const { upload, fotoProducto, logoPng, texto, listaTextos, datosOferta, enviarImagen } = require("./helpers");

const router = express.Router();
const TIPOGRAFIAS = ["moderna", "clasica", "limpia"];
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function datosEmpresa(body, { nuevo = false } = {}) {
  const datos = {
    nombre: texto(body.nombre, 200, { requerido: nuevo, campo: "El nombre" }),
    giro: texto(body.giro, 150, { requerido: nuevo, campo: "El giro" }),
    descripcion: texto(body.descripcion, 500, { campo: "La descripción" }),
    telefono: texto(body.telefono, 30, { campo: "El teléfono" }),
    direccion: texto(body.direccion, 300, { campo: "La dirección" }),
    instagram: texto(body.instagram, 100, { campo: "Instagram" }),
    palabras_si: listaTextos(body.palabras_si, 20, 40),
    palabras_no: listaTextos(body.palabras_no, 20, 40),
  };
  if (body.colores !== undefined) {
    const colores = listaTextos(body.colores, 6, 7);
    if (!colores.every((c) => HEX_RE.test(c))) throw new HttpError(400, "Los colores deben ser #RRGGBB");
    datos.colores = colores.map((c) => c.toUpperCase());
  }
  if (body.tipografia !== undefined) {
    if (!TIPOGRAFIAS.includes(body.tipografia)) throw new HttpError(400, "Tipografía no válida");
    datos.tipografia = body.tipografia;
  }
  if (body.voz !== undefined) {
    const v = body.voz || {};
    const n = (x) => Math.max(0, Math.min(100, Math.round(Number(x) || 0)));
    datos.voz = { cercania: n(v.cercania), humor: n(v.humor), premium: n(v.premium) };
  }
  Object.keys(datos).forEach((k) => datos[k] === undefined && delete datos[k]);
  return datos;
}

router.get("/empresas", async (req, res) => {
  const empresas = await Empresa.findAll({
    where: { usuario_id: req.user.id },
    order: [["created_at", "ASC"]],
  });
  res.json({ empresas: empresas.map((e) => e.toPublic()) });
});

router.post("/empresas", async (req, res) => {
  const empresa = await Empresa.create({ ...datosEmpresa(req.body, { nuevo: true }), usuario_id: req.user.id });
  res.status(201).json({ empresa: empresa.toPublic() });
});

router.get("/empresas/:id", async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id, { withLogo: true });
  res.json({ empresa: empresa.toPublic() });
});

router.put("/empresas/:id", async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  await empresa.update(datosEmpresa(req.body));
  res.json({ empresa: (await getEmpresa(req, empresa.id, { withLogo: true })).toPublic() });
});

router.delete("/empresas/:id", async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  await empresa.destroy(); // productos, imágenes y anuncios se borran en cascada
  res.json({ ok: true });
});

router.put("/empresas/:id/logo", upload.single("logo"), async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  if (!req.file) throw new HttpError(400, "Sube una imagen para el logo");
  await empresa.update({ logo: await logoPng(req.file.buffer) });
  res.json({ ok: true });
});

router.delete("/empresas/:id/logo", async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  await empresa.update({ logo: null });
  res.json({ ok: true });
});

router.get("/empresas/:id/logo", async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id, { withLogo: true });
  if (!empresa.logo) throw new HttpError(404, "Sin logo");
  enviarImagen(res, empresa.logo, "image/png");
});

// Datos del panel de inicio
router.get("/empresas/:id/resumen", async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  const deEmpresa = { model: Producto, as: "producto", attributes: [], where: { empresa_id: empresa.id } };

  const cuentas = await CuentaSocial.findAll({ where: { empresa_id: empresa.id }, attributes: ["id", "seguidores"] });
  const [productos, porEstado, promedio, recientes, publicadas] = await Promise.all([
    Producto.count({ where: { empresa_id: empresa.id } }),
    Publicidad.findAll({
      attributes: ["estado", [fn("COUNT", col("Publicidad.id")), "n"]],
      include: [deEmpresa],
      group: ["estado"],
      raw: true,
    }),
    Publicidad.findOne({ attributes: [[fn("AVG", col("puntaje")), "p"]], include: [deEmpresa], raw: true }),
    Publicidad.findAll({
      attributes: { exclude: ["medio", "frases", "revision"] },
      include: [{ model: Producto, as: "producto", attributes: ["nombre"], where: { empresa_id: empresa.id } }],
      order: [["created_at", "DESC"]],
      limit: 4,
    }),
    PublicacionSocial.findAll({
      attributes: ["metricas"],
      where: {
        cuenta_id: cuentas.map((c) => c.id),
        estado: "publicada",
        publicada_en: { [Op.gte]: new Date(Date.now() - 30 * 24 * 3600 * 1000) },
      },
    }),
  ]);

  const conteo = Object.fromEntries(porEstado.map((r) => [r.estado, Number(r.n)]));
  res.json({
    productos,
    anuncios: Object.values(conteo).reduce((a, b) => a + b, 0),
    publicados: conteo.publicado || 0,
    programados: conteo.programado || 0,
    redes_conectadas: cuentas.length,
    seguidores: cuentas.reduce((s, c) => s + (c.seguidores || 0), 0),
    alcance_30d: publicadas.reduce((s, p) => s + (Number(p.metricas?.alcance) || 0), 0),
    puntaje_promedio: promedio?.p ? Number(Number(promedio.p).toFixed(1)) : null,
    recientes: recientes.map((a) => ({ ...a.toPublic(), tiene_imagen: true, producto_nombre: a.producto.nombre })),
  });
});

router.get("/empresas/:id/productos", async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  const productos = await Producto.findAll({
    where: { empresa_id: empresa.id },
    include: [
      { model: Imagen, as: "imagenes", attributes: ["id", "nombre"] },
      { model: Publicidad, as: "publicidades", attributes: ["id"] },
    ],
    order: [["created_at", "DESC"]],
  });
  res.json({
    productos: productos.map((p) => {
      const { publicidades, ...rest } = p.get({ plain: true });
      return { ...rest, total_anuncios: publicidades.length };
    }),
  });
});

router.post("/empresas/:id/productos", upload.array("imagenes", 10), async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  const producto = await Producto.create({
    ...datosOferta(req.body, TIPOS_OFERTA, { nuevo: true }),
    empresa_id: empresa.id,
  });
  for (const file of req.files || []) {
    await Imagen.create({ producto_id: producto.id, nombre: file.originalname, foto: await fotoProducto(file.buffer) });
  }
  res.status(201).json({ producto });
});

router.get("/empresas/:id/anuncios", async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  const anuncios = await Publicidad.findAll({
    attributes: { exclude: ["medio", "frases", "revision"] },
    include: [{ model: Producto, as: "producto", attributes: ["nombre"], where: { empresa_id: empresa.id } }],
    order: [["created_at", "DESC"]],
  });
  res.json({
    anuncios: anuncios.map((a) => ({ ...a.toPublic(), tiene_imagen: true, producto_nombre: a.producto.nombre })),
  });
});

module.exports = router;
