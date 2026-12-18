const express = require("express");
const { Imagen, Publicidad, Empresa } = require("../models/model");
const { getProducto, HttpError } = require("../middleware/ownership");
const { texto } = require("./helpers");
const pythonService = require("../services/pythonService");

const router = express.Router();
const FORMATOS = ["post", "historia", "facebook", "whatsapp"];
const enCurso = new Set(); // una generación a la vez por usuario (controla costo)

/**
 * POST /api/productos/:id/generar
 * Responde con Server-Sent Events: el progreso de cada agente y, al final,
 * los anuncios guardados ({type: "done", anuncios}).
 */
router.post("/productos/:id/generar", async (req, res) => {
  const producto = await getProducto(req, req.params.id);
  const empresa = await Empresa.findByPk(producto.empresa_id); // ya validada como del usuario

  const formatos = [...new Set(Array.isArray(req.body.formatos) ? req.body.formatos : [])].filter((f) =>
    FORMATOS.includes(f),
  );
  if (!formatos.length) throw new HttpError(400, "Elige al menos un formato");

  const imagenes = await Imagen.findAll({ where: { producto_id: producto.id }, attributes: ["id", "foto"] });
  // Un producto físico necesita su foto real; un curso, una comunidad o una suscripción
  // pueden anunciarse sin foto (los agentes crean la imagen desde cero).
  if (!imagenes.length && producto.tipo === "producto") throw new HttpError(400, "Agrega al menos una foto del producto");
  const foto = imagenes.find((i) => i.id === req.body.foto_id) || imagenes[0] || null;

  if (enCurso.has(req.user.id)) throw new HttpError(429, "Ya tienes una generación en curso");
  enCurso.add(req.user.id);

  const opciones = req.body.opciones || {};
  const objetivo = texto(req.body.objetivo, 40) || "Vender";
  const tono = texto(req.body.tono, 40) || "Cercano";

  const payload = {
    producto: {
      tipo: producto.tipo,
      nombre: producto.nombre,
      precio: producto.precio,
      descripcion: producto.descripcion,
      atributos: producto.atributos,
      detalles: producto.detalles,
      enlace: producto.enlace,
    },
    empresa: {
      nombre: empresa.nombre,
      giro: empresa.giro,
      descripcion: empresa.descripcion,
      direccion: opciones.direccion ? empresa.direccion : null,
      telefono: opciones.telefono ? empresa.telefono : null,
      instagram: empresa.instagram,
      colores: empresa.colores,
      tipografia: empresa.tipografia,
      voz: empresa.voz,
      palabras_si: empresa.palabras_si,
      palabras_no: empresa.palabras_no,
    },
    imagen_b64: foto ? foto.foto.toString("base64") : null,
    logo_b64: opciones.logo && empresa.logo ? empresa.logo.toString("base64") : null,
    formatos,
    objetivo,
    tono,
    mostrar_precio: !!opciones.precio,
    promocion: texto(req.body.promocion, 120) || null,
    idea_diseno: texto(req.body.idea, 400) || null,
  };

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  const enviar = (evento) => res.write(`data: ${JSON.stringify(evento)}\n\n`);
  const latido = setInterval(() => res.write(": ping\n\n"), 15000);

  const controller = new AbortController();
  res.on("close", () => controller.abort()); // el usuario cerró la página: detener agentes

  try {
    await pythonService.generar(
      payload,
      async (evento) => {
        if (evento.type !== "result") return enviar(evento);

        // Guardar un anuncio por formato y mandar al navegador solo los ids
        const guardados = [];
        for (const a of evento.anuncios) {
          const anuncio = await Publicidad.create({
            producto_id: producto.id,
            foto_id: foto?.id ?? null,
            medio: Buffer.from(a.imagen_b64, "base64"),
            mime: a.mime || "image/png",
            texto: a.frase,
            caption: evento.caption,
            formato: a.formato,
            objetivo,
            tono,
            puntaje: evento.puntaje,
            revision: a.revision,
            frases: evento.frases,
          });
          guardados.push(anuncio.toPublic());
        }
        enviar({ type: "done", anuncios: guardados });
      },
      controller.signal,
    );
  } catch (err) {
    console.error("Error en generación:", err.message);
    enviar({ type: "error", message: err instanceof pythonService.PythonServiceError ? err.message : "La generación falló" });
  } finally {
    clearInterval(latido);
    enCurso.delete(req.user.id);
    res.end();
  }
});

module.exports = router;
