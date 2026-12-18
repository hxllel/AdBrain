const express = require("express");
const { Imagen, TIPOS_OFERTA } = require("../models/model");
const { getProducto, getImagen, getEmpresa } = require("../middleware/ownership");
const { upload, fotoProducto, texto, datosOferta, enviarImagen } = require("./helpers");
const pythonService = require("../services/pythonService");

const router = express.Router();

router.get("/productos/:id", async (req, res) => {
  const producto = await getProducto(req, req.params.id);
  const imagenes = await Imagen.findAll({ where: { producto_id: producto.id }, attributes: ["id", "nombre"] });
  res.json({ producto: { ...producto.get({ plain: true }), imagenes } });
});

router.put("/productos/:id", upload.array("imagenes", 10), async (req, res) => {
  const producto = await getProducto(req, req.params.id);
  await producto.update(datosOferta(req.body, TIPOS_OFERTA));

  for (const file of req.files || []) {
    await Imagen.create({ producto_id: producto.id, nombre: file.originalname, foto: await fotoProducto(file.buffer) });
  }
  res.json({ producto });
});

router.delete("/productos/:id", async (req, res) => {
  const producto = await getProducto(req, req.params.id);
  await producto.destroy();
  res.json({ ok: true });
});

router.get("/imagenes/:id", async (req, res) => {
  const imagen = await getImagen(req, req.params.id);
  enviarImagen(res, imagen.foto, "image/jpeg");
});

router.delete("/imagenes/:id", async (req, res) => {
  const imagen = await getImagen(req, req.params.id);
  await imagen.destroy();
  res.json({ ok: true });
});

// "Mejorar con IA" en el formulario de producto
router.post("/ia/mejorar-descripcion", async (req, res) => {
  const empresa = await getEmpresa(req, req.body.empresa_id);
  const resultado = await pythonService.mejorarDescripcion({
    nombre: texto(req.body.nombre, 200, { requerido: true, campo: "El nombre" }),
    descripcion: texto(req.body.descripcion, 2000) || "",
    giro: empresa.giro,
    negocio: empresa.nombre,
    tipo: TIPOS_OFERTA.includes(req.body.tipo) ? req.body.tipo : "producto",
  });
  res.json(resultado);
});

module.exports = router;
