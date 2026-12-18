// Publica anuncios en las cuentas conectadas (Instagram, Facebook y TikTok),
// controla los límites de cada red, renueva tokens, actualiza métricas y corre
// la cola de publicaciones programadas.
const sharp = require("sharp");
const { Op } = require("sequelize");
const { sequelize, CuentaSocial, PublicacionSocial, Publicidad } = require("../models/model");
const meta = require("./meta");
const tiktok = require("./tiktok");
const { cifrar, descifrar, firmar, TokenIlegible } = require("./cifrado");

const FB_LIMITE_24H = Number(process.env.FB_LIMITE_24H) || 25;
const TT_LIMITE_24H = Number(process.env.TT_LIMITE_24H) || 15; // TikTok: ~15 publicaciones por API al día por creador
const TT_BORRADORES_24H = 5; // TikTok: máximo 5 envíos pendientes en la bandeja cada 24 h
const IG_LIMITE_RESPALDO = 100;
const DIA_MS = 24 * 60 * 60 * 1000;
const FORMATOS_HISTORIA = ["historia", "whatsapp"];
const ACTIVAS = ["publicando", "procesando", "enviada", "publicada"];

const urlPublica = () =>
  (process.env.MEDIA_PUBLIC_URL || process.env.PUBLIC_URL || process.env.FRONTEND_ORIGIN || "http://localhost:5173").replace(
    /\/$/,
    "",
  );

/** URL temporal (1 h) desde la que Instagram o TikTok descargan la imagen del anuncio. */
function urlImagenFirmada(anuncioId) {
  const expira = Math.floor(Date.now() / 1000) + 3600;
  return `${urlPublica()}/api/media/${anuncioId}/${expira}/${firmar(`${anuncioId}.${expira}`)}.jpg`;
}

/** JPEG de máximo 1080×1920 (lo que aceptan Instagram y TikTok). */
const comoJpeg = (buffer) =>
  sharp(buffer)
    .resize(1080, 1920, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 92 })
    .toBuffer();

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Tokens ───────────────────────────────────────────────────────────────────

const renovando = new Map(); // cuenta_id -> Promise (evita renovar dos veces a la vez)

/** Token listo para usar; renueva el de TikTok si está por vencer. */
async function tokenVigente(cuenta) {
  if (cuenta.red !== "tiktok" || !cuenta.token_expira || +cuenta.token_expira > Date.now() + 5 * 60 * 1000) {
    return descifrar(cuenta.token_cifrado);
  }
  if (!renovando.has(cuenta.id)) {
    const tarea = (async () => {
      if (!cuenta.refresh_cifrado) throw new tiktok.TikTokError("La conexión con TikTok venció: vuelve a conectar la cuenta", { code: "invalid_grant" });
      const t = await tiktok.renovar(descifrar(cuenta.refresh_cifrado));
      await cuenta.update({
        token_cifrado: cifrar(t.token),
        token_expira: t.token_expira,
        refresh_cifrado: cifrar(t.refresh),
        refresh_expira: t.refresh_expira,
        updated_at: new Date(),
      });
      return t.token;
    })().finally(() => renovando.delete(cuenta.id));
    renovando.set(cuenta.id, tarea);
  }
  return renovando.get(cuenta.id);
}

const necesitaReconectar = (err) =>
  (err instanceof meta.MetaError || err instanceof tiktok.TikTokError || err instanceof TokenIlegible) && err.reconectar;

// ── Límites ──────────────────────────────────────────────────────────────────

const cacheLimiteIg = new Map(); // cuenta_id -> { valor, hasta }

async function conteoPropio(cuentaId, filtro) {
  const ahora = Date.now();
  const con = (base) => (filtro ? { [Op.and]: [base, filtro] } : base);
  const [publicadas, programadas] = await Promise.all([
    PublicacionSocial.count({
      where: con({ cuenta_id: cuentaId, estado: ACTIVAS, programada_para: { [Op.gte]: new Date(ahora - DIA_MS) } }),
    }),
    PublicacionSocial.count({
      where: con({ cuenta_id: cuentaId, estado: "programada", programada_para: { [Op.lte]: new Date(ahora + DIA_MS) } }),
    }),
  ]);
  return { publicadas, programadas };
}

const modoTikTok = { [Op.or]: [{ opciones: null }, sequelize.where(sequelize.json("opciones.modo"), "borrador")] };
const modoDirecto = sequelize.where(sequelize.json("opciones.modo"), "directo");

/**
 * Límite de publicación de una cuenta.
 * - Instagram: cupo oficial que reporta Meta (100 por API cada 24 h).
 * - Facebook: Meta no fija tope para páginas; AdBrain aplica FB_LIMITE_24H.
 * - TikTok: ~15 publicaciones directas al día por creador (TT_LIMITE_24H) y
 *   máximo 5 envíos a borradores pendientes cada 24 h.
 */
async function limiteCuenta(cuenta, { fresco = false } = {}) {
  if (cuenta.red === "tiktok") {
    const [directo, borrador] = await Promise.all([conteoPropio(cuenta.id, modoDirecto), conteoPropio(cuenta.id, modoTikTok)]);
    return {
      usados: directo.publicadas,
      total: TT_LIMITE_24H,
      restantes: Math.max(TT_LIMITE_24H - directo.publicadas, 0),
      ventana_horas: 24,
      fuente: "tiktok",
      programadas_24h: directo.programadas + borrador.programadas,
      borradores: {
        usados: borrador.publicadas,
        total: TT_BORRADORES_24H,
        restantes: Math.max(TT_BORRADORES_24H - borrador.publicadas, 0),
      },
    };
  }

  const propio = await conteoPropio(cuenta.id);
  let base;
  if (cuenta.red === "instagram") {
    const cache = cacheLimiteIg.get(cuenta.id);
    if (!fresco && cache && cache.hasta > Date.now()) base = cache.valor;
    else {
      try {
        const r = await meta.limiteInstagram({ igId: cuenta.externo_id, token: await tokenVigente(cuenta) });
        base = { usados: Math.max(r.usados, propio.publicadas), total: r.total, ventana_horas: r.ventana_horas, fuente: "instagram" };
        cacheLimiteIg.set(cuenta.id, { valor: base, hasta: Date.now() + 60_000 });
      } catch {
        base = { usados: propio.publicadas, total: IG_LIMITE_RESPALDO, ventana_horas: 24, fuente: "adbrain" };
      }
    }
  } else {
    base = { usados: propio.publicadas, total: FB_LIMITE_24H, ventana_horas: 24, fuente: "adbrain" };
  }
  return { ...base, restantes: Math.max(base.total - base.usados, 0), programadas_24h: propio.programadas };
}

/** ¿Queda cupo para esta publicación? (para TikTok depende del modo) */
function hayCupo(limite, red, opciones) {
  if (red === "tiktok" && (opciones?.modo || "borrador") === "borrador") return limite.borradores.restantes > 0;
  return limite.restantes > 0;
}

function mensajeLimite(limite, red, opciones, nombre) {
  if (red === "tiktok" && (opciones?.modo || "borrador") === "borrador") {
    return `TikTok (${nombre}) ya tiene ${limite.borradores.total} envíos a borradores en 24 h; publícalos desde la app de TikTok`;
  }
  const redes = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" };
  return `${redes[red]} (${nombre}) llegó a su límite: ${limite.total} publicaciones cada ${limite.ventana_horas} h`;
}

// ── Publicar ─────────────────────────────────────────────────────────────────

async function aplicarEstadoTikTok(pub, r) {
  if (r.estado === "procesando") return;
  if (r.estado === "error") return pub.update({ estado: "error", error: r.error });
  await pub.update({
    estado: r.estado,
    publicada_en: new Date(),
    externo_id: r.post_id || null,
    permalink: r.post_id && pub.cuenta?.usuario ? `https://www.tiktok.com/@${pub.cuenta.usuario}/photo/${r.post_id}` : null,
    error: null,
  });
  if (r.estado === "publicada") await Publicidad.update({ estado: "publicado" }, { where: { id: pub.publicidad_id } });
}

async function ejecutar(publicacionId) {
  const pub = await PublicacionSocial.findByPk(publicacionId, {
    include: [
      { model: CuentaSocial, as: "cuenta" },
      { model: Publicidad, as: "publicidad", attributes: ["id", "medio", "mime", "formato", "texto", "estado"] },
    ],
  });
  if (!pub || pub.estado !== "publicando") return pub;
  const { cuenta, publicidad } = pub;

  try {
    if (!publicidad.medio) throw new Error("El anuncio no tiene imagen");
    const token = await tokenVigente(cuenta);
    const limite = await limiteCuenta(cuenta, { fresco: true });
    // La publicación actual ya está en "publicando", así que cuenta dentro de "usados"
    const usados = cuenta.red === "tiktok" && (pub.opciones?.modo || "borrador") === "borrador" ? limite.borradores : limite;
    const excedido = limite.fuente === "instagram" ? limite.restantes <= 0 : usados.usados > usados.total;
    if (excedido) throw new Error(mensajeLimite(limite, cuenta.red, pub.opciones, cuenta.usuario || cuenta.nombre));

    if (cuenta.red === "instagram") {
      const r = await meta.publicarInstagram({
        igId: cuenta.externo_id,
        token,
        imagenUrl: urlImagenFirmada(publicidad.id),
        caption: pub.caption || "",
        historia: FORMATOS_HISTORIA.includes(publicidad.formato),
      });
      cacheLimiteIg.delete(cuenta.id);
      await pub.update({ estado: "publicada", publicada_en: new Date(), error: null, ...r });
      await publicidad.update({ estado: "publicado" });
    } else if (cuenta.red === "facebook") {
      const r = await meta.publicarFacebook({
        paginaId: cuenta.externo_id,
        token,
        imagen: publicidad.medio,
        mime: publicidad.mime,
        caption: pub.caption || "",
      });
      await pub.update({ estado: "publicada", publicada_en: new Date(), error: null, ...r });
      await publicidad.update({ estado: "publicado" });
    } else {
      const opciones = pub.opciones || { modo: "borrador" };
      const publishId = await tiktok.publicarFoto({
        token,
        imagenUrl: urlImagenFirmada(publicidad.id),
        titulo: publicidad.texto,
        descripcion: pub.caption,
        modo: opciones.modo,
        privacidad: opciones.privacidad,
      });
      await pub.update({ estado: "procesando", envio_id: publishId, error: null });
      // TikTok descarga y procesa la foto en segundos; si tarda más, la cola lo revisa después
      for (let i = 0; i < 8; i++) {
        await esperar(Number(process.env.TIKTOK_ESPERA_MS) || 2500);
        const r = await tiktok.estadoEnvio(token, publishId);
        if (r.estado !== "procesando") {
          await aplicarEstadoTikTok(pub, r);
          break;
        }
      }
    }
  } catch (err) {
    console.error(`Publicación ${pub.id} falló:`, err.message);
    const red = { instagram: "Meta", facebook: "Meta", tiktok: "TikTok" }[cuenta.red];
    await pub.update({
      estado: "error",
      error: necesitaReconectar(err) ? `La conexión con ${red} venció: vuelve a conectar la cuenta en Redes y métricas` : err.message,
    });
  }
  return pub;
}

/** Marca como "publicando" las publicaciones listas, sin que dos procesos tomen la misma. */
async function tomarPendientes(limite = 5) {
  const [filas] = await sequelize.query(
    `UPDATE publicacion_social SET estado = 'publicando', intentos = intentos + 1
     WHERE id IN (
       SELECT id FROM publicacion_social
       WHERE estado = 'programada' AND programada_para <= NOW()
       ORDER BY programada_para
       LIMIT :limite
       FOR UPDATE SKIP LOCKED
     ) RETURNING id`,
    { replacements: { limite } },
  );
  return filas.map((f) => f.id);
}

/** Envíos de TikTok que seguían procesándose. */
async function revisarEnviosTikTok() {
  const pubs = await PublicacionSocial.findAll({
    where: { estado: "procesando", envio_id: { [Op.ne]: null } },
    include: [{ model: CuentaSocial, as: "cuenta" }],
    limit: 20,
  });
  for (const p of pubs) {
    try {
      if (Date.now() - +p.programada_para > 30 * 60 * 1000) {
        await p.update({ estado: "error", error: "TikTok no terminó de procesar la publicación; reinténtala" });
        continue;
      }
      await aplicarEstadoTikTok(p, await tiktok.estadoEnvio(await tokenVigente(p.cuenta), p.envio_id));
    } catch (err) {
      console.error(`Estado TikTok de ${p.id}:`, err.message);
    }
  }
}

// ── Métricas ─────────────────────────────────────────────────────────────────

async function actualizarMetricas(pub, cuenta) {
  if (pub.estado !== "publicada" || !pub.externo_id) return;
  try {
    const token = await tokenVigente(cuenta);
    if (cuenta.red === "tiktok") {
      const r = await tiktok.metricasPost(token, pub.externo_id);
      if (r) await pub.update({ metricas: r.metricas, permalink: r.permalink || pub.permalink, metricas_en: new Date() });
      return;
    }
    const metricas =
      cuenta.red === "instagram"
        ? await meta.metricasInstagram({
            mediaId: pub.externo_id,
            token,
            historia: FORMATOS_HISTORIA.includes(pub.publicidad?.formato),
          })
        : await meta.metricasFacebook({ postId: pub.externo_id, token });
    await pub.update({ metricas, metricas_en: new Date() });
  } catch (err) {
    console.error(`Métricas de ${pub.id}:`, err.message);
  }
}

async function actualizarMetricasDe(where, limite = 50) {
  const pubs = await PublicacionSocial.findAll({
    where: { estado: "publicada", publicada_en: { [Op.gte]: new Date(Date.now() - 30 * DIA_MS) }, ...where },
    include: [
      { model: CuentaSocial, as: "cuenta" },
      { model: Publicidad, as: "publicidad", attributes: ["formato"] },
    ],
    order: [["publicada_en", "DESC"]],
    limit: limite,
  });
  for (const p of pubs) await actualizarMetricas(p, p.cuenta);
  return pubs.length;
}

/** Seguidores (y en TikTok, me gusta y videos totales) de cada cuenta. */
async function actualizarSeguidores(cuentas) {
  for (const c of cuentas) {
    try {
      const token = await tokenVigente(c);
      if (c.red === "tiktok") {
        const p = await tiktok.perfil(token);
        await c.update({ seguidores: p.seguidores, estadisticas: p.estadisticas, avatar_url: p.avatar_url, updated_at: new Date() });
      } else {
        const n = await meta.seguidores(c, token);
        if (n !== null) await c.update({ seguidores: n, updated_at: new Date() });
      }
    } catch (err) {
      console.error(`Seguidores de ${c.id}:`, err.message);
    }
  }
}

// ── Cola ─────────────────────────────────────────────────────────────────────

let corriendo = false;
let ultimaMetricas = 0;

async function tick() {
  if (corriendo) return;
  corriendo = true;
  try {
    // Publicaciones que se quedaron a medias (p. ej. el servidor se reinició)
    await PublicacionSocial.update(
      { estado: "error", error: "La publicación se interrumpió; reinténtala" },
      { where: { estado: "publicando", programada_para: { [Op.lt]: new Date(Date.now() - 15 * 60 * 1000) } } },
    );
    for (const id of await tomarPendientes()) await ejecutar(id);
    await revisarEnviosTikTok();

    // Métricas de lo publicado en los últimos 30 días, cada 3 h
    if (Date.now() - ultimaMetricas > 3 * 60 * 60 * 1000) {
      ultimaMetricas = Date.now();
      await actualizarMetricasDe(
        { [Op.or]: [{ metricas_en: null }, { metricas_en: { [Op.lt]: new Date(Date.now() - 3 * 60 * 60 * 1000) } }] },
        200,
      );
    }
  } catch (err) {
    console.error("Cola de publicaciones:", err.message);
  } finally {
    corriendo = false;
  }
}

function iniciarCola(intervaloMs = Number(process.env.COLA_INTERVALO_MS) || 20000) {
  setTimeout(tick, 5000);
  return setInterval(tick, intervaloMs);
}

module.exports = {
  FORMATOS_HISTORIA,
  limiteCuenta,
  hayCupo,
  mensajeLimite,
  ejecutar,
  comoJpeg,
  tokenVigente,
  actualizarMetricasDe,
  actualizarSeguidores,
  iniciarCola,
  urlPublica,
};
