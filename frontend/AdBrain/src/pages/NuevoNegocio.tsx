import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import type { Empresa } from "../api";
import { useNegocio } from "../auth/NegocioContext";

export default function NuevoNegocio() {
  const { empresas, recargar, elegir } = useNegocio();
  const navigate = useNavigate();
  const [form, setForm] = useState({ nombre: "", giro: "", descripcion: "", direccion: "", telefono: "" });
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      const r = await api<{ empresa: Empresa }>("/empresas", { method: "POST", json: form });
      await recargar();
      elegir(r.empresa.id);
      navigate("/productos?nuevo=1");
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow">{empresas.length ? "Nuevo negocio" : "Paso 1 de 3"}</span>
          <h1 className="title">Cuéntanos de tu negocio</h1>
          <p className="lead">Con esto los agentes entienden qué vendes y a quién. Podrás completar tu kit de marca después.</p>
        </div>
      </header>
      <form className="card" style={{ maxWidth: 720 }} onSubmit={enviar}>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row" style={{ gap: 14 }}>
          <div className="field" style={{ flex: "1 1 260px" }}>
            <label htmlFor="nombre">Nombre del negocio</label>
            <input id="nombre" className="input" required maxLength={200} value={form.nombre} onChange={set("nombre")} placeholder="Ej. Café Altura" />
          </div>
          <div className="field" style={{ flex: "1 1 200px" }}>
            <label htmlFor="giro">Giro</label>
            <input id="giro" className="input" required maxLength={150} value={form.giro} onChange={set("giro")} placeholder="Ej. Cafetería" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="descripcion">¿Qué hace especial a tu negocio?</label>
          <textarea id="descripcion" className="textarea" maxLength={500} value={form.descripcion} onChange={set("descripcion")} placeholder="Ej. Café de especialidad tostado en casa, en el centro de la ciudad." />
        </div>
        <div className="row" style={{ gap: 14 }}>
          <div className="field" style={{ flex: "2 1 280px" }}>
            <label htmlFor="direccion">Dirección corta <span className="muted">(opcional)</span></label>
            <input id="direccion" className="input" maxLength={300} value={form.direccion} onChange={set("direccion")} placeholder="Ej. Av. Juárez 214, Centro" />
          </div>
          <div className="field" style={{ flex: "1 1 180px" }}>
            <label htmlFor="telefono">WhatsApp <span className="muted">(opcional)</span></label>
            <input id="telefono" className="input" type="tel" maxLength={30} value={form.telefono} onChange={set("telefono")} />
          </div>
        </div>
        <div className="inline">
          <button className="btn primary" disabled={enviando}>{enviando ? "Guardando…" : "Continuar"}</button>
          {empresas.length > 0 && <button type="button" className="btn" onClick={() => navigate(-1)}>Cancelar</button>}
        </div>
      </form>
    </>
  );
}
