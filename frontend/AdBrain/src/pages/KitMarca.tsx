import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import type { Empresa } from "../api";
import { useNegocio } from "../auth/NegocioContext";
import { Icon } from "../components/Icon";

const TIPOGRAFIAS = [
  { id: "moderna", label: "Moderna", font: "'Space Grotesk'" },
  { id: "clasica", label: "Clásica", font: "Fraunces, serif" },
  { id: "limpia", label: "Limpia", font: "Inter" },
] as const;

const EJES = [
  { id: "cercania", izq: "Formal", der: "Cercano" },
  { id: "humor", izq: "Serio", der: "Divertido" },
  { id: "premium", izq: "Accesible", der: "Premium" },
] as const;

type Form = Omit<Empresa, "id" | "tiene_logo">;

export default function KitMarca() {
  const { empresa, recargar, empresas, elegir } = useNegocio();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form | null>(null);
  const [logoVersion, setLogoVersion] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (!empresa) return;
    setForm({
      nombre: empresa.nombre,
      giro: empresa.giro,
      descripcion: empresa.descripcion,
      telefono: empresa.telefono,
      direccion: empresa.direccion,
      instagram: empresa.instagram,
      colores: empresa.colores,
      tipografia: empresa.tipografia,
      voz: empresa.voz,
      palabras_si: empresa.palabras_si,
      palabras_no: empresa.palabras_no,
    });
  }, [empresa]);

  if (!empresa || !form) return null;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError("");
    setAviso("");
    try {
      await api(`/empresas/${empresa!.id}`, { method: "PUT", json: form });
      await recargar();
      setAviso("Kit de marca guardado. Los próximos anuncios lo usarán.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  async function subirLogo(file: File | undefined) {
    if (!file) return;
    const fd = new FormData();
    fd.append("logo", file);
    try {
      await api(`/empresas/${empresa!.id}/logo`, { method: "PUT", body: fd });
      setLogoVersion((v) => v + 1);
      await recargar();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function quitarLogo() {
    try {
      await api(`/empresas/${empresa!.id}/logo`, { method: "DELETE" });
      await recargar();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function eliminarNegocio() {
    if (!confirm(`¿Eliminar "${empresa!.nombre}" con todos sus productos y anuncios? No se puede deshacer.`)) return;
    try {
      await api(`/empresas/${empresa!.id}`, { method: "DELETE" });
      const restantes = await recargar();
      if (restantes[0]) elegir(restantes[0].id);
      navigate(restantes.length ? "/inicio" : "/negocio/nuevo");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const fondo = form.colores[0] ?? "#3B2A20";
  const acento = form.colores[3] ?? form.colores[1] ?? "#F2C14E";
  const tipo = TIPOGRAFIAS.find((t) => t.id === form.tipografia) ?? TIPOGRAFIAS[0];

  return (
    <form onSubmit={guardar} className="stack" style={{ gap: 24 }}>
      <header className="page-head">
        <div>
          <span className="eyebrow">{empresa.nombre}</span>
          <h1 className="title">Kit de marca</h1>
          <p className="lead">Los agentes usan esto en cada anuncio, para que todo se vea y suene como tu negocio.</p>
        </div>
        <button className="btn primary" disabled={guardando}>{guardando ? "Guardando…" : "Guardar cambios"}</button>
      </header>

      {error && <div className="alert" role="alert">{error}</div>}
      {aviso && <div className="notice" role="status">{aviso}</div>}

      <div className="row">
        <div className="col-main" style={{ flex: "2 1 520px" }}>
          <section className="card">
            <h2 className="h3">Tu negocio</h2>
            <div className="row" style={{ gap: 14 }}>
              <div className="field" style={{ flex: "1 1 240px" }}>
                <label htmlFor="k-nombre">Nombre</label>
                <input id="k-nombre" className="input" required maxLength={200} value={form.nombre} onChange={(e) => set("nombre", e.target.value)} />
              </div>
              <div className="field" style={{ flex: "1 1 200px" }}>
                <label htmlFor="k-giro">Giro</label>
                <input id="k-giro" className="input" required maxLength={150} value={form.giro} onChange={(e) => set("giro", e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="k-desc">Descripción</label>
              <textarea id="k-desc" className="textarea" maxLength={500} value={form.descripcion} onChange={(e) => set("descripcion", e.target.value)} />
            </div>
          </section>

          <section className="card" style={{ flexDirection: "row", flexWrap: "wrap", gap: 24 }}>
            <div className="stack" style={{ flex: "0 0 auto" }}>
              <h2 className="h3">Logo</h2>
              <label className="thumb square" style={{ width: 140, borderRadius: 12, border: "1px dashed #c9c9c2", cursor: "pointer", overflow: "hidden" }}>
                {empresa.tiene_logo ? (
                  <img src={`/api/empresas/${empresa.id}/logo?v=${logoVersion}`} alt="Logo actual" style={{ objectFit: "contain", padding: 8 }} />
                ) : (
                  <span className="small">Subir logo</span>
                )}
                <input type="file" accept="image/*" className="visually-hidden" onChange={(e) => subirLogo(e.target.files?.[0])} />
              </label>
              {empresa.tiene_logo && <button type="button" className="btn ghost sm" onClick={quitarLogo}>Quitar logo</button>}
            </div>
            <div className="stack" style={{ flex: "1 1 260px" }}>
              <h2 className="h3">Colores</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: 10 }}>
                {form.colores.map((c, i) => (
                  <div key={i} className="swatch">
                    <input type="color" aria-label={`Color ${i + 1}`} value={c} onChange={(e) => set("colores", form.colores.map((x, j) => (j === i ? e.target.value.toUpperCase() : x)))} />
                    <div className="swatch-foot">
                      <span>{c}</span>
                      <button type="button" className="btn ghost sm" style={{ minHeight: 28, padding: 0 }} aria-label={`Quitar ${c}`} onClick={() => set("colores", form.colores.filter((_, j) => j !== i))}>
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  </div>
                ))}
                {form.colores.length < 6 && (
                  <button type="button" className="btn" style={{ minHeight: 96, borderStyle: "dashed" }} onClick={() => set("colores", [...form.colores, "#4338CA"])}>+ Color</button>
                )}
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="h3">Estilo de letra</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
              {TIPOGRAFIAS.map((t) => (
                <button type="button" key={t.id} className="option" aria-pressed={form.tipografia === t.id} onClick={() => set("tipografia", t.id)}>
                  <span style={{ fontFamily: t.font, fontSize: 26, fontWeight: 700 }}>Aa</span>
                  <span className="small" style={{ fontWeight: 600 }}>{t.label}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="card" style={{ gap: 16 }}>
            <h2 className="h3">Voz de la marca</h2>
            {EJES.map((eje) => (
              <div key={eje.id} className="stack" style={{ gap: 6 }}>
                <div className="between small" style={{ color: "var(--ink-2)" }}><span>{eje.izq}</span><span>{eje.der}</span></div>
                <input type="range" min={0} max={100} aria-label={`De ${eje.izq.toLowerCase()} a ${eje.der.toLowerCase()}`} value={form.voz[eje.id]} onChange={(e) => set("voz", { ...form.voz, [eje.id]: Number(e.target.value) })} />
              </div>
            ))}
            <div className="row" style={{ gap: 16 }}>
              <ListaPalabras titulo="Palabras que sí usamos" tipo="ok" valores={form.palabras_si} onChange={(v) => set("palabras_si", v)} />
              <ListaPalabras titulo="Palabras a evitar" tipo="warn" valores={form.palabras_no} onChange={(v) => set("palabras_no", v)} />
            </div>
          </section>

          <section className="card">
            <h2 className="h3">Datos de contacto para los anuncios</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <div className="field"><label htmlFor="k-dir">Dirección corta</label><input id="k-dir" className="input" maxLength={300} value={form.direccion ?? ""} onChange={(e) => set("direccion", e.target.value)} /></div>
              <div className="field"><label htmlFor="k-tel">WhatsApp</label><input id="k-tel" className="input" type="tel" maxLength={30} value={form.telefono ?? ""} onChange={(e) => set("telefono", e.target.value)} /></div>
              <div className="field"><label htmlFor="k-ig">Instagram</label><input id="k-ig" className="input" maxLength={100} value={form.instagram ?? ""} onChange={(e) => set("instagram", e.target.value)} placeholder="@tunegocio" /></div>
            </div>
          </section>

          <section className="card" style={{ borderColor: "#f1c4c4" }}>
            <h2 className="h3">Zona de peligro</h2>
            <p className="small muted" style={{ margin: 0 }}>
              Elimina este negocio con todos sus productos y anuncios.{empresas.length === 1 && " Tendrás que registrar otro negocio para seguir."}
            </p>
            <button type="button" className="btn danger" style={{ alignSelf: "flex-start" }} onClick={eliminarNegocio}>Eliminar negocio</button>
          </section>
        </div>

        <aside className="col-side" style={{ position: "sticky", top: 24 }}>
          <h2 className="h2" style={{ fontSize: 18 }}>Así se verán tus anuncios</h2>
          <div style={{ aspectRatio: "1 / 1", background: fondo, borderRadius: 14, padding: 26, display: "flex", flexDirection: "column", justifyContent: "space-between", color: contraste(fondo) }}>
            <div className="between">
              <span style={{ fontFamily: tipo.font, fontWeight: 700, fontSize: 15, letterSpacing: ".04em", textTransform: "uppercase" }}>{form.nombre}</span>
              <span style={{ width: 14, height: 14, borderRadius: 99, background: acento }} />
            </div>
            <span style={{ fontFamily: tipo.font, fontSize: 32, lineHeight: 1.08, fontWeight: 700 }}>Tu frase ganadora aparecerá aquí.</span>
            <div className="between xs" style={{ opacity: 0.85 }}>
              <span>{form.direccion}</span>
              <span>{form.instagram}</span>
            </div>
          </div>
          <p className="small muted" style={{ margin: 0, lineHeight: 1.5 }}>Vista aproximada con tu primer color, tu letra y tus datos. La imagen real la diseñan los agentes.</p>
        </aside>
      </div>
    </form>
  );
}

function ListaPalabras({ titulo, tipo, valores, onChange }: { titulo: string; tipo: "ok" | "warn"; valores: string[]; onChange: (v: string[]) => void }) {
  const [nueva, setNueva] = useState("");
  const id = `palabras-${tipo}`;
  function agregar() {
    const t = nueva.trim();
    if (t && !valores.includes(t) && valores.length < 20) onChange([...valores, t]);
    setNueva("");
  }
  return (
    <div className="stack" style={{ flex: "1 1 220px", gap: 8 }}>
      <label htmlFor={id} className="label">{titulo}</label>
      <div className="inline" style={{ gap: 6 }}>
        {valores.map((v) => (
          <span key={v} className={`chip ${tipo}`}>{v}<button type="button" aria-label={`Quitar ${v}`} onClick={() => onChange(valores.filter((x) => x !== v))}>×</button></span>
        ))}
      </div>
      <input id={id} className="input" maxLength={40} value={nueva} placeholder="Escribe y presiona Enter" onChange={(e) => setNueva(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregar(); } }} onBlur={agregar} />
    </div>
  );
}

function contraste(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? "#17181C" : "#FFFFFF";
}
