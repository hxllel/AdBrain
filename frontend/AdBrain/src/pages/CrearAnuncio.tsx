import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { anunciable, api, FORMATOS, precioOferta, streamPost, tipoInfo } from "../api";
import type { EventoPipeline, FraseEvaluada, Formato, Producto } from "../api";
import { useNegocio } from "../auth/NegocioContext";
import { Icon } from "../components/Icon";

const TONOS = ["Cercano", "Divertido", "Premium", "Directo"];

const AGENTES: { id: string; nombre: string; espera: string }[] = [
  { id: "analista", nombre: "Analista", espera: "Lee la descripción, los detalles y la foto (si hay)." },
  { id: "estratega", nombre: "Estratega", espera: "Arma el brief con tu objetivo y tu kit de marca." },
  { id: "copywriter", nombre: "Copywriter", espera: "Escribe frases con distintos ángulos." },
  { id: "critico", nombre: "Crítico de copy", espera: "Puntúa cada frase y pide reescrituras si hace falta." },
  { id: "director_arte", nombre: "Director de arte", espera: "Define composición, jerarquía y paleta por formato." },
  { id: "generador", nombre: "Generador de imagen", espera: "Crea la imagen a partir de tu foto o desde cero." },
  { id: "revisor", nombre: "Revisor visual", espera: "Revisa legibilidad, ortografía y fidelidad a tu foto." },
  { id: "community", nombre: "Community manager", espera: "Escribe el texto de la publicación." },
];

type EstadoAgente = { status: "espera" | "running" | "done"; resumen?: string };

export default function CrearAnuncio() {
  const { empresa } = useNegocio();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const productoId = params.get("producto");

  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [formatos, setFormatos] = useState<Formato[]>(["post"]);
  const [objetivo, setObjetivo] = useState("Vender");
  const [tono, setTono] = useState("Cercano");
  const [fotoId, setFotoId] = useState<string | null>(null);
  const [opciones, setOpciones] = useState({ direccion: true, telefono: true, precio: false, logo: true });
  const [promocion, setPromocion] = useState("");
  const [idea, setIdea] = useState("");
  const [error, setError] = useState("");

  const [generando, setGenerando] = useState(false);
  const [agentes, setAgentes] = useState<Record<string, EstadoAgente>>({});
  const [frases, setFrases] = useState<FraseEvaluada[]>([]);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!empresa) return;
    api<{ productos: Producto[] }>(`/empresas/${empresa.id}/productos`)
      .then((r) => setProductos(r.productos))
      .catch((e) => setError(e.message));
  }, [empresa]);

  useEffect(() => () => controller.current?.abort(), []);

  const producto = productos?.find((p) => p.id === productoId) ?? null;
  const fotoActual = fotoId ?? producto?.imagenes[0]?.id ?? null;
  const objetivos = tipoInfo(producto?.tipo).objetivos;
  // Al cambiar de oferta, el objetivo pasa al primero de su tipo
  const objetivoActual = objetivos.includes(objetivo) ? objetivo : objetivos[0];

  if (!empresa) return null;

  function alternarFormato(f: Formato) {
    setFormatos((xs) => (xs.includes(f) ? xs.filter((x) => x !== f) : [...xs, f]));
  }

  async function generar() {
    if (!producto) return;
    setError("");
    setGenerando(true);
    setAgentes({});
    setFrases([]);
    controller.current = new AbortController();
    let terminado = false;
    try {
      await streamPost(
        `/productos/${producto.id}/generar`,
        { formatos, objetivo: objetivoActual, tono, foto_id: fotoActual, opciones, promocion, idea },
        (ev: EventoPipeline) => {
          if (ev.type === "node") {
            setAgentes((a) => ({ ...a, [ev.node]: { status: ev.status, resumen: ev.resumen ?? a[ev.node]?.resumen } }));
            if (ev.node === "critico" && ev.status === "done" && ev.data?.frases) setFrases(ev.data.frases as FraseEvaluada[]);
          } else if (ev.type === "done") {
            terminado = true;
            const ids = ev.anuncios.map((a) => a.id);
            navigate(`/anuncios/${ids[0]}?lote=${ids.join(",")}`);
          } else if (ev.type === "error") {
            setError(ev.message);
          }
        },
        controller.current.signal,
      );
      if (!terminado) setError((e) => e || "La generación se interrumpió. Inténtalo de nuevo.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setGenerando(false);
    }
  }

  function cancelar() {
    controller.current?.abort();
    setGenerando(false);
    setAgentes({});
  }

  const enProgreso = generando || Object.keys(agentes).length > 0;
  const paso = !producto ? 1 : enProgreso ? 3 : 2;

  return (
    <>
      <header className="stack" style={{ gap: 18 }}>
        <div className="stack" style={{ gap: 6 }}>
          <Link to="/inicio" className="small" style={{ fontWeight: 600 }}>← Volver al inicio</Link>
          <h1 className="title">{paso === 3 ? "Los agentes están creando tu anuncio" : "Crear anuncio"}</h1>
        </div>
        <ol className="steps" aria-label="Pasos">
          {["Qué anunciar", "Formato y estilo", "Los agentes generan", "Revisar y publicar"].map((t, i) => (
            <li key={t} className={i + 1 < paso ? "done" : i + 1 === paso ? "current" : ""} aria-current={i + 1 === paso ? "step" : undefined}>
              <span>{i + 1 < paso ? <Icon name="check" size={13} stroke={3} /> : i + 1}</span>
              {t}
            </li>
          ))}
        </ol>
      </header>

      {error && <div className="alert" role="alert">{error}</div>}

      {paso === 1 && <ElegirProducto productos={productos} onElegir={(id) => setParams({ producto: id })} />}

      {paso === 2 && producto && (
        <div className="row">
          <div className="col-main">
            <section className="card" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 18 }}>
              <div className="inline" style={{ gap: 14 }}>
                <div className="photo-pick" style={{ width: 56, height: 56, cursor: "default" }}>
                  {fotoActual ? <img src={`/api/imagenes/${fotoActual}`} alt="" /> : <span className="xs muted" style={{ display: "grid", placeItems: "center", height: "100%" }}>Sin foto</span>}
                </div>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="xs muted">{tipoInfo(producto.tipo).label}</span>
                  <span style={{ fontWeight: 600 }}>{producto.nombre} · {precioOferta(producto)}</span>
                </div>
              </div>
              <div className="inline">
                {producto.imagenes.length > 1 && <span className="small muted">Foto base</span>}
                {producto.imagenes.length > 1 &&
                  producto.imagenes.map((img, i) => (
                    <button key={img.id} className="photo-pick" aria-label={`Usar foto ${i + 1}`} aria-pressed={img.id === fotoActual} onClick={() => setFotoId(img.id)}>
                      <img src={`/api/imagenes/${img.id}`} alt="" />
                    </button>
                  ))}
                <button className="btn ghost" onClick={() => setParams({})}>Cambiar</button>
              </div>
            </section>

            <section className="card">
              <div className="stack" style={{ gap: 4 }}>
                <h2 className="h3">¿Dónde se publicará?</h2>
                <span className="small muted">Puedes elegir varios: se crea una versión por formato.</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                {FORMATOS.map((f) => (
                  <button key={f.id} className="option" aria-pressed={formatos.includes(f.id)} onClick={() => alternarFormato(f.id)}>
                    <span aria-hidden="true" style={{ width: f.ancho, height: 40, borderRadius: 4, border: "2px solid var(--ink-2)" }} />
                    <span className="stack" style={{ gap: 0 }}>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{f.label}</span>
                      <span className="xs muted">{f.ratio}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="card" style={{ gap: 18 }}>
              <div className="stack" style={{ gap: 10 }}>
                <h2 className="h3">Objetivo</h2>
                <div className="inline">
                  {objetivos.map((o) => <button key={o} className="pill" aria-pressed={objetivoActual === o} onClick={() => setObjetivo(o)}>{o}</button>)}
                </div>
              </div>
              <div className="stack" style={{ gap: 10 }}>
                <h2 className="h3">Tono <span className="small muted" style={{ fontWeight: 400 }}>· se combina con la voz de tu kit de marca</span></h2>
                <div className="inline">
                  {TONOS.map((t) => <button key={t} className="pill" aria-pressed={tono === t} onClick={() => setTono(t)}>{t}</button>)}
                </div>
              </div>
            </section>

            <section className="card">
              <h2 className="h3">Detalles opcionales</h2>
              <div className="inline" style={{ gap: "6px 24px" }}>
                <Check label="Incluir dirección" disabled={!empresa.direccion} value={opciones.direccion && !!empresa.direccion} onChange={(v) => setOpciones({ ...opciones, direccion: v })} />
                <Check label="Incluir WhatsApp" disabled={!empresa.telefono} value={opciones.telefono && !!empresa.telefono} onChange={(v) => setOpciones({ ...opciones, telefono: v })} />
                <Check label="Mostrar precio" value={opciones.precio} onChange={(v) => setOpciones({ ...opciones, precio: v })} />
                <Check label="Usar mi logo" disabled={!empresa.tiene_logo} value={opciones.logo && empresa.tiene_logo} onChange={(v) => setOpciones({ ...opciones, logo: v })} />
              </div>
              {(!empresa.direccion || !empresa.telefono || !empresa.tiene_logo) && (
                <span className="xs muted">Algunas opciones están desactivadas porque faltan datos en tu <Link to="/marca">kit de marca</Link>.</span>
              )}
              <div className="row" style={{ gap: 14 }}>
                <div className="field" style={{ flex: "1 1 220px" }}>
                  <label htmlFor="promo">Promoción</label>
                  <input id="promo" className="input" maxLength={120} value={promocion} onChange={(e) => setPromocion(e.target.value)} placeholder="Ej. 2x1 los martes" />
                </div>
                <div className="field" style={{ flex: "2 1 300px" }}>
                  <label htmlFor="idea">Idea de diseño</label>
                  <input id="idea" className="input" maxLength={400} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Ej. fondo azul oscuro, con hielo, estilo minimalista" />
                </div>
              </div>
            </section>
          </div>

          <aside className="col-side" style={{ flex: "1 1 300px" }}>
            <div className="card">
              <h2 className="h2" style={{ fontSize: 18 }}>Resumen</h2>
              <dl className="stack small" style={{ margin: 0, gap: 10 }}>
                <Dato k="Formatos" v={formatos.length ? formatos.map((f) => FORMATOS.find((x) => x.id === f)!.label).join(", ") : "Elige al menos uno"} />
                <Dato k="Objetivo" v={objetivoActual} />
                <Dato k="Tono" v={tono} />
                <Dato k="Frases a evaluar" v="8 o más, se eligen las 3 mejores" />
              </dl>
              <button className="btn primary block" style={{ minHeight: 48 }} disabled={!formatos.length} onClick={generar}>
                <Icon name="sparkles" /> Generar con agentes
              </button>
              <span className="xs muted" style={{ lineHeight: 1.5 }}>Tarda alrededor de 1 a 2 minutos. No cierres esta página mientras trabajan.</span>
            </div>
          </aside>
        </div>
      )}

      {paso === 3 && <Progreso agentes={agentes} frases={frases} generando={generando} onCancelar={cancelar} onReintentar={generar} />}
    </>
  );
}

function ElegirProducto({ productos, onElegir }: { productos: Producto[] | null; onElegir: (id: string) => void }) {
  if (!productos) return <div className="muted">Cargando productos…</div>;
  const conFotos = productos.filter(anunciable);
  if (!conFotos.length)
    return (
      <div className="empty">
        Agrega algo a tu catálogo para crear un anuncio (los productos necesitan al menos una foto).
        <Link to="/productos?nuevo=1" className="btn primary">Agregar al catálogo</Link>
      </div>
    );
  return (
    <section className="stack">
      <h2 className="h2">¿Qué quieres anunciar?</h2>
      <div className="grid-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))" }}>
        {conFotos.map((p) => (
          <button key={p.id} className="card tight" style={{ cursor: "pointer", textAlign: "left", padding: 0 }} onClick={() => onElegir(p.id)}>
            <div className="thumb">
              {p.imagenes[0] ? <img src={`/api/imagenes/${p.imagenes[0].id}`} alt="" /> : <span className="small">Sin foto · se crea desde cero</span>}
              <span className="tag badge" style={{ background: "#fff", color: "var(--ink)" }}>{tipoInfo(p.tipo).label}</span>
            </div>
            <div className="between" style={{ padding: "12px 14px", width: "100%" }}>
              <span style={{ fontWeight: 600 }}>{p.nombre}</span>
              <span className="small muted" style={{ whiteSpace: "nowrap" }}>{precioOferta(p)}</span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

function Progreso({
  agentes,
  frases,
  generando,
  onCancelar,
  onReintentar,
}: {
  agentes: Record<string, EstadoAgente>;
  frases: FraseEvaluada[];
  generando: boolean;
  onCancelar: () => void;
  onReintentar: () => void;
}) {
  const alcanzado = AGENTES.reduce((max, a, i) => (agentes[a.id] ? i : max), -1);
  const actual = AGENTES.find((a) => agentes[a.id]?.status === "running");
  const pct = Math.round(((alcanzado + (actual ? 0.5 : 1)) / AGENTES.length) * 100);

  return (
    <>
      <div className="card" style={{ gap: 10, padding: "18px 22px" }}>
        <div className="between small">
          <span style={{ fontWeight: 600 }}>
            {generando ? (actual ? `${actual.nombre} trabajando…` : "Conectando con los agentes…") : "Generación detenida"}
          </span>
          {generando ? (
            <button className="btn sm" onClick={onCancelar}>Cancelar</button>
          ) : (
            <button className="btn sm primary" onClick={onReintentar}>Reintentar</button>
          )}
        </div>
        <div className="bar" style={{ height: 8 }}><div style={{ width: `${Math.max(pct, 3)}%` }} /></div>
      </div>

      <div className="row">
        <section className="card" style={{ flex: "1 1 420px", gap: 0 }} aria-label="Agentes" aria-live="polite">
          <h2 className="h2" style={{ fontSize: 18, marginBottom: 16 }}>Equipo de agentes</h2>
          {AGENTES.map((a, i) => {
            const st = agentes[a.id]?.status ?? "espera";
            return (
              <div key={a.id} className="timeline-item">
                <div className="timeline-rail">
                  <span className={`timeline-dot ${st}`}>
                    {st === "done" ? <Icon name="check" size={14} stroke={3} /> : st === "running" ? <span className="pulse">•</span> : null}
                  </span>
                  {i < AGENTES.length - 1 && <span className={`timeline-line ${st === "done" ? "done" : ""}`} />}
                </div>
                <div className="timeline-body">
                  <div className="inline">
                    <span style={{ fontWeight: 600, color: st === "espera" ? "var(--muted)" : "var(--ink)" }}>{a.nombre}</span>
                    <span className={`badge ${st === "done" ? "publicado" : st === "running" ? "programado" : ""}`}>
                      {st === "done" ? "Listo" : st === "running" ? "Trabajando" : "En espera"}
                    </span>
                  </div>
                  <span className="small muted" style={{ lineHeight: 1.5 }}>{agentes[a.id]?.resumen ?? a.espera}</span>
                </div>
              </div>
            );
          })}
        </section>

        <section className="card" style={{ flex: "1.3 1 460px", minWidth: 0 }} aria-label="Frases evaluadas">
          <div className="between" style={{ flexWrap: "wrap" }}>
            <h2 className="h2" style={{ fontSize: 18 }}>Frases evaluadas por el crítico</h2>
            {frases.length > 0 && <span className="small muted">{frases.length} evaluadas</span>}
          </div>
          <div className="inline xs" style={{ gap: 6 }}>
            {["Gancho 30%", "Claridad 20%", "Tono de marca 20%", "Beneficio 15%", "Largo 15%"].map((c) => <span key={c} className="chip">{c}</span>)}
          </div>
          {!frases.length && <p className="small muted" style={{ margin: 0 }}>Las frases aparecerán aquí en cuanto el crítico las califique.</p>}
          {frases.slice(0, 8).map((f) => (
            <div key={f.texto} className={`phrase ${f.estado}`}>
              <div className="between" style={{ alignItems: "flex-start" }}>
                <span style={{ fontWeight: 600, lineHeight: 1.35 }}>{f.texto}</span>
                <span className="score">{f.total.toFixed(1)}</span>
              </div>
              <div className="bar" style={{ height: 5 }}><div style={{ width: `${f.total * 10}%` }} /></div>
              <span className="xs muted">{f.estado === "top" ? "Seleccionada · " : f.estado === "descartada" ? "Descartada · " : ""}{f.comentario}</span>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

function Check({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="check" style={{ opacity: disabled ? 0.5 : 1 }}>
      <input type="checkbox" checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

function Dato({ k, v }: { k: string; v: string }) {
  return (
    <div className="between" style={{ alignItems: "flex-start" }}>
      <dt className="muted">{k}</dt>
      <dd style={{ margin: 0, fontWeight: 600, textAlign: "right" }}>{v}</dd>
    </div>
  );
}
