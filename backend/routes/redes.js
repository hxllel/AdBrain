// Redes sociales: conectar cuentas de Instagram, Facebook y TikTok a cada
// empresa (varias por red), publicar anuncios (ahora o
// programados), límites por red y métricas unificadas.
const crypto = require("crypto");
const express = require("express");
const { Op } = require("sequelize");
const { sequelize, CuentaSocial, PublicacionSocial, Publicidad, Producto, Empresa } = require("../models/model");
const { requireAuth } = require("../middleware/auth");
const { getEmpresa, getAnuncio, getCuenta, getPublicacion, HttpError } = require("../middleware/ownership");
const { texto } = require("./helpers");
const meta = require("../services/meta");
const tiktok = require("../services/tiktok");
const publicador = require("../services/publicador");
const { cifrar, firmaValida } = require("../services/cifrado");

const router = express.Router();
const MAX_PROGRAMAR_DIAS = 75;

// ── Imagen pública firmada (la descargan Instagram y TikTok, sin sesión) ───────────────

router.get("/media/:id/:expira/:firma.jpg", async (req, res) => {
  const { id, expira, firma } = req.params;
  if (Number(expira) * 1000 < Date.now() || !firmaValida(`${id}.${expira}`, firma)) {
    return res.status(403).json({ error: "Enlace vencido o inválido" });
  }
  const anuncio = await Publicidad.findByPk(id, { attributes: ["medio"] });
  if (!anuncio?.medio) return res.status(404).json({ error: "No encontrado" });
  res.set("Content-Type", "image/jpeg");
  res.set("Cache-Control", "public, max-age=600");
  res.send(await publicador.comoJpeg(anuncio.medio));
});

// ── Configuración ────────────────────────────────────────────────────────────

const uriMeta = () => `${publicador.urlPublica()}/api/redes/meta/callback`;
const uriTikTok = () => `${publicador.urlPublica()}/api/redes/tiktok/callback`;
const ORDEN_RED = [[sequelize.literal("CASE red WHEN 'instagram' THEN 0 WHEN 'facebook' THEN 1 ELSE 2 END"), "ASC"], ["nombre", "ASC"]];

router.get("/redes/config", requireAuth, (req, res) => {
  res.json({
    url_publica: publicador.urlPublica(),
    meta: { configurado: meta.configurado(), redirect_uri: uriMeta(), permisos: meta.PERMISOS },
    tiktok: { configurado: tiktok.configurado(), redirect_uri: uriTikTok(), permisos: tiktok.PERMISOS },
  });
});

/** ¿La cuenta ya está conectada a otra empresa de este usuario? (una cuenta = una empresa) */
async function empresaDuena(req, red, externoId) {
  const c = await CuentaSocial.findOne({
    where: { red, externo_id: externoId },
    include: [{ model: Empresa, as: "empresa", where: { usuario_id: req.user.id }, attributes: ["id", "nombre"] }],
  });
  return c ? { cuenta: c, empresa: c.empresa } : null;
}

function nuevoState(req, clave, empresaId) {
  const state = crypto.randomBytes(24).toString("base64url");
  req.session[clave] = { state, empresa_id: empresaId, creado: Date.now() };
  return state;
}

/** Valida el state de OAuth (una sola vez, 15 min) y devuelve la empresa. */
function leerState(req, clave) {
  const pendiente = req.session[clave];
  delete req.session[clave];
  if (
    !pendiente ||
    typeof req.query.state !== "string" ||
    req.query.state !== pendiente.state ||
    Date.now() - pendiente.creado > 15 * 60 * 1000
  ) {
    return null;
  }
  return pendiente.empresa_id;
}

const volverA = (res, params) => res.redirect(`/redes?${new URLSearchParams(params)}`);

// ── Meta (Instagram + Facebook) ──────────────────────────────────────────────

// El navegador llega aquí con un enlace normal y se va a Facebook
router.get("/redes/meta/conectar", requireAuth, async (req, res) => {
  if (!meta.configurado()) throw new HttpError(503, "Falta configurar META_APP_ID y META_APP_SECRET");
  const empresa = await getEmpresa(req, String(req.query.empresa_id || ""));
  const state = nuevoState(req, "metaOAuth", empresa.id);
  req.session.save(() => res.redirect(meta.urlAutorizacion(state, uriMeta())));
});

// Facebook regresa aquí. Las cuentas que ya son de esta empresa se actualizan;
// las nuevas quedan pendientes para que el usuario elija cuáles van a esta empresa.
router.get("/redes/meta/callback", async (req, res) => {
  if (!req.isAuthenticated?.() || !req.user) return res.redirect("/login");
  const empresaId = leerState(req, "metaOAuth");
  // Al volver, la app cambia al negocio al que se conectaron las cuentas
  const volver = (params) => volverA(res, empresaId ? { ...params, negocio: empresaId } : params);
  if (req.query.error) return volver({ error: req.query.error_description || "Cancelaste la conexión" });
  if (!empresaId) return volver({ error: "La solicitud de conexión venció; inténtalo de nuevo" });

  try {
    const empresa = await getEmpresa(req, empresaId);
    const tokenUsuario = await meta.tokenDeUsuario(String(req.query.code || ""), uriMeta());
    const cuentas = await meta.cuentasDisponibles(tokenUsuario);
    if (!cuentas.length) {
      return volver({ error: "No encontramos páginas de Facebook. Crea una página o elige al menos una al conectar." });
    }

    let actualizadas = 0;
    const pendientes = [];
    for (const c of cuentas) {
      const { token, ...datos } = c;
      const duena = await empresaDuena(req, c.red, c.externo_id);
      if (duena?.empresa.id === empresa.id) {
        await duena.cuenta.update({ ...datos, token_cifrado: cifrar(token), updated_at: new Date() });
        actualizadas++;
      } else {
        pendientes.push({
          clave: `${c.red}:${c.externo_id}`,
          ...datos,
          token_cifrado: cifrar(token),
          en_empresa: duena ? { id: duena.empresa.id, nombre: duena.empresa.nombre } : null,
        });
      }
    }
    if (!pendientes.some((c) => !c.en_empresa)) {
      // Nada nuevo que elegir: lo demás ya está en otros negocios del usuario
      return volver(actualizadas ? { actualizadas: String(actualizadas) } : { error: "Esas cuentas ya están conectadas en tus otros negocios" });
    }
    req.session.redesPendientes = { empresa_id: empresa.id, creado: Date.now(), actualizadas, cuentas: pendientes };
    req.session.save(() => volver({ elegir: "1" }));
  } catch (err) {
    console.error("Conexión con Meta:", err.message);
    volver({ error: err instanceof meta.MetaError ? err.message : "No se pudo conectar con Meta" });
  }
});

function pendientesVigentes(req) {
  const p = req.session.redesPendientes;
  if (!p || Date.now() - p.creado > 30 * 60 * 1000) throw new HttpError(404, "No hay cuentas por elegir; vuelve a conectar");
  return p;
}

// Cuentas encontradas en Meta que aún no son de esta empresa (sin tokens)
router.get("/redes/pendientes", requireAuth, async (req, res) => {
  const p = pendientesVigentes(req);
  const empresa = await getEmpresa(req, p.empresa_id);
  res.json({
    empresa: { id: empresa.id, nombre: empresa.nombre },
    actualizadas: p.actualizadas,
    cuentas: p.cuentas.map(({ token_cifrado: _t, ...c }) => c),
  });
});

router.post("/redes/pendientes", requireAuth, async (req, res) => {
  const p = pendientesVigentes(req);
  const empresa = await getEmpresa(req, p.empresa_id);
  const claves = new Set(Array.isArray(req.body.claves) ? req.body.claves.map(String) : []);
  if (!claves.size) throw new HttpError(400, "Elige al menos una cuenta");

  const conectadas = [];
  const omitidas = [];
  for (const c of p.cuentas.filter((x) => claves.has(x.clave))) {
    const { clave: _c, en_empresa: _e, ...datos } = c;
    const duena = await empresaDuena(req, c.red, c.externo_id); // pudo cambiar mientras elegía
    if (duena && duena.empresa.id !== empresa.id) {
      omitidas.push(`${c.usuario ? "@" + c.usuario : c.nombre} ya está en «${duena.empresa.nombre}»`);
      continue;
    }
    if (duena) await duena.cuenta.update({ ...datos, updated_at: new Date() });
    else await CuentaSocial.create({ ...datos, empresa_id: empresa.id });
    conectadas.push(c.clave);
  }
  delete req.session.redesPendientes;
  res.json({ conectadas: conectadas.length, omitidas });
});

router.delete("/redes/pendientes", requireAuth, (req, res) => {
  delete req.session.redesPendientes;
  res.json({ ok: true });
});

// ── TikTok ───────────────────────────────────────────────────────────────────

router.get("/redes/tiktok/conectar", requireAuth, async (req, res) => {
  if (!tiktok.configurado()) throw new HttpError(503, "Falta configurar TIKTOK_CLIENT_KEY y TIKTOK_CLIENT_SECRET");
  const empresa = await getEmpresa(req, String(req.query.empresa_id || ""));
  const state = nuevoState(req, "tiktokOAuth", empresa.id);
  req.session.save(() => res.redirect(tiktok.urlAutorizacion(state, uriTikTok())));
});

// TikTok autoriza una cuenta a la vez: se conecta directo a la empresa
router.get("/redes/tiktok/callback", async (req, res) => {
  if (!req.isAuthenticated?.() || !req.user) return res.redirect("/login");
  const empresaId = leerState(req, "tiktokOAuth");
  // Al volver, la app cambia al negocio al que se conectaron las cuentas
  const volver = (params) => volverA(res, empresaId ? { ...params, negocio: empresaId } : params);
  if (req.query.error) return volver({ error: req.query.error_description || "Cancelaste la conexión con TikTok" });
  if (!empresaId) return volver({ error: "La solicitud de conexión venció; inténtalo de nuevo" });

  try {
    const empresa = await getEmpresa(req, empresaId);
    const t = await tiktok.canjearCodigo(String(req.query.code || ""), uriTikTok());
    const perfil = await tiktok.perfil(t.token);
    const externoId = perfil.externo_id || t.open_id;
    const duena = await empresaDuena(req, "tiktok", externoId);
    if (duena && duena.empresa.id !== empresa.id) {
      return volver({
        error: `La cuenta de TikTok ${perfil.usuario ? "@" + perfil.usuario : perfil.nombre} ya está en «${duena.empresa.nombre}». Desconéctala allá primero.`,
      });
    }
    const valores = {
      ...perfil,
      externo_id: externoId,
      red: "tiktok",
      token_cifrado: cifrar(t.token),
      token_expira: t.token_expira,
      refresh_cifrado: cifrar(t.refresh),
      refresh_expira: t.refresh_expira,
      updated_at: new Date(),
    };
    if (duena) await duena.cuenta.update(valores);
    else await CuentaSocial.create({ ...valores, empresa_id: empresa.id });
    volver(duena ? { actualizadas: "1" } : { conectado: "1", red: "tiktok" });
  } catch (err) {
    console.error("Conexión con TikTok:", err.message);
    volver({ error: err instanceof tiktok.TikTokError ? err.message : "No se pudo conectar con TikTok" });
  }
});

// Lo que TikTok pide mostrar antes de publicar directo (apodo y privacidades permitidas)
router.get("/redes/cuentas/:id/tiktok", requireAuth, async (req, res) => {
  const cuenta = await getCuenta(req, req.params.id);
  if (cuenta.red !== "tiktok") throw new HttpError(400, "No es una cuenta de TikTok");
  res.json(await tiktok.infoCreador(await publicador.tokenVigente(cuenta)));
});

// ── Cuentas de una empresa ───────────────────────────────────────────────────

router.get("/empresas/:id/redes", requireAuth, async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  const cuentas = await CuentaSocial.findAll({ where: { empresa_id: empresa.id }, order: ORDEN_RED });
  res.json({
    configurado: meta.configurado() || tiktok.configurado(),
    cuentas: await Promise.all(
      cuentas.map(async (c) => ({ ...c.toPublic(), limite: await publicador.limiteCuenta(c) })),
    ),
  });
});

router.delete("/redes/cuentas/:id", requireAuth, async (req, res) => {
  const cuenta = await getCuenta(req, req.params.id);
  await cuenta.destroy(); // el token se borra; las publicaciones hechas siguen en la red
  res.json({ ok: true });
});

// ── Publicar ─────────────────────────────────────────────────────────────────

const pubPublica = (p) => {
  const { cuenta, publicidad, ...rest } = p.get({ plain: true });
  return {
    ...rest,
    cuenta: cuenta ? { id: cuenta.id, red: cuenta.red, nombre: cuenta.nombre, usuario: cuenta.usuario } : undefined,
    anuncio: publicidad
      ? { id: publicidad.id, formato: publicidad.formato, texto: publicidad.texto, producto_nombre: publicidad.producto?.nombre }
      : undefined,
  };
};

router.post("/anuncios/:id/publicar", requireAuth, async (req, res) => {
  const anuncio = await getAnuncio(req, req.params.id);
  if (!anuncio.medio) throw new HttpError(400, "Este anuncio no tiene imagen");

  const ids = [...new Set(Array.isArray(req.body.cuentas) ? req.body.cuentas.map(String) : [])];
  if (!ids.length) throw new HttpError(400, "Elige al menos una cuenta");
  const cuentas = await CuentaSocial.findAll({ where: { id: ids, empresa_id: anuncio.producto.empresa_id } });
  if (ids.length > 30) throw new HttpError(400, "Máximo 30 cuentas por publicación");
  if (cuentas.length !== ids.length) throw new HttpError(404, "Cuenta no encontrada");

  // Opciones de TikTok: "borrador" (a la bandeja de la app, por defecto) o "directo"
  let opcionesTikTok = null;
  if (cuentas.some((c) => c.red === "tiktok")) {
    const t = req.body.tiktok || {};
    const modo = t.modo === "directo" ? "directo" : "borrador";
    opcionesTikTok = { modo };
    if (modo === "directo") {
      const privacidades = ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"];
      if (!privacidades.includes(t.privacidad)) throw new HttpError(400, "Elige quién puede ver la publicación en TikTok");
      opcionesTikTok.privacidad = t.privacidad;
    }
  }

  let programar = null;
  if (req.body.programar) {
    programar = new Date(req.body.programar);
    if (Number.isNaN(+programar)) throw new HttpError(400, "Fecha no válida");
    if (programar < Date.now() + 60 * 1000) throw new HttpError(400, "Programa la publicación al menos 1 minuto adelante");
    if (programar > Date.now() + MAX_PROGRAMAR_DIAS * 24 * 3600 * 1000) {
      throw new HttpError(400, `Solo se puede programar hasta ${MAX_PROGRAMAR_DIAS} días adelante`);
    }
  }
  const caption = texto(req.body.caption ?? anuncio.caption ?? "", 2200, { campo: "El texto" });

  // Revisar el límite de cada red antes de crear nada
  for (const c of cuentas) {
    const limite = await publicador.limiteCuenta(c);
    const opciones = c.red === "tiktok" ? opcionesTikTok : null;
    if (!programar && !publicador.hayCupo(limite, c.red, opciones)) {
      throw new HttpError(429, publicador.mensajeLimite(limite, c.red, opciones, c.usuario ? "@" + c.usuario : c.nombre));
    }
  }

  const creadas = await Promise.all(
    cuentas.map((c) =>
      PublicacionSocial.create({
        publicidad_id: anuncio.id,
        cuenta_id: c.id,
        red: c.red,
        caption,
        opciones: c.red === "tiktok" ? opcionesTikTok : null,
        estado: programar ? "programada" : "publicando",
        programada_para: programar || new Date(),
        intentos: programar ? 0 : 1,
      }),
    ),
  );

  if (programar) {
    if (anuncio.estado !== "publicado") await anuncio.update({ estado: "programado" });
  } else {
    await Promise.all(creadas.map((p) => publicador.ejecutar(p.id)));
  }

  const resultado = await PublicacionSocial.findAll({
    where: { id: creadas.map((p) => p.id) },
    include: [{ model: CuentaSocial, as: "cuenta" }],
  });
  res.status(201).json({ publicaciones: resultado.map(pubPublica) });
});

router.get("/anuncios/:id/publicaciones", requireAuth, async (req, res) => {
  const anuncio = await getAnuncio(req, req.params.id);
  const pubs = await PublicacionSocial.findAll({
    where: { publicidad_id: anuncio.id },
    include: [{ model: CuentaSocial, as: "cuenta" }],
    order: [["programada_para", "DESC"]],
  });
  res.json({ publicaciones: pubs.map(pubPublica) });
});

router.delete("/publicaciones/:id", requireAuth, async (req, res) => {
  const pub = await getPublicacion(req, req.params.id);
  if (pub.estado !== "programada") throw new HttpError(400, "Solo se pueden cancelar publicaciones programadas");
  await pub.update({ estado: "cancelada" });
  const quedan = await PublicacionSocial.count({
    where: { publicidad_id: pub.publicidad_id, estado: ["programada", "publicada", "enviada", "procesando"] },
  });
  if (!quedan) await Publicidad.update({ estado: "borrador" }, { where: { id: pub.publicidad_id } });
  res.json({ ok: true });
});

router.post("/publicaciones/:id/reintentar", requireAuth, async (req, res) => {
  const pub = await getPublicacion(req, req.params.id);
  if (pub.estado !== "error") throw new HttpError(400, "Solo se reintentan publicaciones con error");
  const limite = await publicador.limiteCuenta(pub.cuenta);
  if (!publicador.hayCupo(limite, pub.red, pub.opciones)) {
    throw new HttpError(429, publicador.mensajeLimite(limite, pub.red, pub.opciones, pub.cuenta.usuario || pub.cuenta.nombre));
  }
  await pub.update({ estado: "publicando", programada_para: new Date(), intentos: pub.intentos + 1, error: null });
  await publicador.ejecutar(pub.id);
  await pub.reload({ include: [{ model: CuentaSocial, as: "cuenta" }] });
  res.json({ publicacion: pubPublica(pub) });
});

// ── Métricas unificadas ──────────────────────────────────────────────────────

const CAMPOS = ["alcance", "vistas", "me_gusta", "comentarios", "compartidos", "guardados", "interacciones"];
const vacio = () => Object.fromEntries([["publicaciones", 0], ...CAMPOS.map((k) => [k, 0])]);
function sumar(total, m) {
  total.publicaciones += 1;
  for (const k of CAMPOS) total[k] += Number(m?.[k]) || 0;
  return total;
}

router.get("/empresas/:id/metricas", requireAuth, async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  const dias = [7, 30, 90].includes(Number(req.query.dias)) ? Number(req.query.dias) : 30;
  const desde = new Date(Date.now() - dias * 24 * 3600 * 1000);

  const cuentas = await CuentaSocial.findAll({ where: { empresa_id: empresa.id }, order: ORDEN_RED });
  const ids = cuentas.map((c) => c.id);
  const incluir = [
    { model: CuentaSocial, as: "cuenta" },
    {
      model: Publicidad,
      as: "publicidad",
      attributes: ["id", "formato", "texto"],
      include: [{ model: Producto, as: "producto", attributes: ["nombre"] }],
    },
  ];
  const [publicadas, cola] = await Promise.all([
    PublicacionSocial.findAll({
      where: { cuenta_id: ids, estado: "publicada", publicada_en: { [Op.gte]: desde } },
      include: incluir,
      order: [["publicada_en", "DESC"]],
    }),
    PublicacionSocial.findAll({
      where: {
        cuenta_id: ids,
        [Op.or]: [
          { estado: ["programada", "publicando", "procesando", "error"] },
          // En los borradores de TikTok: el usuario las termina de publicar desde la app
          { estado: "enviada", programada_para: { [Op.gte]: new Date(Date.now() - 7 * 24 * 3600 * 1000) } },
        ],
      },
      include: incluir,
      order: [["programada_para", "ASC"]],
      limit: 50,
    }),
  ]);

  const total = vacio();
  const porCuenta = Object.fromEntries(ids.map((id) => [id, vacio()]));
  for (const p of publicadas) {
    sumar(total, p.metricas);
    sumar(porCuenta[p.cuenta_id], p.metricas);
  }
  const ultima = publicadas.map((p) => p.metricas_en).filter(Boolean).sort((a, b) => b - a)[0] || null;

  res.json({
    dias,
    totales: { ...total, seguidores: cuentas.reduce((s, c) => s + (c.seguidores || 0), 0) },
    cuentas: await Promise.all(
      cuentas.map(async (c) => ({
        ...c.toPublic(),
        totales: porCuenta[c.id],
        limite: await publicador.limiteCuenta(c),
      })),
    ),
    publicaciones: publicadas.map(pubPublica),
    cola: cola.map(pubPublica),
    actualizado_en: ultima,
  });
});

const ultimaActualizacion = new Map(); // empresa_id -> ms
router.post("/empresas/:id/metricas/actualizar", requireAuth, async (req, res) => {
  const empresa = await getEmpresa(req, req.params.id);
  const antes = ultimaActualizacion.get(empresa.id) || 0;
  if (Date.now() - antes < 60 * 1000) throw new HttpError(429, "Espera un minuto antes de volver a actualizar");
  ultimaActualizacion.set(empresa.id, Date.now());

  const cuentas = await CuentaSocial.findAll({ where: { empresa_id: empresa.id } });
  await publicador.actualizarSeguidores(cuentas);
  const n = await publicador.actualizarMetricasDe({ cuenta_id: cuentas.map((c) => c.id) }, 100);
  res.json({ actualizadas: n });
});

module.exports = router;
