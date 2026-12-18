import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, nombreFormato } from "../api";
import type { Anuncio, EstadoAnuncio } from "../api";
import { useNegocio } from "../auth/NegocioContext";
import { Icon } from "../components/Icon";
import { PublicarEnRedes } from "../components/Redes";
import { TarjetaAnuncio } from "./Inicio";

export function ListaAnuncios() {
  const { empresa } = useNegocio();
  const [anuncios, setAnuncios] = useState<Anuncio[] | null>(null);
  const [filtro, setFiltro] = useState<EstadoAnuncio | "todos">("todos");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!empresa) return;
    api<{ anuncios: Anuncio[] }>(`/empresas/${empresa.id}/anuncios`)
      .then((r) => setAnuncios(r.anuncios))
      .catch((e) => setError(e.message));
  }, [empresa]);

  const visibles = useMemo(
    () => (anuncios ?? []).filter((a) => filtro === "todos" || a.estado === filtro),
    [anuncios, filtro],
  );

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow">{empresa?.nombre}</span>
          <h1 className="title">Mis anuncios</h1>
        </div>
        <Link to="/crear" className="btn primary"><Icon name="plus" /> Crear anuncio</Link>
      </header>
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="segmented" role="tablist" aria-label="Filtrar anuncios" style={{ alignSelf: "flex-start" }}>
        {(["todos", "borrador", "programado", "publicado"] as const).map((f) => (
          <button key={f} role="tab" aria-selected={filtro === f} onClick={() => setFiltro(f)} style={{ textTransform: "capitalize" }}>{f}</button>
        ))}
      </div>
      {anuncios && !visibles.length ? (
        <div className="empty">
          {anuncios.length ? "No hay anuncios con ese estado." : "Aún no tienes anuncios."}
          {!anuncios.length && <Link to="/crear" className="btn primary">Crear el primero</Link>}
        </div>
      ) : (
        <div className="grid-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
          {visibles.map((a) => <TarjetaAnuncio key={a.id} anuncio={a} />)}
        </div>
      )}
    </>
  );
}

const CAMBIOS_RAPIDOS = ["Haz el texto más grande", "Prueba otra composición", "Fondo más claro", "Quita la dirección"];

export function DetalleAnuncio() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const lote = useMemo(() => (params.get("lote") || "").split(",").filter(Boolean), [params]);

  const [hermanos, setHermanos] = useState<Anuncio[]>([]);
  const [anuncio, setAnuncio] = useState<Anuncio | null>(null);
  const [version, setVersion] = useState(0); // fuerza recargar la imagen tras un cambio
  const [caption, setCaption] = useState("");
  const [instruccion, setInstruccion] = useState("");
  const [trabajando, setTrabajando] = useState("");
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    setError("");
    api<{ anuncio: Anuncio }>(`/anuncios/${id}`)
      .then((r) => {
        setAnuncio(r.anuncio);
        setCaption(r.anuncio.caption ?? "");
      })
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (lote.length < 2) return setHermanos([]);
    Promise.all(lote.map((x) => api<{ anuncio: Anuncio }>(`/anuncios/${x}`).then((r) => r.anuncio)))
      .then(setHermanos)
      .catch(() => setHermanos([]));
  }, [lote]);

  if (error && !anuncio) return <div className="alert" role="alert">{error}</div>;
  if (!anuncio) return <div className="muted">Cargando anuncio…</div>;

  const top = anuncio.frases.filter((f) => f.estado === "top");
  const rev = anuncio.revision;

  async function ejecutar<T>(etiqueta: string, fn: () => Promise<T>, exito?: string) {
    setTrabajando(etiqueta);
    setError("");
    setAviso("");
    try {
      const r = await fn();
      if (exito) setAviso(exito);
      return r;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTrabajando("");
    }
  }

  async function revisar(instr: string, frase?: string) {
    const r = await ejecutar("cambio", () =>
      api<{ anuncio: Anuncio }>(`/anuncios/${anuncio!.id}/revisar`, { method: "POST", json: { instruccion: instr, frase } }),
    );
    if (r) {
      setAnuncio(r.anuncio);
      setVersion((v) => v + 1);
      setInstruccion("");
    }
  }

  async function guardar(cambios: Partial<Pick<Anuncio, "estado" | "caption">>, exito: string) {
    const r = await ejecutar("guardar", () => api<{ anuncio: Anuncio }>(`/anuncios/${anuncio!.id}`, { method: "PATCH", json: cambios }), exito);
    if (r) setAnuncio(r.anuncio);
  }

  async function eliminar() {
    if (!confirm("¿Eliminar este anuncio? No se puede deshacer.")) return;
    const r = await ejecutar("eliminar", () => api(`/anuncios/${anuncio!.id}`, { method: "DELETE" }));
    if (r) navigate("/anuncios");
  }

  return (
    <>
      <header className="page-head">
        <div>
          <Link to="/anuncios" className="small" style={{ fontWeight: 600 }}>← Mis anuncios</Link>
          <h1 className="title">{lote.length ? "Tu anuncio está listo" : anuncio.producto_nombre}</h1>
          <span className="small muted">{anuncio.producto_nombre} · {nombreFormato(anuncio.formato)} · {anuncio.objetivo} · tono {anuncio.tono?.toLowerCase()}</span>
        </div>
        <div className="inline">
          <a className="btn" href={`/api/anuncios/${anuncio.id}/imagen?descargar=1`}><Icon name="download" size={16} /> Descargar</a>
          <label className="visually-hidden" htmlFor="estado">Estado</label>
          <select id="estado" className="select" style={{ width: "auto" }} value={anuncio.estado} onChange={(e) => guardar({ estado: e.target.value as EstadoAnuncio }, "Estado actualizado")}>
            <option value="borrador">Borrador</option>
            <option value="programado">Programado</option>
            <option value="publicado">Publicado</option>
          </select>
        </div>
      </header>

      {error && <div className="alert" role="alert">{error}</div>}
      {aviso && <div className="notice" role="status">{aviso}</div>}

      <div className="row">
        <section className="card" style={{ flex: "1.2 1 460px", minWidth: 0, alignItems: "center" }} aria-label="Vista previa">
          {hermanos.length > 1 && (
            <div className="segmented" role="tablist" aria-label="Formato" style={{ alignSelf: "stretch" }}>
              {hermanos.map((h) => (
                <button key={h.id} role="tab" aria-selected={h.id === anuncio.id} onClick={() => navigate(`/anuncios/${h.id}?lote=${lote.join(",")}`, { replace: true })}>
                  {nombreFormato(h.formato)}
                </button>
              ))}
            </div>
          )}
          <div className="ad-preview" style={{ position: "relative", maxWidth: anuncio.formato === "post" ? 480 : 360 }}>
            <img src={`/api/anuncios/${anuncio.id}/imagen?v=${version}`} alt={`Anuncio: ${anuncio.texto ?? ""}`} />
            {trabajando === "cambio" && (
              <div style={{ position: "absolute", inset: 0, background: "rgba(255,255,255,.7)", display: "grid", placeItems: "center" }}>
                <span className="inline"><span className="spinner" /> Aplicando cambio…</span>
              </div>
            )}
          </div>
          {rev && (
            <div className="inline" style={{ justifyContent: "center" }}>
              <span className={`chip ${rev.legibilidad >= 7 ? "ok" : "warn"}`}>Legibilidad {rev.legibilidad.toFixed(1)}</span>
              <span className={`chip ${rev.texto_correcto ? "ok" : "warn"}`}>{rev.texto_correcto ? "Texto sin errores" : "Revisa el texto"}</span>
              <span className={`chip ${rev.producto_fiel ? "ok" : "warn"}`}>{rev.producto_fiel ? "Fiel a tu foto" : "Se alejó de tu foto"}</span>
              <span className={`chip ${rev.usa_marca ? "ok" : "warn"}`}>{rev.usa_marca ? "Colores de tu marca" : "Colores fuera de marca"}</span>
            </div>
          )}
          {rev && rev.problemas.length > 0 && (
            <p className="xs muted" style={{ margin: 0, textAlign: "center" }}>El revisor notó: {rev.problemas.join("; ")}</p>
          )}
        </section>

        <div className="col-side" style={{ flex: "1 1 380px" }}>
          {top.length > 0 && (
            <section className="card" style={{ gap: 12 }}>
              <h2 className="h3">Frases finalistas</h2>
              {top.map((f) => {
                const actual = f.texto === anuncio.texto;
                return (
                  <div key={f.texto} className={`phrase ${actual ? "top" : ""}`}>
                    <div className="between" style={{ alignItems: "flex-start" }}>
                      <span style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.4 }}>{f.texto}</span>
                      <span className="score">{f.total.toFixed(1)}</span>
                    </div>
                    {actual ? (
                      <span className="xs" style={{ color: "var(--accent-ink)", fontWeight: 600 }}>En uso</span>
                    ) : (
                      <button className="btn ghost sm" style={{ alignSelf: "flex-start", padding: 0 }} disabled={!!trabajando} onClick={() => revisar("Reemplaza el texto principal por la nueva frase, mismo estilo.", f.texto)}>
                        Usar esta frase (1 cambio)
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          <section className="card" style={{ gap: 10 }}>
            <label htmlFor="cambio" className="h3">Pide un cambio</label>
            <form className="inline" style={{ flexWrap: "nowrap" }} onSubmit={(e) => { e.preventDefault(); if (instruccion.trim()) revisar(instruccion.trim()); }}>
              <input id="cambio" className="input" maxLength={500} value={instruccion} onChange={(e) => setInstruccion(e.target.value)} placeholder="Ej. pon el texto más grande y agrega hielo" />
              <button className="btn dark" disabled={!!trabajando || !instruccion.trim()}>Aplicar</button>
            </form>
            <div className="inline" style={{ gap: 6 }}>
              {CAMBIOS_RAPIDOS.map((c) => (
                <button key={c} className="btn sm" style={{ borderRadius: 99 }} disabled={!!trabajando} onClick={() => revisar(c)}>{c}</button>
              ))}
            </div>
          </section>

          <section className="card" style={{ gap: 10 }}>
            <div className="between">
              <label htmlFor="caption" className="h3">Texto de la publicación</label>
              <button className="btn ghost sm" onClick={() => navigator.clipboard.writeText(caption).then(() => setAviso("Texto copiado"))}>
                <Icon name="copy" size={15} /> Copiar
              </button>
            </div>
            <textarea id="caption" className="textarea" style={{ minHeight: 130 }} maxLength={2200} value={caption} onChange={(e) => setCaption(e.target.value)} />
            {caption !== (anuncio.caption ?? "") && (
              <button className="btn sm primary" style={{ alignSelf: "flex-start" }} disabled={!!trabajando} onClick={() => guardar({ caption }, "Texto guardado")}>Guardar texto</button>
            )}
          </section>

          <PublicarEnRedes
            anuncio={anuncio}
            caption={caption}
            onCambio={() => api<{ anuncio: Anuncio }>(`/anuncios/${anuncio.id}`).then((r) => setAnuncio(r.anuncio)).catch(() => {})}
          />

          <button className="btn danger" style={{ alignSelf: "flex-start" }} disabled={!!trabajando} onClick={eliminar}>
            <Icon name="trash" size={16} /> Eliminar anuncio
          </button>
        </div>
      </div>
    </>
  );
}
