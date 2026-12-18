import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, fechaHora, nombreCuenta, nombreFormato, numero, porRed } from "../api";
import type { CuentaSocial, Publicacion, Totales } from "../api";
import { useNegocio } from "../auth/NegocioContext";
import { Icon } from "../components/Icon";
import { Avatar, BarraLimite, EstadoPublicacion, RedBadge } from "../components/Redes";

type ConfigRed = { configurado: boolean; redirect_uri: string; permisos: string[] };
type Config = { url_publica: string; meta: ConfigRed; tiktok: ConfigRed };
type Pendiente = {
  clave: string;
  red: CuentaSocial["red"];
  nombre: string;
  usuario: string | null;
  avatar_url: string | null;
  seguidores: number | null;
  en_empresa: { id: string; nombre: string } | null;
};
type CuentaConTotales = CuentaSocial & { totales: Totales };
type DatosMetricas = {
  dias: number;
  totales: Totales & { seguidores: number };
  cuentas: CuentaConTotales[];
  publicaciones: Publicacion[];
  cola: Publicacion[];
  actualizado_en: string | null;
};

export default function Redes() {
  const { empresa, elegir: elegirNegocio } = useNegocio();
  const [params, setParams] = useSearchParams();
  const [config, setConfig] = useState<Config | null>(null);
  const [datos, setDatos] = useState<DatosMetricas | null>(null);
  const [dias, setDias] = useState(30);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState(params.get("error") ?? "");
  const [aviso, setAviso] = useState(() => {
    if (params.get("red") === "tiktok") return "Listo: conectamos la cuenta de TikTok a este negocio.";
    if (params.get("actualizadas")) return "Listo: renovamos la conexión de las cuentas que ya tenías en este negocio.";
    return "";
  });
  const [elegir, setElegir] = useState(params.get("elegir") === "1");

  useEffect(() => {
    // Al volver de Meta/TikTok: mostrar el negocio al que se conectó y limpiar la URL
    const negocio = params.get("negocio");
    if (negocio) elegirNegocio(negocio);
    if (["conectado", "error", "elegir", "actualizadas", "red", "negocio"].some((k) => params.has(k))) setParams({}, { replace: true });
  }, [params, setParams, elegirNegocio]);

  useEffect(() => {
    api<Config>("/redes/config").then(setConfig).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!empresa) return;
    // Si cambian de negocio antes de que llegue la respuesta, se ignora la vieja
    let vigente = true;
    api<DatosMetricas>(`/empresas/${empresa.id}/metricas?dias=${dias}`)
      .then((d) => vigente && setDatos(d))
      .catch((e) => vigente && setError(e.message));
    return () => {
      vigente = false;
    };
  }, [empresa, dias]);

  if (!empresa) return null;

  async function recargar() {
    setDatos(await api<DatosMetricas>(`/empresas/${empresa!.id}/metricas?dias=${dias}`));
  }

  async function accion(fn: () => Promise<unknown>) {
    setTrabajando(true);
    setError("");
    try {
      await fn();
      await recargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTrabajando(false);
    }
  }

  function desconectar(c: CuentaSocial) {
    if (!confirm(`¿Desconectar ${nombreCuenta(c)}? Lo ya publicado se queda en la red, pero se borran sus publicaciones programadas y sus métricas de AdBrain.`)) return;
    accion(() => api(`/redes/cuentas/${c.id}`, { method: "DELETE" }));
  }

  const conectar = (proveedor: "meta" | "tiktok") => {
    window.location.href = `/api/redes/${proveedor}/conectar?empresa_id=${encodeURIComponent(empresa.id)}`;
  };
  const cuentas = datos?.cuentas ?? [];
  const t = datos?.totales;

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow">{empresa.nombre}</span>
          <h1 className="title">Redes y métricas</h1>
          <p className="lead">
            Las cuentas de <strong>{empresa.nombre}</strong>: conecta todas las que quieras de cada red, publica desde AdBrain y mide su
            alcance en un solo lugar. Cada negocio tiene sus propias cuentas.
          </p>
        </div>
        <div className="inline">
          <button className="btn primary" onClick={() => conectar("meta")} disabled={!config?.meta.configurado} title={config?.meta.configurado ? undefined : "Falta configurar la app de Meta"}>
            <Icon name="plus" /> Instagram y Facebook
          </button>
          <button className="btn dark" onClick={() => conectar("tiktok")} disabled={!config?.tiktok.configurado} title={config?.tiktok.configurado ? undefined : "Falta configurar la app de TikTok"}>
            <Icon name="plus" /> TikTok
          </button>
        </div>
      </header>

      {error && <div className="alert" role="alert">{error}</div>}
      {aviso && <div className="notice" role="status">{aviso}</div>}

      {config && (!config.meta.configurado || !config.tiktok.configurado) && <GuiaConfiguracion config={config} />}
      {cuentas.some((c) => c.red !== "facebook") && config && /localhost|127\.0\.0\.1/.test(config.url_publica) && (
        <div className="notice" role="note">
          Instagram y TikTok descargan la imagen desde <span className="code">{config.url_publica}</span>, que no es accesible desde internet.
          Para publicar ahí expón la app con HTTPS (por ejemplo con un túnel) y pon esa dirección en <span className="code">PUBLIC_URL</span>.
          Facebook sí funciona así.
        </div>
      )}

      {datos && !cuentas.length && (config?.meta.configurado || config?.tiktok.configurado) && (
        <div className="empty">
          {empresa.nombre} aún no tiene cuentas conectadas. Para Instagram necesitas una cuenta profesional (de empresa o creador)
          ligada a una página de Facebook.
        </div>
      )}

      {elegir && (
        <ElegirCuentas
          onCerrar={(mensaje) => {
            setElegir(false);
            if (mensaje) setAviso(mensaje);
            recargar().catch(() => {});
          }}
        />
      )}

      {cuentas.length > 0 && (
        <section className="stack" aria-label="Cuentas conectadas">
          <h2 className="h2">Cuentas y límites de publicación</h2>
          {porRed(cuentas).map(([red, lista]) => (
          <div key={red} className="stack" style={{ gap: 10 }}>
          <span className="inline small" style={{ gap: 8 }}>
            <RedBadge red={red} /> <span className="muted">{lista.length} cuenta{lista.length === 1 ? "" : "s"}</span>
          </span>
          <div className="grid-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
            {lista.map((c) => (
              <article key={c.id} className="card" style={{ gap: 12 }}>
                <div className="inline" style={{ gap: 12, flexWrap: "nowrap" }}>
                  <Avatar cuenta={c} />
                  <div className="stack" style={{ gap: 2, minWidth: 0, flex: 1 }}>
                    <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nombreCuenta(c)}</strong>
                    <span className="inline xs muted" style={{ gap: 6 }}>
                      <RedBadge red={c.red} /> {numero(c.seguidores)} seguidores
                      {c.red === "tiktok" && c.estadisticas && ` · ${numero(c.estadisticas.me_gusta)} me gusta · ${numero(c.estadisticas.videos)} publicaciones`}
                    </span>
                  </div>
                  <button className="btn icon-btn" aria-label={`Desconectar ${nombreCuenta(c)}`} disabled={trabajando} onClick={() => desconectar(c)}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
                {c.reconectar ? (
                  <div className="alert small" role="alert">
                    La conexión venció.{" "}
                    <button className="btn ghost sm" style={{ padding: 0 }} onClick={() => conectar(c.red === "tiktok" ? "tiktok" : "meta")}>Volver a conectar</button>
                  </div>
                ) : (
                  <BarraLimite limite={c.limite} red={c.red} />
                )}
              </article>
            ))}
          </div>
          </div>
          ))}
        </section>
      )}

      {cuentas.length > 0 && datos && t && (
        <>
          <div className="between" style={{ flexWrap: "wrap" }}>
            <h2 className="h2">Rendimiento de tus anuncios</h2>
            <div className="inline">
              <div className="segmented" role="tablist" aria-label="Periodo">
                {[7, 30, 90].map((d) => (
                  <button key={d} role="tab" aria-selected={dias === d} onClick={() => setDias(d)}>{d} días</button>
                ))}
              </div>
              <button className="btn sm" disabled={trabajando} onClick={() => accion(() => api(`/empresas/${empresa.id}/metricas/actualizar`, { method: "POST" }))}>
                {trabajando ? <span className="spinner" /> : <Icon name="refresh" size={15} />} Actualizar
              </button>
            </div>
          </div>
          <span className="xs muted" style={{ marginTop: -16 }}>
            {datos.actualizado_en ? `Métricas actualizadas ${fechaHora(datos.actualizado_en)}` : "Aún sin métricas"} · se actualizan solas cada 3 h · Meta puede tardar hasta 48 h en reflejarlas.
          </span>

          <section className="grid-kpi" aria-label="Totales">
            <Kpi label="Alcance" valor={t.alcance} nota="cuentas únicas (Instagram y Facebook)" />
            <Kpi label="Vistas" valor={t.vistas} nota="veces que se mostraron, en todas las redes" />
            <Kpi label="Interacciones" valor={t.interacciones} nota={`${numero(t.me_gusta)} me gusta · ${numero(t.comentarios)} comentarios`} />
            <Kpi label="Publicaciones" valor={t.publicaciones} nota={`${numero(t.seguidores)} seguidores en total`} />
          </section>

          <section className="card tight">
            <div className="table-wrap">
              <table className="table">
                <caption className="visually-hidden">Comparación por cuenta</caption>
                <thead>
                  <tr>
                    <th>Cuenta</th>
                    <th className="num">Publicaciones</th>
                    <th className="num">Alcance</th>
                    <th className="num">Vistas</th>
                    <th className="num">Interacciones</th>
                    <th className="num">Me gusta</th>
                    <th className="num">Comentarios</th>
                    <th className="num">Compartidos</th>
                  </tr>
                </thead>
                <tbody>
                  {cuentas.map((c) => (
                    <tr key={c.id}>
                      <td><span className="inline" style={{ gap: 6 }}><RedBadge red={c.red} /> {nombreCuenta(c)}</span></td>
                      <td className="num">{numero(c.totales.publicaciones)}</td>
                      <td className="num">{numero(c.totales.alcance)}</td>
                      <td className="num">{numero(c.totales.vistas)}</td>
                      <td className="num">{numero(c.totales.interacciones)}</td>
                      <td className="num">{numero(c.totales.me_gusta)}</td>
                      <td className="num">{numero(c.totales.comentarios)}</td>
                      <td className="num">{numero(c.totales.compartidos)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {datos.cola.length > 0 && (
            <section className="stack">
              <h2 className="h2">Programadas y pendientes</h2>
              <div className="card tight">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Anuncio</th><th>Cuenta</th><th>Cuándo</th><th>Estado</th><th /></tr>
                    </thead>
                    <tbody>
                      {datos.cola.map((p) => (
                        <tr key={p.id}>
                          <td><FilaAnuncio p={p} /></td>
                          <td>{p.cuenta && <span className="inline" style={{ gap: 6 }}><RedBadge red={p.cuenta.red} /> {nombreCuenta(p.cuenta)}</span>}</td>
                          <td className="small">{fechaHora(p.programada_para)}</td>
                          <td>
                            <EstadoPublicacion estado={p.estado} />
                            {p.error && <div className="xs" style={{ color: "#991b1b", maxWidth: 260 }}>{p.error}</div>}
                          </td>
                          <td className="num">
                            {p.estado === "programada" && (
                              <button className="btn ghost sm" disabled={trabajando} onClick={() => accion(() => api(`/publicaciones/${p.id}`, { method: "DELETE" }))}>Cancelar</button>
                            )}
                            {p.estado === "error" && (
                              <button className="btn ghost sm" disabled={trabajando} onClick={() => accion(() => api(`/publicaciones/${p.id}/reintentar`, { method: "POST" }))}>Reintentar</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          <section className="stack">
            <h2 className="h2">Publicaciones de los últimos {dias} días</h2>
            {!datos.publicaciones.length ? (
              <div className="empty">
                Todavía no publicas desde AdBrain en este periodo.
                <Link to="/anuncios" className="btn">Ir a mis anuncios</Link>
              </div>
            ) : (
              <div className="card tight">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Anuncio</th>
                        <th>Cuenta</th>
                        <th>Publicado</th>
                        <th className="num">Alcance</th>
                        <th className="num">Vistas</th>
                        <th className="num">Me gusta</th>
                        <th className="num">Coment.</th>
                        <th className="num">Compart.</th>
                        <th className="num">Guardados</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {datos.publicaciones.map((p) => (
                        <tr key={p.id}>
                          <td><FilaAnuncio p={p} /></td>
                          <td>{p.cuenta && <span className="inline" style={{ gap: 6 }}><RedBadge red={p.cuenta.red} /> {nombreCuenta(p.cuenta)}</span>}</td>
                          <td className="small">{p.publicada_en && fechaHora(p.publicada_en)}</td>
                          <td className="num">{numero(p.metricas?.alcance)}</td>
                          <td className="num">{numero(p.metricas?.vistas)}</td>
                          <td className="num">{numero(p.metricas?.me_gusta)}</td>
                          <td className="num">{numero(p.metricas?.comentarios)}</td>
                          <td className="num">{numero(p.metricas?.compartidos)}</td>
                          <td className="num">{numero(p.metricas?.guardados)}</td>
                          <td className="num">
                            {p.permalink && (
                              <a className="btn ghost sm" href={p.permalink} target="_blank" rel="noreferrer" aria-label="Ver publicación en la red">
                                <Icon name="link" size={15} />
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}

function FilaAnuncio({ p }: { p: Publicacion }) {
  if (!p.anuncio) return null;
  return (
    <Link to={`/anuncios/${p.anuncio.id}`} className="inline" style={{ gap: 10, flexWrap: "nowrap", color: "var(--ink)", minWidth: 200 }}>
      <img className="mini" src={`/api/anuncios/${p.anuncio.id}/imagen`} alt="" loading="lazy" />
      <span className="stack" style={{ gap: 2, minWidth: 0 }}>
        <span className="small" style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 220 }}>{p.anuncio.producto_nombre}</span>
        <span className="xs muted">{nombreFormato(p.anuncio.formato)}</span>
      </span>
    </Link>
  );
}

function Kpi({ label, valor, nota }: { label: string; valor: number; nota: string }) {
  return (
    <div className="card" style={{ gap: 6, padding: "18px 20px" }}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{numero(valor)}</span>
      <span className="xs muted">{nota}</span>
    </div>
  );
}

function GuiaConfiguracion({ config }: { config: Config }) {
  return (
    <section className="card soft" style={{ gap: 12 }}>
      <h2 className="h3">Configura las apps de tus redes (una sola vez)</h2>
      {!config.meta.configurado && (
        <div className="stack" style={{ gap: 6 }}>
          <strong className="small">Instagram y Facebook</strong>
          <ol className="small" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
            <li>Cambia tus Instagram a cuenta <strong>profesional</strong> y liga cada uno a una página de Facebook.</li>
            <li>En developers.facebook.com crea una app de tipo <strong>Empresa</strong> con “Inicio de sesión con Facebook para empresas”.</li>
            <li>URI de redirección: <span className="code">{config.meta.redirect_uri}</span></li>
            <li>Pon <span className="code">META_APP_ID</span> y <span className="code">META_APP_SECRET</span> en el <span className="code">.env</span>. En modo desarrollo funciona con tus cuentas sin revisión de Meta.</li>
          </ol>
        </div>
      )}
      {!config.tiktok.configurado && (
        <div className="stack" style={{ gap: 6 }}>
          <strong className="small">TikTok</strong>
          <ol className="small" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
            <li>En developers.tiktok.com crea una app con <strong>Login Kit</strong> y <strong>Content Posting API</strong>.</li>
            <li>URI de redirección (TikTok exige HTTPS): <span className="code">{config.tiktok.redirect_uri}</span></li>
            <li>Verifica el dominio de <span className="code">{config.url_publica}</span> en “URL properties”: TikTok descarga las fotos desde ahí.</li>
            <li>Agrega tus cuentas como usuarios de prueba (sandbox) y pon <span className="code">TIKTOK_CLIENT_KEY</span> y <span className="code">TIKTOK_CLIENT_SECRET</span> en el <span className="code">.env</span>.</li>
          </ol>
        </div>
      )}
    </section>
  );
}

/** Después de conectar con Meta: elegir qué cuentas encontradas van a este negocio. */
function ElegirCuentas({ onCerrar }: { onCerrar: (mensaje?: string) => void }) {
  const [datos, setDatos] = useState<{ empresa: { nombre: string }; actualizadas: number; cuentas: Pendiente[] } | null>(null);
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api<{ empresa: { nombre: string }; actualizadas: number; cuentas: Pendiente[] }>("/redes/pendientes")
      .then((d) => {
        setDatos(d);
        setElegidas(d.cuentas.filter((c) => !c.en_empresa).map((c) => c.clave));
      })
      .catch((e) => setError(e.message));
  }, []);

  async function confirmar() {
    setGuardando(true);
    setError("");
    try {
      const r = await api<{ conectadas: number; omitidas: string[] }>("/redes/pendientes", { method: "POST", json: { claves: elegidas } });
      onCerrar(`Conectamos ${r.conectadas} cuenta(s) a este negocio.${r.omitidas.length ? ` No se conectaron: ${r.omitidas.join("; ")}.` : ""}`);
    } catch (e) {
      setError((e as Error).message);
      setGuardando(false);
    }
  }

  function cancelar() {
    api("/redes/pendientes", { method: "DELETE" }).finally(() => onCerrar());
  }

  return (
    <div className="modal-overlay">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="elegir-titulo">
        <div className="stack" style={{ gap: 4 }}>
          <h2 id="elegir-titulo" className="h2">¿Qué cuentas son de {datos?.empresa.nombre ?? "este negocio"}?</h2>
          <span className="small muted">
            Encontramos estas cuentas en tu Facebook. Elige solo las de este negocio; las demás puedes conectarlas desde el negocio al
            que pertenecen.{datos?.actualizadas ? ` (${datos.actualizadas} que ya tenías aquí quedaron actualizadas.)` : ""}
          </span>
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
        {!datos && !error && <span className="small muted">Cargando…</span>}
        {datos &&
          porRed(datos.cuentas).map(([red, lista]) => (
            <div key={red} className="red-group">
              <RedBadge red={red} />
              {lista.map((c) => (
                <label key={c.clave} className="account-pick">
                  <input
                    type="checkbox"
                    checked={elegidas.includes(c.clave)}
                    disabled={!!c.en_empresa || guardando}
                    onChange={(e) => setElegidas((xs) => (e.target.checked ? [...xs, c.clave] : xs.filter((x) => x !== c.clave)))}
                  />
                  <Avatar cuenta={c} sm />
                  <span className="stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                    <strong className="small">{c.usuario ? `@${c.usuario}` : c.nombre}</strong>
                    <span className="xs muted">
                      {c.en_empresa ? `Ya está en «${c.en_empresa.nombre}»` : `${numero(c.seguidores)} seguidores`}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          ))}
        <div className="inline" style={{ justifyContent: "flex-end" }}>
          <button className="btn" onClick={cancelar} disabled={guardando}>Cancelar</button>
          <button className="btn primary" onClick={confirmar} disabled={guardando || !elegidas.length}>
            {guardando ? <span className="spinner" /> : null} Conectar {elegidas.length || ""} cuenta{elegidas.length === 1 ? "" : "s"}
          </button>
        </div>
      </div>
    </div>
  );
}
