const express = require("express");
const { getAnuncio, HttpError } = require("../middleware/ownership");
const { texto, enviarImagen } = require("./helpers");
const pythonService = require("../services/pythonService");

const router = express.Router();

const publico = (a) => ({
  ...a.toPublic(),
  producto_nombre: a.producto.nombre,
  empresa_id: a.producto.empresa_id,
});

router.get("/anuncios/:id", async (req, res) => {
  res.json({ anuncio: publico(await getAnuncio(req, req.params.id)) });
});

router.get("/anuncios/:id/imagen", async (req, res) => {
  const anuncio = await getAnuncio(req, req.params.id);
  if (!anuncio.medio) throw new HttpError(404, "Este anuncio no tiene imagen");
  const ext = anuncio.mime === "image/jpeg" ? "jpg" : "png";
  enviarImagen(res, anuncio.medio, anuncio.mime, req.query.descargar ? `anuncio-${anuncio.formato}.${ext}` : null);
});

router.patch("/anuncios/:id", async (req, res) => {
  const anuncio = await getAnuncio(req, req.params.id);
  const cambios = {};
  if (req.body.estado !== undefined) {
    if (!["borrador", "programado", "publicado"].includes(req.body.estado)) throw new HttpError(400, "Estado no válido");
    cambios.estado = req.body.estado;
  }
  if (req.body.caption !== undefined) cambios.caption = texto(req.body.caption, 2200, { campo: "El texto" });
  await anuncio.update(cambios);
  res.json({ anuncio: publico(anuncio) });
});

router.delete("/anuncios/:id", async (req, res) => {
  const anuncio = await getAnuncio(req, req.params.id);
  await anuncio.destroy();
  res.json({ ok: true });
});

// "Pide un cambio": el agente editor modifica la imagen y el revisor la vuelve a evaluar
router.post("/anuncios/:id/revisar", async (req, res) => {
  const anuncio = await getAnuncio(req, req.params.id);
  const instruccion = texto(req.body.instruccion, 500, { requerido: true, campo: "La instrucción" });
  const nuevaFrase = texto(req.body.frase, 200);
  if (!anuncio.medio) throw new HttpError(400, "Este anuncio no tiene imagen");

  const empresa = anuncio.producto.empresa;
  const resultado = await pythonService.revisarImagen({
    imagen_b64: anuncio.medio.toString("base64"),
    mime: anuncio.mime,
    instruccion,
    frase: nuevaFrase || anuncio.texto,
    formato: anuncio.formato,
    marca: { nombre: empresa.nombre, colores: empresa.colores },
  });

  await anuncio.update({
    medio: Buffer.from(resultado.imagen_b64, "base64"),
    mime: resultado.mime || "image/png",
    texto: nuevaFrase || anuncio.texto,
    revision: resultado.revision || anuncio.revision,
  });
  res.json({ anuncio: publico(anuncio) });
});

module.exports = router;
