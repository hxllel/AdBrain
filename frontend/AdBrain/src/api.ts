// Cliente HTTP. Todas las peticiones van a /api (Vite las pasa al backend), así la
// cookie de sesión es del mismo origen y viaja siempre con `credentials: "include"`.

export type Usuario = { id: string; correo: string };

export type Voz = { cercania: number; humor: number; premium: number };

export type Empresa = {
  id: string;
  nombre: string;
  giro: string;
  descripcion: string;
  telefono: string | null;
  direccion: string | null;
  instagram: string | null;
  colores: string[];
  tipografia: "moderna" | "clasica" | "limpia";
  voz: Voz;
  palabras_si: string[];
  palabras_no: string[];
  tiene_logo: boolean;
};

export type TipoOferta = "producto" | "servicio" | "suscripcion" | "curso" | "evento" | "comunidad" | "promocion" | "otro";

/** Lo que se anuncia: un producto o cualquier otra oferta (curso, suscripción, comunidad…). */
export type Producto = {
  id: string;
  tipo: TipoOferta;
  nombre: string;
  precio: number | null;
  descripcion: string;
  atributos: string[];
  detalles: Record<string, string>;
  enlace: string | null;
  empresa_id: string;
  imagenes: { id: string; nombre: string }[];
  total_anuncios?: number;
};

export type Formato = "post" | "historia" | "facebook" | "whatsapp";
export type EstadoAnuncio = "borrador" | "programado" | "publicado";

export type FraseEvaluada = { texto: string; total: number; comentario: string; estado: "top" | "ok" | "descartada" };

export type Revision = {
  texto_legible: boolean;
  texto_correcto: boolean;
  producto_fiel: boolean;
  usa_marca: boolean;
  legibilidad: number;
  problemas: string[];
  aprobado: boolean;
};

export type Anuncio = {
  id: string;
  texto: string | null;
  caption: string | null;
  formato: Formato;
  objetivo: string | null;
  tono: string | null;
  puntaje: number | null;
  revision: Revision | null;
  frases: FraseEvaluada[];
  estado: EstadoAnuncio;
  producto_id: string;
  producto_nombre?: string;
  empresa_id?: string;
  created_at: string;
};

export type Resumen = {
  productos: number;
  redes_conectadas: number;
  seguidores: number;
  alcance_30d: number;
  anuncios: number;
  publicados: number;
  programados: number;
  puntaje_promedio: number | null;
  recientes: Anuncio[];
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Si cualquier petición recibe 401, la app cierra la sesión local y manda al login
export const SESION_EXPIRADA = "adbrain:sesion-expirada";

export async function api<T>(path: string, options: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = options;
  const res = await fetch(`/api${path}`, {
    credentials: "include",
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...headers } : headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event(SESION_EXPIRADA));
    throw new ApiError(res.status, data.error || "Algo salió mal. Inténtalo de nuevo.");
  }
  return data as T;
}

export type EventoPipeline =
  | { type: "node"; node: string; status: "running" | "done"; resumen?: string; data?: Record<string, unknown> }
  | { type: "done"; anuncios: Anuncio[] }
  | { type: "error"; message: string };

/** POST que responde con Server-Sent Events (progreso de los agentes). */
export async function streamPost(
  path: string,
  body: unknown,
  onEvento: (e: EventoPipeline) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) window.dispatchEvent(new Event(SESION_EXPIRADA));
    throw new ApiError(res.status, data.error || "No se pudo iniciar la generación");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let corte;
    while ((corte = buffer.indexOf("\n\n")) !== -1) {
      const bloque = buffer.slice(0, corte);
      buffer = buffer.slice(corte + 2);
      const data = bloque
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (data) onEvento(JSON.parse(data));
    }
  }
}

export const FORMATOS: { id: Formato; label: string; ratio: string; ancho: number }[] = [
  { id: "post", label: "Instagram post", ratio: "1:1 · 1080×1080", ancho: 40 },
  { id: "historia", label: "Historia / Reel", ratio: "9:16 · 1080×1920", ancho: 23 },
  { id: "facebook", label: "Facebook", ratio: "4:5 · 1080×1350", ancho: 32 },
  { id: "whatsapp", label: "Estado de WhatsApp", ratio: "9:16 · 1080×1920", ancho: 23 },
];

export const nombreFormato = (f: Formato) => FORMATOS.find((x) => x.id === f)?.label ?? f;

export const precio = (n: number) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2 });

/** Precio de una oferta: "$199.00 al mes", "Gratis" o "Sin precio". */
export function precioOferta(p: Pick<Producto, "precio" | "detalles">) {
  if (p.precio === null || p.precio === undefined) return "Sin precio";
  if (p.precio === 0) return "Gratis";
  return p.detalles?.Periodo ? `${precio(p.precio)} ${p.detalles.Periodo}` : precio(p.precio);
}

export const numero = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : n.toLocaleString("es-MX", { notation: n >= 100000 ? "compact" : "standard" });

type CampoOferta = { clave: string; placeholder: string; opciones?: string[] };

export const TIPOS: {
  id: TipoOferta;
  label: string;
  ayuda: string;
  objetivos: string[];
  campos: CampoOferta[];
  fotoRequerida?: boolean;
}[] = [
  {
    id: "producto",
    label: "Producto",
    ayuda: "Algo físico que vendes",
    objetivos: ["Vender", "Dar a conocer", "Temporada o evento", "Lanzamiento"],
    campos: [],
    fotoRequerida: true,
  },
  {
    id: "servicio",
    label: "Servicio",
    ayuda: "Corte de cabello, consultoría, reparación…",
    objetivos: ["Conseguir clientes", "Agendar citas", "Dar a conocer", "Promoción"],
    campos: [
      { clave: "Duración", placeholder: "Ej. 45 minutos" },
      { clave: "Zona de servicio", placeholder: "Ej. CDMX y área metropolitana" },
    ],
  },
  {
    id: "suscripcion",
    label: "Suscripción",
    ayuda: "Membresía, plan mensual, caja recurrente",
    objetivos: ["Conseguir suscriptores", "Prueba gratis", "Recuperar suscriptores", "Dar a conocer"],
    campos: [
      { clave: "Periodo", placeholder: "", opciones: ["al mes", "al año", "por semana", "por trimestre"] },
      { clave: "Prueba gratis", placeholder: "Ej. 7 días gratis" },
      { clave: "Incluye", placeholder: "Ej. 4 clases al mes + acceso a la app" },
    ],
  },
  {
    id: "curso",
    label: "Curso o taller",
    ayuda: "Clases, talleres, capacitaciones",
    objetivos: ["Inscripciones", "Últimos lugares", "Dar a conocer", "Preventa"],
    campos: [
      { clave: "Modalidad", placeholder: "", opciones: ["En línea", "Presencial", "Híbrido", "Grabado"] },
      { clave: "Fecha de inicio", placeholder: "Ej. 10 de enero" },
      { clave: "Duración", placeholder: "Ej. 6 semanas, 2 h por sesión" },
      { clave: "Nivel", placeholder: "Ej. Principiante" },
      { clave: "Cupo", placeholder: "Ej. 15 lugares" },
    ],
  },
  {
    id: "evento",
    label: "Evento",
    ayuda: "Concierto, feria, inauguración",
    objetivos: ["Vender boletos", "Confirmar asistencia", "Dar a conocer", "Último aviso"],
    campos: [
      { clave: "Fecha y hora", placeholder: "Ej. sábado 14 de febrero, 8 pm" },
      { clave: "Lugar", placeholder: "Ej. Foro Lindbergh, Condesa" },
    ],
  },
  {
    id: "comunidad",
    label: "Comunidad o red",
    ayuda: "Grupo de compra-venta, club, grupo privado",
    objetivos: ["Sumar miembros", "Dar a conocer", "Invitar a vendedores", "Reactivar"],
    campos: [
      { clave: "Plataforma", placeholder: "", opciones: ["WhatsApp", "Telegram", "Facebook", "Discord", "App propia"] },
      { clave: "Beneficios", placeholder: "Ej. ofertas exclusivas, vender sin comisión" },
      { clave: "Requisitos", placeholder: "Ej. vivir en Guadalajara" },
    ],
  },
  {
    id: "promocion",
    label: "Promoción general",
    ayuda: "Descuento de temporada, aviso del negocio",
    objetivos: ["Promoción", "Temporada", "Aviso", "Dar a conocer"],
    campos: [{ clave: "Vigencia", placeholder: "Ej. hasta el 31 de diciembre" }],
  },
  {
    id: "otro",
    label: "Otro",
    ayuda: "Cualquier otra cosa que quieras anunciar",
    objetivos: ["Vender", "Dar a conocer", "Conseguir registros", "Lanzamiento"],
    campos: [],
  },
];

export const tipoInfo = (t: TipoOferta | undefined) => TIPOS.find((x) => x.id === t) ?? TIPOS[0];

/** Se puede anunciar: los productos físicos necesitan su foto real. */
export const anunciable = (p: Producto) => !tipoInfo(p.tipo).fotoRequerida || p.imagenes.length > 0;

// ── Redes sociales ──────────────────────────────────────────────────────────

export type Red = "instagram" | "facebook" | "tiktok";
export const REDES: Red[] = ["instagram", "facebook", "tiktok"];

/** Agrupa cuentas por red, en el orden Instagram, Facebook, TikTok. */
export function porRed<T extends { red: Red }>(cuentas: T[]): [Red, T[]][] {
  return REDES.map((r) => [r, cuentas.filter((c) => c.red === r)] as [Red, T[]]).filter(([, cs]) => cs.length > 0);
}

export type Limite = {
  usados: number;
  total: number;
  restantes: number;
  ventana_horas: number;
  programadas_24h: number;
  fuente: "instagram" | "tiktok" | "adbrain";
  /** Solo TikTok: envíos a la bandeja de borradores (máximo 5 cada 24 h). */
  borradores?: { usados: number; total: number; restantes: number };
};

export type CuentaSocial = {
  id: string;
  red: Red;
  nombre: string;
  usuario: string | null;
  avatar_url: string | null;
  seguidores: number | null;
  estadisticas: { me_gusta: number | null; videos: number | null } | null;
  reconectar: boolean;
  limite: Limite;
};

export type ModoTikTok = "borrador" | "directo";
export type PrivacidadTikTok = "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "FOLLOWER_OF_CREATOR" | "SELF_ONLY";
export const PRIVACIDADES_TIKTOK: Record<PrivacidadTikTok, string> = {
  PUBLIC_TO_EVERYONE: "Todos",
  MUTUAL_FOLLOW_FRIENDS: "Amigos",
  FOLLOWER_OF_CREATOR: "Seguidores",
  SELF_ONLY: "Solo yo",
};

export type Metricas = {
  alcance: number | null;
  vistas: number | null;
  me_gusta: number | null;
  comentarios: number | null;
  compartidos: number | null;
  guardados: number | null;
  interacciones: number | null;
};

export type Totales = { [K in keyof Metricas]: number } & { publicaciones: number };

export type Publicacion = {
  id: string;
  red: Red;
  estado: "programada" | "publicando" | "procesando" | "enviada" | "publicada" | "error" | "cancelada";
  opciones: { modo: ModoTikTok; privacidad?: PrivacidadTikTok } | null;
  programada_para: string;
  publicada_en: string | null;
  permalink: string | null;
  caption: string | null;
  error: string | null;
  metricas: Metricas | null;
  metricas_en: string | null;
  publicidad_id: string;
  cuenta?: { id: string; red: Red; nombre: string; usuario: string | null };
  anuncio?: { id: string; formato: Formato; texto: string | null; producto_nombre?: string };
};

export const nombreRed = (r: Red) => ({ instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" })[r];
export const nombreCuenta = (c: { red: Red; nombre: string; usuario: string | null }) =>
  c.usuario ? `@${c.usuario}` : c.nombre;

export const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
