// Cliente de la Graph API de Meta: conexión (OAuth), publicación en Instagram y
// páginas de Facebook, límites de publicación y métricas.
//
// Funciona con la app de Meta en "modo desarrollo" para tus propias cuentas
// (las personas con rol en la app) sin pasar por la revisión de Meta.
const crypto = require("crypto");

const VERSION = process.env.META_GRAPH_VERSION || "v24.0";
const GRAPH_URL = (process.env.META_GRAPH_URL || "https://graph.facebook.com").replace(/\/$/, "");
const OAUTH_URL = (process.env.META_OAUTH_URL || "https://www.facebook.com").replace(/\/$/, "");

// Permisos que se piden al conectar
const PERMISOS = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "read_insights",
  "instagram_basic",
  "instagram_content_publish",
  "instagram_manage_insights",
  "business_management",
];

class MetaError extends Error {
  constructor(message, { status, code, subcode } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.subcode = subcode;
    // 190 = token vencido o revocado: hay que volver a conectar la cuenta
    this.reconectar = code === 190;
  }
}

const configurado = () => Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);

function prueba(token) {
  return crypto.createHmac("sha256", process.env.META_APP_SECRET || "").update(token).digest("hex");
}

/** Llama a la Graph API. `params` va en la URL (GET) o en el cuerpo (POST). */
async function graph(metodo, ruta, { token, params = {}, form, timeout = 30000 } = {}) {
  const url = new URL(`${GRAPH_URL}/${VERSION}/${ruta.replace(/^\//, "")}`);
  const todos = { ...params };
  if (token) {
    todos.access_token = token;
    todos.appsecret_proof = prueba(token);
  }
  let body;
  if (form) {
    body = form;
    for (const [k, v] of Object.entries(todos)) form.append(k, String(v));
  } else if (metodo === "GET" || metodo === "DELETE") {
    for (const [k, v] of Object.entries(todos)) url.searchParams.set(k, String(v));
  } else {
    body = new URLSearchParams(Object.entries(todos).map(([k, v]) => [k, String(v)]));
  }

  let resp;
  try {
    resp = await fetch(url, { method: metodo, body, signal: AbortSignal.timeout(timeout) });
  } catch (err) {
    throw new MetaError(`No se pudo contactar a Meta: ${err.message}`);
  }
  const datos = await resp.json().catch(() => ({}));
  if (!resp.ok || datos.error) {
    const e = datos.error || {};
    const mensaje = e.error_user_msg || e.message || `Meta respondió ${resp.status}`;
    throw new MetaError(mensaje, { status: resp.status, code: e.code, subcode: e.error_subcode });
  }
  return datos;
}

// ── Conexión ─────────────────────────────────────────────────────────────────

function urlAutorizacion(state, redirectUri) {
  const url = new URL(`${OAUTH_URL}/${VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", process.env.META_APP_ID);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", PERMISOS.join(","));
  return url.toString();
}

/** Código de OAuth → token de usuario de larga duración (≈60 días). */
async function tokenDeUsuario(code, redirectUri) {
  const corto = await graph("GET", "oauth/access_token", {
    params: {
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      redirect_uri: redirectUri,
      code,
    },
  });
  const largo = await graph("GET", "oauth/access_token", {
    params: {
      grant_type: "fb_exchange_token",
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      fb_exchange_token: corto.access_token,
    },
  });
  return largo.access_token;
}

/**
 * Páginas de Facebook del usuario y sus cuentas de Instagram profesionales.
 * El token de página obtenido con un token de usuario de larga duración no vence.
 */
async function cuentasDisponibles(tokenUsuario) {
  const r = await graph("GET", "me/accounts", {
    token: tokenUsuario,
    params: {
      fields:
        "id,name,access_token,followers_count,fan_count,picture{url}," +
        "instagram_business_account{id,username,name,profile_picture_url,followers_count}",
      limit: 100,
    },
  });
  const cuentas = [];
  for (const p of r.data || []) {
    cuentas.push({
      red: "facebook",
      externo_id: p.id,
      pagina_id: p.id,
      nombre: p.name,
      usuario: null,
      avatar_url: p.picture?.data?.url || null,
      seguidores: p.followers_count ?? p.fan_count ?? null,
      token: p.access_token,
    });
    const ig = p.instagram_business_account;
    if (ig) {
      cuentas.push({
        red: "instagram",
        externo_id: ig.id,
        pagina_id: p.id,
        nombre: ig.name || ig.username,
        usuario: ig.username,
        avatar_url: ig.profile_picture_url || null,
        seguidores: ig.followers_count ?? null,
        token: p.access_token,
      });
    }
  }
  return cuentas;
}

// ── Publicación ──────────────────────────────────────────────────────────────

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Instagram descarga la imagen desde `imagenUrl` (debe ser pública y JPEG). */
async function publicarInstagram({ igId, token, imagenUrl, caption, historia }) {
  const params = historia ? { media_type: "STORIES", image_url: imagenUrl } : { image_url: imagenUrl, caption };
  const contenedor = await graph("POST", `${igId}/media`, { token, params });

  // Las imágenes suelen quedar listas en segundos
  for (let i = 0; i < 20; i++) {
    const estado = await graph("GET", contenedor.id, { token, params: { fields: "status_code,status" } });
    if (estado.status_code === "FINISHED") break;
    if (estado.status_code === "ERROR" || estado.status_code === "EXPIRED") {
      throw new MetaError(`Instagram no pudo procesar la imagen (${estado.status || estado.status_code})`);
    }
    if (i === 19) throw new MetaError("Instagram tardó demasiado en procesar la imagen");
    await esperar(1500);
  }

  const publicado = await graph("POST", `${igId}/media_publish`, { token, params: { creation_id: contenedor.id } });
  let permalink = null;
  try {
    permalink = (await graph("GET", publicado.id, { token, params: { fields: "permalink" } })).permalink || null;
  } catch {
    // las historias pueden no tener enlace permanente
  }
  return { externo_id: publicado.id, permalink };
}

/** Sube la foto directamente a la página (no necesita URL pública). */
async function publicarFacebook({ paginaId, token, imagen, mime, caption }) {
  const form = new FormData();
  form.append("source", new Blob([imagen], { type: mime }), mime === "image/jpeg" ? "anuncio.jpg" : "anuncio.png");
  if (caption) form.append("message", caption);
  form.append("published", "true");
  const r = await graph("POST", `${paginaId}/photos`, { token, form, timeout: 120000 });
  const postId = r.post_id || r.id;
  let permalink = null;
  try {
    permalink = (await graph("GET", postId, { token, params: { fields: "permalink_url" } })).permalink_url || null;
  } catch {
    permalink = `https://www.facebook.com/${postId}`;
  }
  return { externo_id: postId, permalink };
}

// ── Límites ──────────────────────────────────────────────────────────────────

/** Cupo oficial de Instagram: publicaciones por API en las últimas 24 h. */
async function limiteInstagram({ igId, token }) {
  const r = await graph("GET", `${igId}/content_publishing_limit`, {
    token,
    params: { fields: "config,quota_usage" },
  });
  const d = (r.data || [])[0] || {};
  return {
    usados: d.quota_usage ?? 0,
    total: d.config?.quota_total ?? 100,
    ventana_horas: Math.round((d.config?.quota_duration ?? 86400) / 3600),
  };
}

// ── Métricas ─────────────────────────────────────────────────────────────────

function valorMetrica(m) {
  const v = m.total_value?.value ?? m.values?.[0]?.value;
  return typeof v === "number" ? v : null;
}

/**
 * Pide varias métricas; si Meta rechaza alguna (cambian de nombre seguido),
 * las pide una por una y conserva las que sí existen.
 */
async function insightsTolerante(ruta, token, metricas, extra = {}) {
  const leer = async (lista) => {
    const r = await graph("GET", `${ruta}/insights`, { token, params: { metric: lista.join(","), ...extra } });
    return Object.fromEntries((r.data || []).map((m) => [m.name, valorMetrica(m)]));
  };
  try {
    return await leer(metricas);
  } catch (err) {
    if (err.reconectar) throw err;
    const resultado = {};
    for (const m of metricas) {
      try {
        Object.assign(resultado, await leer([m]));
      } catch (e) {
        if (e.reconectar) throw e;
      }
    }
    return resultado;
  }
}

const primero = (...vals) => vals.find((v) => typeof v === "number") ?? null;

async function metricasInstagram({ mediaId, token, historia }) {
  const nombres = historia
    ? ["reach", "views", "replies", "shares", "total_interactions"]
    : ["reach", "views", "likes", "comments", "shares", "saved", "total_interactions"];
  const [ins, campos] = await Promise.all([
    insightsTolerante(mediaId, token, nombres),
    graph("GET", mediaId, { token, params: { fields: "like_count,comments_count" } }).catch(() => ({})),
  ]);
  return {
    alcance: primero(ins.reach),
    vistas: primero(ins.views),
    me_gusta: primero(ins.likes, campos.like_count),
    comentarios: primero(ins.comments, campos.comments_count, ins.replies),
    compartidos: primero(ins.shares),
    guardados: primero(ins.saved),
    interacciones: primero(ins.total_interactions),
  };
}

async function metricasFacebook({ postId, token }) {
  const [ins, campos] = await Promise.all([
    insightsTolerante(postId, token, [
      "post_total_media_view_unique",
      "post_impressions_unique",
      "post_media_view",
      "post_impressions",
      "post_clicks",
    ]),
    graph("GET", postId, {
      token,
      params: { fields: "shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)" },
    }).catch(() => ({})),
  ]);
  const me_gusta = campos.reactions?.summary?.total_count ?? null;
  const comentarios = campos.comments?.summary?.total_count ?? null;
  const compartidos = campos.shares?.count ?? (campos.reactions ? 0 : null);
  const interacciones =
    [me_gusta, comentarios, compartidos, ins.post_clicks].some((v) => typeof v === "number")
      ? (me_gusta || 0) + (comentarios || 0) + (compartidos || 0) + (ins.post_clicks || 0)
      : null;
  return {
    alcance: primero(ins.post_total_media_view_unique, ins.post_impressions_unique),
    vistas: primero(ins.post_media_view, ins.post_impressions),
    me_gusta,
    comentarios,
    compartidos,
    guardados: null,
    interacciones,
  };
}

/** Seguidores actuales de la cuenta. */
async function seguidores(cuenta, token) {
  const campos = cuenta.red === "instagram" ? "followers_count" : "followers_count,fan_count";
  const r = await graph("GET", cuenta.externo_id, { token, params: { fields: campos } });
  return r.followers_count ?? r.fan_count ?? null;
}

module.exports = {
  MetaError,
  configurado,
  urlAutorizacion,
  tokenDeUsuario,
  cuentasDisponibles,
  publicarInstagram,
  publicarFacebook,
  limiteInstagram,
  metricasInstagram,
  metricasFacebook,
  seguidores,
  PERMISOS,
};
