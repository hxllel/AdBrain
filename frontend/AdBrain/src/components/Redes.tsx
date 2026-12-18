import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, fechaHora, nombreCuenta, nombreRed, numero, porRed, PRIVACIDADES_TIKTOK } from "../api";
import type { Anuncio, CuentaSocial, Limite, ModoTikTok, PrivacidadTikTok, Publicacion, Red } from "../api";
import { Icon } from "./Icon";

export function Avatar({ cuenta, sm }: { cuenta: { avatar_url?: string | null; nombre: string }; sm?: boolean }) {
  const [fallo, setFallo] = useState(false);
  if (cuenta.avatar_url && !fallo) {
    return <img className={`avatar ${sm ? "sm" : ""}`} src={cuenta.avatar_url} alt="" referrerPolicy="no-referrer" onError={() => setFallo(true)} />;
  }
  return <span className={`avatar ${sm ? "sm" : ""}`} aria-hidden="true">{cuenta.nombre.slice(0, 1).toUpperCase()}</span>;
}

export function RedBadge({ red }: { red: Red }) {
  return <span className={`red-badge ${red}`}>{nombreRed(red)}</span>;
}

function Barra({ usados, total, etiqueta }: { usados: number; total: number; etiqueta: string }) {
  const pct = Math.min(100, Math.round((usados / Math.max(total, 1)) * 100));
  const lleno = usados >= total;
  return (
    <div
      className={`bar ${lleno ? "lleno" : pct >= 80 ? "alto" : ""}`}
      role="progressbar"
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={usados}
    >
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}

function LineaCupo({ texto, usados, total }: { texto: string; usados: number; total: number }) {
  const restantes = Math.max(total - usados, 0);
  return (
    <div className="between xs">
      <span>
        <strong>{usados}</strong> de {total} {texto}
      </span>
      <span style={restantes <= 0 ? { color: "#b91c1c", fontWeight: 600 } : { color: "var(--muted)" }}>
        {restantes <= 0 ? "Límite alcanzado" : `quedan ${restantes}`}
      </span>
    </div>
  );
}

/** Cupo de publicación de una cuenta en su red. */
export function BarraLimite({ limite, red }: { limite: Limite; red: Red }) {
  if (red === "tiktok" && limite.borradores) {
    return (
      <div className="stack" style={{ gap: 6 }}>
        <LineaCupo texto="envíos a borradores · 24 h" usados={limite.borradores.usados} total={limite.borradores.total} />
        <Barra usados={limite.borradores.usados} total={limite.borradores.total} etiqueta="Borradores de TikTok" />
        <LineaCupo texto="publicaciones directas · 24 h" usados={limite.usados} total={limite.total} />
        <Barra usados={limite.usados} total={limite.total} etiqueta="Publicaciones directas en TikTok" />
        <span className="xs muted">
          TikTok acepta hasta 5 envíos pendientes en borradores y unas 15 publicaciones directas al día por cuenta.
          {limite.programadas_24h > 0 && ` ${limite.programadas_24h} programada(s) en las próximas 24 h.`}
        </span>
      </div>
    );
  }
  return (
    <div className="stack" style={{ gap: 6 }}>
      <LineaCupo texto={`publicaciones · últimas ${limite.ventana_horas} h`} usados={limite.usados} total={limite.total} />
      <Barra usados={limite.usados} total={limite.total} etiqueta={`Cupo de ${nombreRed(red)}`} />
      <span className="xs muted">
        {limite.fuente === "instagram"
          ? "Cupo oficial que reporta Instagram para publicaciones hechas por API."
          : red === "facebook"
            ? "Meta no fija un tope de publicaciones para páginas; este es el límite de seguridad de AdBrain."
            : "No se pudo consultar a Instagram; se muestra el conteo de AdBrain."}
        {limite.programadas_24h > 0 && ` ${limite.programadas_24h} programada(s) en las próximas 24 h.`}
      </span>
    </div>
  );
}

const ESTADOS: Record<Publicacion["estado"], { label: string; clase: string }> = {
  programada: { label: "Programada", clase: "accent" },
  publicando: { label: "Publicando…", clase: "accent" },
  procesando: { label: "TikTok la procesa…", clase: "accent" },
  enviada: { label: "En borradores de TikTok", clase: "accent" },
  publicada: { label: "Publicada", clase: "ok" },
  error: { label: "Error", clase: "warn" },
  cancelada: { label: "Cancelada", clase: "" },
};

export function EstadoPublicacion({ estado }: { estado: Publicacion["estado"] }) {
  const e = ESTADOS[estado];
  return <span className={`chip ${e.clase}`} style={{ padding: "3px 9px", fontSize: 12 }}>{e.label}</span>;
}

function enUnaHora() {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

type InfoTikTok = { nombre: string; usuario: string; privacidades: PrivacidadTikTok[] };

/** Tarjeta "Publicar en redes" del detalle de un anuncio. */
export function PublicarEnRedes({
  anuncio,
  caption,
  onCambio,
}: {
  anuncio: Anuncio;
  caption: string;
  onCambio: () => void;
}) {
  const [cuentas, setCuentas] = useState<CuentaSocial[] | null>(null);
  const [configurado, setConfigurado] = useState(true);
  const [pubs, setPubs] = useState<Publicacion[]>([]);
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [modo, setModo] = useState<"ahora" | "programar">("ahora");
  const [fecha, setFecha] = useState(enUnaHora);
  const [modoTikTok, setModoTikTok] = useState<ModoTikTok>("borrador");
  const [privacidad, setPrivacidad] = useState<PrivacidadTikTok | "">("");
  const [infoTikTok, setInfoTikTok] = useState<Record<string, InfoTikTok | "error">>({});
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const empresaId = anuncio.empresa_id;

  useEffect(() => {
    if (!empresaId) return;
    api<{ configurado: boolean; cuentas: CuentaSocial[] }>(`/empresas/${empresaId}/redes`)
      .then((r) => {
        setCuentas(r.cuentas);
        setConfigurado(r.configurado);
      })
      .catch((e) => setError(e.message));
    api<{ publicaciones: Publicacion[] }>(`/anuncios/${anuncio.id}/publicaciones`)
      .then((r) => setPubs(r.publicaciones))
      .catch(() => setPubs([]));
  }, [empresaId, anuncio.id]);

  const tiktokElegidas = (cuentas ?? []).filter((c) => c.red === "tiktok" && elegidas.includes(c.id));

  // Publicar directo en TikTok: hay que mostrar con qué cuenta y elegir la privacidad (reglas de TikTok)
  useEffect(() => {
    if (modoTikTok !== "directo") return;
    for (const c of tiktokElegidas) {
      if (infoTikTok[c.id]) continue;
      api<InfoTikTok>(`/redes/cuentas/${c.id}/tiktok`)
        .then((info) => setInfoTikTok((x) => ({ ...x, [c.id]: info })))
        .catch(() => setInfoTikTok((x) => ({ ...x, [c.id]: "error" })));
    }
  }, [modoTikTok, tiktokElegidas, infoTikTok]);

  const infos = tiktokElegidas.map((c) => infoTikTok[c.id]).filter((x): x is InfoTikTok => !!x && x !== "error");
  const privacidadesComunes = (Object.keys(PRIVACIDADES_TIKTOK) as PrivacidadTikTok[]).filter((p) =>
    infos.every((i) => i.privacidades.includes(p)),
  );
  const faltaPrivacidad = tiktokElegidas.length > 0 && modoTikTok === "directo" && !privacidad;

  async function recargar() {
    const [r, p] = await Promise.all([
      api<{ configurado: boolean; cuentas: CuentaSocial[] }>(`/empresas/${empresaId}/redes`),
      api<{ publicaciones: Publicacion[] }>(`/anuncios/${anuncio.id}/publicaciones`),
    ]);
    setCuentas(r.cuentas);
    setPubs(p.publicaciones);
    onCambio();
  }

  async function accion(fn: () => Promise<unknown>, exito?: (r: unknown) => string) {
    setTrabajando(true);
    setError("");
    setAviso("");
    try {
      const r = await fn();
      if (exito) setAviso(exito(r));
      await recargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTrabajando(false);
    }
  }

  function publicar() {
    const programar = modo === "programar" ? new Date(fecha).toISOString() : null;
    return accion(
      () =>
        api<{ publicaciones: Publicacion[] }>(`/anuncios/${anuncio.id}/publicar`, {
          method: "POST",
          json: {
            cuentas: elegidas,
            caption,
            programar,
            tiktok: tiktokElegidas.length ? { modo: modoTikTok, privacidad: privacidad || undefined } : undefined,
          },
        }),
      (r) => {
        const lista = (r as { publicaciones: Publicacion[] }).publicaciones;
        const fallidas = lista.filter((p) => p.estado === "error").length;
        const borradores = lista.filter((p) => p.estado === "enviada").length;
        setElegidas([]);
        if (programar) return `Programado para ${fechaHora(programar)} en ${lista.length} cuenta(s)`;
        const partes = [`${lista.length - fallidas} de ${lista.length} cuenta(s) listas`];
        if (borradores) partes.push(`${borradores} en tus borradores de TikTok: ábrelos en la app para publicarlos`);
        if (fallidas) partes.push(`${fallidas} con error (mira el historial)`);
        return partes.join(" · ");
      },
    );
  }

  function alternar(c: CuentaSocial, si: boolean) {
    setElegidas((xs) => (si ? [...xs, c.id] : xs.filter((x) => x !== c.id)));
  }

  if (!empresaId) return null;
  const esHistoria = anuncio.formato === "historia" || anuncio.formato === "whatsapp";
  const sinCupo = (c: CuentaSocial) =>
    modo === "ahora" &&
    (c.red === "tiktok" && modoTikTok === "borrador" ? (c.limite.borradores?.restantes ?? 1) <= 0 : c.limite.restantes <= 0);

  return (
    <section className="card" style={{ gap: 12 }}>
      <div className="between">
        <h2 className="h3">Publicar en redes</h2>
        <Link to="/redes" className="small">Redes y métricas →</Link>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {aviso && <div className="notice" role="status">{aviso}</div>}

      {cuentas === null ? (
        <span className="small muted">Cargando cuentas…</span>
      ) : !cuentas.length ? (
        <div className="stack" style={{ gap: 8 }}>
          <span className="small muted">
            {configurado
              ? "Conecta las cuentas de Instagram, Facebook o TikTok de este negocio para publicar desde aquí."
              : "Falta configurar las apps de Meta o TikTok en el servidor para conectar redes."}
          </span>
          <Link to="/redes" className="btn sm" style={{ alignSelf: "flex-start" }}>Conectar redes</Link>
        </div>
      ) : (
        <>
          {porRed(cuentas).map(([red, lista]) => {
            const todas = lista.filter((c) => !sinCupo(c) && !c.reconectar);
            const todasElegidas = todas.length > 0 && todas.every((c) => elegidas.includes(c.id));
            return (
              <div key={red} className="red-group">
                <div className="between">
                  <span className="inline small" style={{ gap: 6 }}>
                    <RedBadge red={red} /> {lista.length} cuenta{lista.length === 1 ? "" : "s"}
                  </span>
                  {todas.length > 1 && (
                    <button
                      className="btn ghost sm"
                      onClick={() =>
                        setElegidas((xs) =>
                          todasElegidas ? xs.filter((x) => !todas.some((c) => c.id === x)) : [...new Set([...xs, ...todas.map((c) => c.id)])],
                        )
                      }
                    >
                      {todasElegidas ? "Quitar todas" : "Elegir todas"}
                    </button>
                  )}
                </div>
                {lista.map((c) => {
                  const lleno = sinCupo(c);
                  const tt = c.red === "tiktok" && modoTikTok === "borrador" && c.limite.borradores;
                  return (
                    <label key={c.id} className="account-pick">
                      <input
                        type="checkbox"
                        checked={elegidas.includes(c.id)}
                        disabled={lleno || c.reconectar || trabajando}
                        onChange={(e) => alternar(c, e.target.checked)}
                      />
                      <Avatar cuenta={c} sm />
                      <span className="stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                        <strong className="small">{nombreCuenta(c)}</strong>
                        <span className="xs muted">
                          {c.reconectar
                            ? "La conexión venció: vuelve a conectarla en Redes y métricas"
                            : lleno
                              ? "Límite alcanzado por ahora"
                              : tt
                                ? `${tt.usados} de ${tt.total} envíos a borradores en 24 h`
                                : `${c.limite.usados} de ${c.limite.total} publicaciones en ${c.limite.ventana_horas} h`}
                          {c.red === "instagram" && esHistoria && " · se publica como historia (sin texto)"}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            );
          })}

          {tiktokElegidas.length > 0 && (
            <div className="stack" style={{ gap: 8, padding: 12, borderRadius: 12, background: "var(--surface-2)", border: "1px solid var(--line)" }}>
              <span className="label">TikTok</span>
              <div className="segmented" role="tablist" aria-label="Cómo publicar en TikTok">
                <button role="tab" aria-selected={modoTikTok === "borrador"} onClick={() => setModoTikTok("borrador")}>Enviar a borradores</button>
                <button role="tab" aria-selected={modoTikTok === "directo"} onClick={() => setModoTikTok("directo")}>Publicar directo</button>
              </div>
              {modoTikTok === "borrador" ? (
                <span className="xs muted">
                  La foto llega a la bandeja de TikTok de la cuenta; ábrela en la app, agrega música si quieres y publícala. Funciona sin
                  que TikTok audite tu app.
                </span>
              ) : (
                <>
                  <span className="xs muted">
                    Publicarás como{" "}
                    {tiktokElegidas.map((c) => {
                      const i = infoTikTok[c.id];
                      return i && i !== "error" ? `${i.nombre} (@${i.usuario})` : nombreCuenta(c);
                    }).join(", ")}
                    . Mientras TikTok no audite tu app, solo podrás publicar como “Solo yo”.
                  </span>
                  <div className="field">
                    <label htmlFor="tt-privacidad">¿Quién puede verla?</label>
                    <select id="tt-privacidad" className="select" value={privacidad} onChange={(e) => setPrivacidad(e.target.value as PrivacidadTikTok)}>
                      <option value="">Elige…</option>
                      {(infos.length ? privacidadesComunes : (Object.keys(PRIVACIDADES_TIKTOK) as PrivacidadTikTok[])).map((p) => (
                        <option key={p} value={p}>{PRIVACIDADES_TIKTOK[p]}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="segmented" role="tablist" aria-label="Cuándo publicar">
            <button role="tab" aria-selected={modo === "ahora"} onClick={() => setModo("ahora")}>Publicar ahora</button>
            <button role="tab" aria-selected={modo === "programar"} onClick={() => setModo("programar")}>Programar</button>
          </div>
          {modo === "programar" && (
            <div className="field">
              <label htmlFor="fecha-pub">Fecha y hora</label>
              <input id="fecha-pub" className="input" type="datetime-local" value={fecha} min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)} onChange={(e) => setFecha(e.target.value)} />
            </div>
          )}
          <span className="xs muted">Se publica con el texto de la publicación de arriba{caption !== (anuncio.caption ?? "") ? " (incluye tus cambios sin guardar)" : ""}.</span>
          <button className="btn primary" disabled={trabajando || !elegidas.length || faltaPrivacidad || (modo === "programar" && !fecha)} onClick={publicar}>
            {trabajando ? <span className="spinner" /> : <Icon name={modo === "ahora" ? "share" : "clock"} size={16} />}
            {!elegidas.length
              ? "Elige al menos una cuenta"
              : faltaPrivacidad
                ? "Elige la privacidad de TikTok"
                : modo === "ahora"
                  ? `Publicar en ${elegidas.length} cuenta${elegidas.length === 1 ? "" : "s"}`
                  : `Programar en ${elegidas.length} cuenta${elegidas.length === 1 ? "" : "s"}`}
          </button>
        </>
      )}

      {pubs.length > 0 && (
        <div className="stack" style={{ gap: 8, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <span className="label">Historial</span>
          {pubs.map((p) => (
            <div key={p.id} className="stack" style={{ gap: 4 }}>
              <div className="between">
                <span className="inline small" style={{ gap: 6 }}>
                  {p.cuenta && <RedBadge red={p.cuenta.red} />}
                  {p.cuenta ? nombreCuenta(p.cuenta) : ""}
                </span>
                <EstadoPublicacion estado={p.estado} />
              </div>
              <span className="xs muted">
                {p.publicada_en ? fechaHora(p.publicada_en) : fechaHora(p.programada_para)}
                {p.metricas && ` · ${p.metricas.alcance !== null ? `alcance ${numero(p.metricas.alcance)}` : `${numero(p.metricas.vistas)} vistas`} · ${numero(p.metricas.me_gusta)} me gusta · ${numero(p.metricas.comentarios)} comentarios`}
              </span>
              {p.error && <span className="xs" style={{ color: "#991b1b" }}>{p.error}</span>}
              <div className="inline" style={{ gap: 4 }}>
                {p.permalink && <a className="btn ghost sm" href={p.permalink} target="_blank" rel="noreferrer"><Icon name="link" size={14} /> Ver publicación</a>}
                {p.estado === "error" && (
                  <button className="btn ghost sm" disabled={trabajando} onClick={() => accion(() => api(`/publicaciones/${p.id}/reintentar`, { method: "POST" }), () => "Reintentado")}>Reintentar</button>
                )}
                {p.estado === "programada" && (
                  <button className="btn ghost sm" disabled={trabajando} onClick={() => accion(() => api(`/publicaciones/${p.id}`, { method: "DELETE" }), () => "Publicación cancelada")}>Cancelar</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
