// Cliente de TikTok: Login Kit (OAuth v2) y Content Posting API para fotos.
//
// - Sin auditoría de TikTok, la publicación directa solo puede ser privada
//   (SELF_ONLY). Por eso el modo por defecto es "borrador": la foto llega a la
//   bandeja de TikTok del usuario y él la publica desde la app.
// - TikTok descarga las fotos desde una URL (PULL_FROM_URL) cuyo dominio debe
//   estar verificado en el portal de desarrolladores.
const API_URL = (process.env.TIKTOK_API_URL || "https://open.tiktokapis.com").replace(/\/$/, "");
const AUTH_URL = (process.env.TIKTOK_AUTH_URL || "https://www.tiktok.com").replace(/\/$/, "");

const PERMISOS = ["user.info.basic", "user.info.profile", "user.info.stats", "video.publish", "video.upload", "video.list"];

class TikTokError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.reconectar = ["access_token_invalid", "invalid_grant", "scope_not_authorized", "token_expired"].includes(code);
  }
}

const MENSAJES = {
  spam_risk_too_many_posts: "TikTok: esta cuenta llegó a su límite diario de publicaciones por API",
  spam_risk_too_many_pending_share: "TikTok: hay 5 borradores pendientes; publícalos o bórralos en la app de TikTok",
  reached_active_user_cap: "TikTok: la app alcanzó su límite diario de usuarios (sin auditoría son 5)",
  unaudited_client_can_only_post_to_private_accounts: "TikTok: sin auditoría solo se puede publicar directo en cuentas privadas",
  privacy_level_option_mismatch: "TikTok: esa privacidad no está disponible para esta cuenta",
  url_ownership_unverified: "TikTok: el dominio de PUBLIC_URL no está verificado en tu app de TikTok",
  access_token_invalid: "La conexión con TikTok venció: vuelve a conectar la cuenta",
};

const configurado = () => Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET);

async function llamar(ruta, { token, json, form, params, timeout = 30000 } = {}) {
  const url = new URL(`${API_URL}/${ruta.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, String(v));
  const headers = {};
  let body;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) {
    headers["Content-Type"] = "application/json; charset=UTF-8";
    body = JSON.stringify(json);
  } else if (form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(form);
  }
  let resp;
  try {
    resp = await fetch(url, { method: json || form ? "POST" : "GET", headers, body, signal: AbortSignal.timeout(timeout) });
  } catch (err) {
    throw new TikTokError(`No se pudo contactar a TikTok: ${err.message}`);
  }
  const datos = await resp.json().catch(() => ({}));
  // Errores de OAuth: { error, error_description }; del resto de la API: { error: { code, message } }
  const err = datos.error;
  const code = typeof err === "string" ? err : err?.code;
  if (!resp.ok || (code && code !== "ok")) {
    const detalle = typeof err === "string" ? datos.error_description : err?.message;
    throw new TikTokError(MENSAJES[code] || `TikTok: ${detalle || code || resp.status}`, { status: resp.status, code });
  }
  return datos;
}

// ── Conexión ─────────────────────────────────────────────────────────────────

function urlAutorizacion(state, redirectUri) {
  const url = new URL(`${AUTH_URL}/v2/auth/authorize/`);
  url.searchParams.set("client_key", process.env.TIKTOK_CLIENT_KEY);
  url.searchParams.set("scope", PERMISOS.join(","));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  // Muestra siempre la pantalla de TikTok, para poder conectar otra cuenta
  url.searchParams.set("disable_auto_auth", "1");
  return url.toString();
}

const conVencimiento = (t) => ({
  token: t.access_token,
  token_expira: new Date(Date.now() + (Number(t.expires_in) || 86400) * 1000),
  refresh: t.refresh_token,
  refresh_expira: new Date(Date.now() + (Number(t.refresh_expires_in) || 365 * 86400) * 1000),
});

async function canjearCodigo(code, redirectUri) {
  const t = await llamar("v2/oauth/token/", {
    form: {
      client_key: process.env.TIKTOK_CLIENT_KEY,
      client_secret: process.env.TIKTOK_CLIENT_SECRET,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    },
  });
  return { ...conVencimiento(t), open_id: t.open_id };
}

/** TikTok puede devolver un refresh token nuevo: hay que guardar siempre el último. */
async function renovar(refreshToken) {
  const t = await llamar("v2/oauth/token/", {
    form: {
      client_key: process.env.TIKTOK_CLIENT_KEY,
      client_secret: process.env.TIKTOK_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    },
  });
  return { ...conVencimiento(t), refresh: t.refresh_token || refreshToken };
}

/** Perfil y estadísticas de la cuenta. */
async function perfil(token) {
  const r = await llamar("v2/user/info/", {
    token,
    params: {
      fields: "open_id,avatar_url,display_name,username,follower_count,likes_count,video_count",
    },
  });
  const u = r.data?.user || {};
  return {
    externo_id: u.open_id,
    nombre: u.display_name || u.username || "TikTok",
    usuario: u.username || null,
    avatar_url: u.avatar_url || null,
    seguidores: u.follower_count ?? null,
    estadisticas: { me_gusta: u.likes_count ?? null, videos: u.video_count ?? null },
  };
}

/** Opciones de privacidad y datos que TikTok pide mostrar antes de publicar directo. */
async function infoCreador(token) {
  const r = await llamar("v2/post/publish/creator_info/query/", { token, json: {} });
  const d = r.data || {};
  return {
    nombre: d.creator_nickname,
    usuario: d.creator_username,
    privacidades: d.privacy_level_options || [],
    comentarios_desactivados: Boolean(d.comment_disabled),
  };
}

// ── Publicación ──────────────────────────────────────────────────────────────

/**
 * Publica una foto. modo "borrador" la manda a la bandeja de TikTok;
 * modo "directo" la publica con la privacidad elegida.
 */
async function publicarFoto({ token, imagenUrl, titulo, descripcion, modo, privacidad }) {
  const directo = modo === "directo";
  const post_info = { title: (titulo || "").slice(0, 90), description: (descripcion || "").slice(0, 4000) };
  if (directo) Object.assign(post_info, { privacy_level: privacidad, disable_comment: false, auto_add_music: true });
  const r = await llamar("v2/post/publish/content/init/", {
    token,
    json: {
      post_info,
      source_info: { source: "PULL_FROM_URL", photo_cover_index: 0, photo_images: [imagenUrl] },
      post_mode: directo ? "DIRECT_POST" : "MEDIA_UPLOAD",
      media_type: "PHOTO",
    },
  });
  return r.data.publish_id;
}

/**
 * Estado de un envío. Devuelve { estado, post_id, error } con estado:
 * "procesando" | "enviada" (en borradores) | "publicada" | "error".
 */
async function estadoEnvio(token, publishId) {
  const r = await llamar("v2/post/publish/status/fetch/", { token, json: { publish_id: publishId } });
  const d = r.data || {};
  switch (d.status) {
    case "SEND_TO_USER_INBOX":
      return { estado: "enviada" };
    case "PUBLISH_COMPLETE":
      return { estado: "publicada", post_id: d.publicaly_available_post_id?.[0] ? String(d.publicaly_available_post_id[0]) : null };
    case "FAILED":
      return { estado: "error", error: MENSAJES[d.fail_reason] || `TikTok rechazó la publicación (${d.fail_reason || "sin motivo"})` };
    default:
      return { estado: "procesando" };
  }
}

/** Métricas de una publicación pública (las privadas o en borradores no tienen). */
async function metricasPost(token, postId) {
  const r = await llamar("v2/video/query/", {
    token,
    params: { fields: "id,view_count,like_count,comment_count,share_count,share_url" },
    json: { filters: { video_ids: [postId] } },
  });
  const v = r.data?.videos?.[0];
  if (!v) return null;
  const n = (x) => (typeof x === "number" ? x : null);
  const interacciones = [v.like_count, v.comment_count, v.share_count].some((x) => typeof x === "number")
    ? (v.like_count || 0) + (v.comment_count || 0) + (v.share_count || 0)
    : null;
  return {
    metricas: {
      alcance: null,
      vistas: n(v.view_count),
      me_gusta: n(v.like_count),
      comentarios: n(v.comment_count),
      compartidos: n(v.share_count),
      guardados: null,
      interacciones,
    },
    permalink: v.share_url || null,
  };
}

module.exports = {
  TikTokError,
  PERMISOS,
  configurado,
  urlAutorizacion,
  canjearCodigo,
  renovar,
  perfil,
  infoCreador,
  publicarFoto,
  estadoEnvio,
  metricasPost,
};
