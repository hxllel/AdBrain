import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { anunciable, api, nombreFormato, numero } from "../api";
import type { Anuncio, Producto, Resumen } from "../api";
import { useNegocio } from "../auth/NegocioContext";
import { Icon } from "../components/Icon";

export default function Inicio() {
  const { empresa } = useNegocio();
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!empresa) return;
    Promise.all([
      api<Resumen>(`/empresas/${empresa.id}/resumen`),
      api<{ productos: Producto[] }>(`/empresas/${empresa.id}/productos`),
    ])
      .then(([r, p]) => {
        setResumen(r);
        setProductos(p.productos);
      })
      .catch((e) => setError(e.message));
  }, [empresa]);

  if (!empresa) return null;
  const kitCompleto = empresa.colores.length > 0 || empresa.tiene_logo;
  const pasos = [
    { label: "Registra tu negocio", hecho: true, to: "/marca" },
    { label: "Agrega algo a tu catálogo", hecho: productos.length > 0, to: "/productos" },
    { label: "Completa tu kit de marca", hecho: kitCompleto, to: "/marca" },
    { label: "Genera tu primer anuncio", hecho: (resumen?.anuncios ?? 0) > 0, to: "/crear" },
    { label: "Conecta tus redes sociales", hecho: (resumen?.redes_conectadas ?? 0) > 0, to: "/redes" },
  ];
  const hechos = pasos.filter((p) => p.hecho).length;
  const sinAnuncios = productos.find((p) => !p.total_anuncios && anunciable(p));

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow">{empresa.nombre}</span>
          <h1 className="title">¿Qué vamos a promocionar hoy?</h1>
        </div>
      </header>

      {error && <div className="alert" role="alert">{error}</div>}

      <section className="card dark" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 24, padding: "28px 32px" }}>
        <div className="stack" style={{ flex: "1 1 420px", gap: 14 }}>
          <h2 className="h2" style={{ fontSize: 24 }}>Tu próximo anuncio, en 3 pasos</h2>
          <div className="inline small">
            {["1 · Elige qué anunciar", "2 · Red social y objetivo", "3 · Los agentes crean, evalúan y mejoran"].map((t) => (
              <span key={t} style={{ padding: "8px 12px", borderRadius: 99, background: "#2a2c33" }}>{t}</span>
            ))}
          </div>
        </div>
        <div className="inline">
          <Link to="/productos?nuevo=1" className="btn" style={{ background: "transparent", color: "#fff", borderColor: "#4a4d57" }}>Agregar al catálogo</Link>
          <Link to="/crear" className="btn">Crear anuncio</Link>
        </div>
      </section>

      <section className="grid-kpi" aria-label="Resumen">
        <Kpi label="Anuncios generados" valor={resumen?.anuncios} nota="en total" />
        <Kpi label="Publicados" valor={resumen?.publicados} nota={`${resumen?.programados ?? 0} programados`} />
        <Kpi label="Puntaje promedio" valor={resumen?.puntaje_promedio ?? "—"} nota="evaluación de los agentes, de 10" />
        <Kpi
          label="Alcance (30 días)"
          valor={resumen ? (resumen.redes_conectadas ? numero(resumen.alcance_30d) : "—") : undefined}
          nota={resumen?.redes_conectadas ? `${numero(resumen.seguidores)} seguidores en tus redes` : "conecta tus redes para medirlo"}
        />
      </section>

      <div className="row">
        <section className="col-main" style={{ gap: 14 }}>
          <div className="between">
            <h2 className="h2">Anuncios recientes</h2>
            {!!resumen?.recientes.length && <Link to="/anuncios" className="small" style={{ fontWeight: 600 }}>Ver todos</Link>}
          </div>
          {resumen && !resumen.recientes.length ? (
            <div className="empty">
              Aún no tienes anuncios.
              <Link to="/crear" className="btn primary">Crear el primero</Link>
            </div>
          ) : (
            <div className="grid-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))" }}>
              {resumen?.recientes.map((a) => <TarjetaAnuncio key={a.id} anuncio={a} />)}
            </div>
          )}
        </section>

        <aside className="col-side" style={{ flex: "1 1 300px" }}>
          <div className="card">
            <div className="between">
              <h2 className="h2" style={{ fontSize: 18 }}>Configura tu cuenta</h2>
              <span className="small muted">{hechos} de {pasos.length}</span>
            </div>
            <div className="bar"><div style={{ width: `${(hechos / pasos.length) * 100}%`, background: "var(--ok)" }} /></div>
            {pasos.map((p) => (
              <Link key={p.label} to={p.to} className="inline small" style={{ color: p.hecho ? "var(--muted)" : "var(--ink)", gap: 12 }}>
                <span className={`timeline-dot ${p.hecho ? "done" : ""}`} style={{ width: 22, height: 22 }}>
                  {p.hecho && <Icon name="check" size={13} stroke={3} />}
                </span>
                {p.label}
              </Link>
            ))}
          </div>
          {sinAnuncios && (
            <div className="card soft">
              <span className="xs" style={{ fontWeight: 700, color: "var(--accent-ink)", textTransform: "uppercase", letterSpacing: ".06em" }}>Sugerencia</span>
              <p className="small" style={{ margin: 0, lineHeight: 1.5 }}>
                <b>{sinAnuncios.nombre}</b> aún no tiene anuncios. ¿Generamos uno?
              </p>
              <Link to={`/crear?producto=${sinAnuncios.id}`} className="btn primary sm" style={{ alignSelf: "flex-start" }}>Crear anuncio</Link>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

function Kpi({ label, valor, nota }: { label: string; valor: number | string | undefined; nota: string }) {
  return (
    <div className="card" style={{ gap: 6, padding: "18px 20px" }}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{valor ?? "…"}</span>
      <span className="xs muted">{nota}</span>
    </div>
  );
}

export function TarjetaAnuncio({ anuncio }: { anuncio: Anuncio }) {
  return (
    <Link to={`/anuncios/${anuncio.id}`} className="card tight" style={{ color: "inherit" }}>
      <div className="thumb square">
        <img src={`/api/anuncios/${anuncio.id}/imagen`} alt={anuncio.texto ?? "Anuncio"} loading="lazy" />
      </div>
      <div className="stack" style={{ padding: "12px 14px", gap: 8 }}>
        <div className="between small">
          <span style={{ fontWeight: 600 }}>{anuncio.producto_nombre}</span>
          {anuncio.puntaje != null && <span style={{ color: "var(--accent-ink)", fontWeight: 700 }}>{anuncio.puntaje.toFixed(1)}</span>}
        </div>
        <div className="between xs muted">
          <span>{nombreFormato(anuncio.formato)}</span>
          <span className={`badge ${anuncio.estado}`}>{anuncio.estado}</span>
        </div>
      </div>
    </Link>
  );
}
