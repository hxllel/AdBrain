import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useDropzone } from "react-dropzone";
import { anunciable, api, precioOferta, tipoInfo, TIPOS } from "../api";
import type { Producto, TipoOferta } from "../api";
import { useNegocio } from "../auth/NegocioContext";
import { Icon } from "../components/Icon";

type Filtro = "todos" | "con" | "sin";

export default function Productos() {
  const { empresa } = useNegocio();
  const [params, setParams] = useSearchParams();
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [orden, setOrden] = useState("recientes");
  const [tipoFiltro, setTipoFiltro] = useState<TipoOferta | "">("");
  const [editando, setEditando] = useState<Producto | "nuevo" | null>(params.get("nuevo") ? "nuevo" : null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    if (!empresa) return;
    try {
      const r = await api<{ productos: Producto[] }>(`/empresas/${empresa.id}/productos`);
      setProductos(r.productos);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [empresa]);

  useEffect(() => {
    if (!empresa) return;
    api<{ productos: Producto[] }>(`/empresas/${empresa.id}/productos`)
      .then((r) => setProductos(r.productos))
      .catch((e) => setError(e.message));
  }, [empresa]);

  const visibles = useMemo(() => {
    let lista = [...(productos ?? [])];
    if (tipoFiltro) lista = lista.filter((p) => p.tipo === tipoFiltro);
    if (filtro === "con") lista = lista.filter((p) => p.total_anuncios);
    if (filtro === "sin") lista = lista.filter((p) => !p.total_anuncios);
    if (orden === "nombre") lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
    if (orden === "precio") lista.sort((a, b) => (a.precio ?? -1) - (b.precio ?? -1));
    return lista;
  }, [productos, filtro, orden, tipoFiltro]);
  const tiposUsados = TIPOS.filter((t) => productos?.some((p) => p.tipo === t.id));

  async function eliminar(p: Producto) {
    if (!confirm(`¿Eliminar "${p.nombre}"? También se borrarán sus fotos y anuncios.`)) return;
    try {
      await api(`/productos/${p.id}`, { method: "DELETE" });
      cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function cerrarPanel() {
    setEditando(null);
    if (params.get("nuevo")) setParams({}, { replace: true });
  }

  if (!empresa) return null;
  const con = productos?.filter((p) => p.total_anuncios).length ?? 0;
  const total = productos?.length ?? 0;

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow">{empresa.nombre}</span>
          <h1 className="title">Catálogo</h1>
          <p className="lead">Todo lo que quieres anunciar: productos, servicios, suscripciones, cursos, eventos o tu comunidad.</p>
        </div>
        <button className="btn primary" onClick={() => setEditando("nuevo")}>
          <Icon name="plus" /> Agregar
        </button>
      </header>

      {error && <div className="alert" role="alert">{error}</div>}

      <div className="between" style={{ flexWrap: "wrap" }}>
        <div className="segmented" role="tablist" aria-label="Filtrar productos">
          {([["todos", `Todos · ${total}`], ["con", `Con anuncios · ${con}`], ["sin", `Sin anuncios · ${total - con}`]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={filtro === id} onClick={() => setFiltro(id)}>{label}</button>
          ))}
        </div>
        <div className="inline">
        {tiposUsados.length > 1 && (
          <label className="inline small muted">
            Tipo
            <select className="select" style={{ width: "auto" }} value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value as TipoOferta | "")}>
              <option value="">Todos</option>
              {tiposUsados.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
        )}
        <label className="inline small muted">
          Ordenar
          <select className="select" style={{ width: "auto" }} value={orden} onChange={(e) => setOrden(e.target.value)}>
            <option value="recientes">Más recientes</option>
            <option value="nombre">Nombre</option>
            <option value="precio">Precio</option>
          </select>
        </label>
        </div>
      </div>

      {productos && !productos.length ? (
        <div className="empty">
          Agrega lo primero que quieras anunciar: un producto con sus fotos, un curso, una suscripción, tu comunidad…
          <button className="btn primary" onClick={() => setEditando("nuevo")}>Agregar</button>
        </div>
      ) : (
        <div className="grid-cards">
          {visibles.map((p) => (
            <article key={p.id} className="card tight">
              <div className="thumb">
                {p.imagenes[0] ? <img src={`/api/imagenes/${p.imagenes[0].id}`} alt="" loading="lazy" /> : <Icon name="image" size={36} stroke={1.5} />}
                <span className="tag inline" style={{ gap: 6 }}>
                  <span className="badge" style={{ background: "#fff", color: "var(--ink)" }}>{tipoInfo(p.tipo).label}</span>
                  <span className="badge" style={{ background: "#fff", color: "var(--ink)" }}>
                    {p.imagenes.length ? `${p.imagenes.length} foto${p.imagenes.length > 1 ? "s" : ""}` : "Sin fotos"}
                  </span>
                </span>
              </div>
              <div className="stack" style={{ padding: 14, gap: 10 }}>
                <div className="between" style={{ alignItems: "flex-start" }}>
                  <span style={{ fontWeight: 600 }}>{p.nombre}</span>
                  <span className="muted" style={{ whiteSpace: "nowrap" }}>{precioOferta(p)}</span>
                </div>
                <span className="small muted">
                  {p.total_anuncios ? `${p.total_anuncios} anuncio${p.total_anuncios > 1 ? "s" : ""}` : "Sin anuncios todavía"}
                </span>
                <div className="inline" style={{ flexWrap: "nowrap" }}>
                  {anunciable(p) ? (
                    <Link to={`/crear?producto=${p.id}`} className="btn sm" style={{ flex: 1, background: "var(--accent-soft)", color: "var(--accent-ink)", borderColor: "transparent" }}>Crear anuncio</Link>
                  ) : (
                    <button className="btn sm" style={{ flex: 1 }} onClick={() => setEditando(p)}>Agregar fotos</button>
                  )}
                  <button className="btn icon-btn" aria-label={`Editar ${p.nombre}`} onClick={() => setEditando(p)}><Icon name="edit" size={16} /></button>
                  <button className="btn icon-btn" aria-label={`Eliminar ${p.nombre}`} onClick={() => eliminar(p)}><Icon name="trash" size={16} /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editando && (
        <PanelProducto
          empresaId={empresa.id}
          producto={editando === "nuevo" ? null : editando}
          onClose={cerrarPanel}
          onSaved={() => {
            cerrarPanel();
            cargar();
          }}
        />
      )}
    </>
  );
}

function PanelProducto({
  empresaId,
  producto,
  onClose,
  onSaved,
}: {
  empresaId: string;
  producto: Producto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const navigate = useNavigate();
  const [tipo, setTipo] = useState<TipoOferta>(producto?.tipo ?? "producto");
  const [nombre, setNombre] = useState(producto?.nombre ?? "");
  const [precioTxt, setPrecioTxt] = useState(producto?.precio != null ? String(producto.precio) : "");
  const [detalles, setDetalles] = useState<Record<string, string>>(producto?.detalles ?? {});
  const [enlace, setEnlace] = useState(producto?.enlace ?? "");
  const [descripcion, setDescripcion] = useState(producto?.descripcion ?? "");
  const [atributos, setAtributos] = useState<string[]>(producto?.atributos ?? []);
  const [nuevoAtributo, setNuevoAtributo] = useState("");
  const [existentes, setExistentes] = useState(producto?.imagenes ?? []);
  const [archivos, setArchivos] = useState<{ file: File; url: string }[]>([]);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [mejorando, setMejorando] = useState(false);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { "image/*": [] },
    maxFiles: 10,
    maxSize: 10 * 1024 * 1024,
    onDrop: (ok, rechazados) => {
      setArchivos((a) => [...a, ...ok.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, 10));
      if (rechazados.length) setError("Algunas imágenes no se aceptaron (máximo 10 MB cada una).");
    },
  });

  // Liberar las vistas previas al cerrar el panel
  const urls = useRef<string[]>([]);
  useEffect(() => {
    urls.current = archivos.map((a) => a.url);
  }, [archivos]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function mejorar() {
    if (!nombre.trim()) return setError("Escribe primero el nombre");
    setMejorando(true);
    setError("");
    try {
      const r = await api<{ descripcion: string; atributos: string[] }>("/ia/mejorar-descripcion", {
        method: "POST",
        json: { empresa_id: empresaId, nombre, descripcion, tipo },
      });
      setDescripcion(r.descripcion);
      setAtributos((a) => [...new Set([...a, ...r.atributos])].slice(0, 12));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMejorando(false);
    }
  }

  async function quitarExistente(id: string) {
    if (!confirm("¿Eliminar esta foto?")) return;
    try {
      await api(`/imagenes/${id}`, { method: "DELETE" });
      setExistentes((x) => x.filter((i) => i.id !== id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function agregarAtributo() {
    const t = nuevoAtributo.trim();
    if (t && !atributos.includes(t)) setAtributos([...atributos, t].slice(0, 12));
    setNuevoAtributo("");
  }

  async function guardar(e: { preventDefault(): void }, crearAnuncio = false) {
    e.preventDefault();
    setError("");
    setGuardando(true);
    const fd = new FormData();
    const camposTipo = new Set(info.campos.map((c) => c.clave));
    fd.append("tipo", tipo);
    fd.append("nombre", nombre);
    fd.append("precio", precioTxt.replace(/[^0-9.]/g, ""));
    fd.append("detalles", JSON.stringify(Object.fromEntries(Object.entries(detalles).filter(([k, v]) => camposTipo.has(k) && v.trim()))));
    fd.append("enlace", enlace.trim());
    fd.append("descripcion", descripcion);
    fd.append("atributos", JSON.stringify(atributos));
    archivos.forEach((a) => fd.append("imagenes", a.file));
    try {
      const r = producto
        ? await api<{ producto: Producto }>(`/productos/${producto.id}`, { method: "PUT", body: fd })
        : await api<{ producto: Producto }>(`/empresas/${empresaId}/productos`, { method: "POST", body: fd });
      if (crearAnuncio) navigate(`/crear?producto=${r.producto.id}`);
      else onSaved();
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  const tieneFotos = existentes.length + archivos.length > 0;
  const info = tipoInfo(tipo);

  return (
    <div className="panel-overlay" onClick={onClose}>
      <form className="panel" role="dialog" aria-modal="true" aria-labelledby="panel-titulo" onClick={(e) => e.stopPropagation()} onSubmit={guardar}>
        <div className="between">
          <h2 id="panel-titulo" className="h2">{producto ? `Editar: ${info.label.toLowerCase()}` : "Agregar al catálogo"}</h2>
          <button type="button" className="btn icon-btn" aria-label="Cerrar" onClick={onClose}><Icon name="close" size={16} /></button>
        </div>
        {error && <div className="alert" role="alert">{error}</div>}

        <div className="field">
          <span className="label">¿Qué quieres anunciar?</span>
          <div className="inline" role="group" aria-label="Tipo de oferta">
            {TIPOS.map((t) => (
              <button key={t.id} type="button" className="pill" style={{ minHeight: 34, fontSize: 13 }} aria-pressed={tipo === t.id} title={t.ayuda} onClick={() => setTipo(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <span className="xs muted">{info.ayuda}</span>
        </div>

        <div {...getRootProps({ className: `dropzone ${isDragActive ? "drag" : ""}` })}>
          <input {...getInputProps()} aria-label="Fotos del producto" />
          <span style={{ color: "var(--accent)" }}><Icon name="upload" size={28} /></span>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Arrastra fotos o haz clic para elegir</span>
          <span className="xs muted">
            {info.fotoRequerida
              ? "Hasta 10 imágenes · la primera es la que más usan los agentes"
              : "Opcional · sin fotos, los agentes crean la imagen desde cero"}
          </span>
        </div>
        {tieneFotos && (
          <div className="mini-thumbs">
            {existentes.map((i) => (
              <div key={i.id} className="mini-thumb">
                <img src={`/api/imagenes/${i.id}`} alt={i.nombre} />
                <button type="button" aria-label="Eliminar foto" onClick={() => quitarExistente(i.id)}>×</button>
              </div>
            ))}
            {archivos.map((a, idx) => (
              <div key={a.url} className="mini-thumb">
                <img src={a.url} alt={a.file.name} />
                <button type="button" aria-label="Quitar foto" onClick={() => setArchivos(archivos.filter((_, j) => j !== idx))}>×</button>
              </div>
            ))}
          </div>
        )}

        <div className="field">
          <label htmlFor="p-nombre">Nombre</label>
          <input id="p-nombre" className="input" required maxLength={200} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="p-precio">
            Precio (MXN) {!info.fotoRequerida && <span className="muted" style={{ fontWeight: 400 }}>· vacío si no aplica, 0 = gratis</span>}
          </label>
          <input id="p-precio" className="input" required={tipo === "producto"} inputMode="decimal" value={precioTxt} onChange={(e) => setPrecioTxt(e.target.value)} placeholder="0.00" />
        </div>
        {info.campos.map((c) => (
          <div className="field" key={`${tipo}-${c.clave}`}>
            <label htmlFor={`p-d-${c.clave}`}>{c.clave}</label>
            {c.opciones ? (
              <select id={`p-d-${c.clave}`} className="select" value={detalles[c.clave] ?? ""} onChange={(e) => setDetalles({ ...detalles, [c.clave]: e.target.value })}>
                <option value="">Elige…</option>
                {c.opciones.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <input id={`p-d-${c.clave}`} className="input" maxLength={200} placeholder={c.placeholder} value={detalles[c.clave] ?? ""} onChange={(e) => setDetalles({ ...detalles, [c.clave]: e.target.value })} />
            )}
          </div>
        ))}
        <div className="field">
          <label htmlFor="p-enlace">Enlace <span className="muted" style={{ fontWeight: 400 }}>· opcional: dónde comprar, inscribirse o unirse</span></label>
          <input id="p-enlace" className="input" type="url" maxLength={500} placeholder="https://" value={enlace} onChange={(e) => setEnlace(e.target.value)} />
        </div>
        <div className="field">
          <div className="between">
            <label htmlFor="p-desc">Descripción</label>
            <button type="button" className="btn ghost sm" onClick={mejorar} disabled={mejorando}>
              {mejorando ? <span className="spinner" /> : <Icon name="sparkles" size={16} />} Mejorar con IA
            </button>
          </div>
          <textarea id="p-desc" className="textarea" maxLength={2000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="¿Qué es, qué incluye, qué lo hace especial?" />
        </div>
        <div className="field">
          <span className="label">Puntos clave <span className="muted" style={{ fontWeight: 400 }}>· los agentes los usarán</span></span>
          <div className="inline">
            {atributos.map((a) => (
              <span key={a} className="chip">{a}<button type="button" aria-label={`Quitar ${a}`} onClick={() => setAtributos(atributos.filter((x) => x !== a))}>×</button></span>
            ))}
          </div>
          <div className="inline" style={{ flexWrap: "nowrap" }}>
            <label htmlFor="p-attr" className="visually-hidden">Nuevo atributo</label>
            <input id="p-attr" className="input" value={nuevoAtributo} maxLength={60} placeholder="Ej. sin azúcar" onChange={(e) => setNuevoAtributo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarAtributo(); } }} />
            <button type="button" className="btn" onClick={agregarAtributo}>Añadir</button>
          </div>
        </div>

        <div className="inline" style={{ marginTop: "auto", flexWrap: "nowrap" }}>
          <button className="btn" style={{ flex: 1 }} disabled={guardando}>Guardar</button>
          <button type="button" className="btn primary" style={{ flex: 1.4 }} disabled={guardando || (!!info.fotoRequerida && !tieneFotos)} onClick={(e) => guardar(e, true)}>
            Guardar y crear anuncio
          </button>
        </div>
      </form>
    </div>
  );
}
