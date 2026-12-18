import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Cargando } from "../components/Layout";

function Marco({ titulo, subtitulo, children }: { titulo: string; subtitulo: string; children: ReactNode }) {
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand" style={{ padding: 0 }}>
          <span className="brand-mark" aria-hidden="true">A</span>AdBrain
        </div>
        <div className="stack" style={{ gap: 6 }}>
          <h1 className="title" style={{ fontSize: 28 }}>{titulo}</h1>
          <p className="lead">{subtitulo}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Login() {
  const { user, cargando, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const desde = (location.state as { desde?: string } | null)?.desde || "/inicio";
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [recordar, setRecordar] = useState(true);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (cargando) return <Cargando />;
  if (user) return <Navigate to={desde} replace />;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      await login(correo, contrasena, recordar);
      navigate(desde, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Marco titulo="Inicia sesión" subtitulo="Crea anuncios para tus productos en minutos.">
      <form className="stack" style={{ gap: 14 }} onSubmit={enviar}>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="field">
          <label htmlFor="correo">Correo</label>
          <input id="correo" className="input" type="email" autoComplete="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="contrasena">Contraseña</label>
          <input id="contrasena" className="input" type="password" autoComplete="current-password" required value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
        </div>
        <label className="check">
          <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} /> Mantener la sesión iniciada
        </label>
        <button className="btn primary block" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
      </form>
      <p className="small muted" style={{ margin: 0 }}>
        ¿No tienes cuenta? <Link to="/registro">Regístrate</Link>
      </p>
    </Marco>
  );
}

export function Registro() {
  const { user, cargando, registrar } = useAuth();
  const navigate = useNavigate();
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [repetir, setRepetir] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (cargando) return <Cargando />;
  if (user) return <Navigate to="/inicio" replace />;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (contrasena.length < 8) return setError("La contraseña debe tener al menos 8 caracteres");
    if (contrasena !== repetir) return setError("Las contraseñas no coinciden");
    setEnviando(true);
    try {
      await registrar(correo, contrasena);
      navigate("/negocio/nuevo", { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Marco titulo="Crea tu cuenta" subtitulo="Registra tu negocio y genera tu primer anuncio hoy.">
      <form className="stack" style={{ gap: 14 }} onSubmit={enviar}>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="field">
          <label htmlFor="correo">Correo</label>
          <input id="correo" className="input" type="email" autoComplete="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="contrasena">Contraseña</label>
          <input id="contrasena" className="input" type="password" autoComplete="new-password" minLength={8} required value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
          <span className="xs muted">Mínimo 8 caracteres</span>
        </div>
        <div className="field">
          <label htmlFor="repetir">Repite la contraseña</label>
          <input id="repetir" className="input" type="password" autoComplete="new-password" required value={repetir} onChange={(e) => setRepetir(e.target.value)} />
        </div>
        <button className="btn primary block" disabled={enviando}>{enviando ? "Creando cuenta…" : "Crear cuenta"}</button>
      </form>
      <p className="small muted" style={{ margin: 0 }}>
        ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
      </p>
    </Marco>
  );
}
