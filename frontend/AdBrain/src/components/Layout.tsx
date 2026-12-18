import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { NegocioProvider, useNegocio } from "../auth/NegocioContext";
import { Icon } from "./Icon";
import type { IconName } from "./Icon";

/** Protege todas las rutas internas: sin sesión válida se va al login. */
export function RequireAuth() {
  const { user, cargando } = useAuth();
  const location = useLocation();
  if (cargando) return <Cargando />;
  if (!user) return <Navigate to="/login" replace state={{ desde: location.pathname + location.search }} />;
  return (
    <NegocioProvider key={user.id}>
      <Layout />
    </NegocioProvider>
  );
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div className="auth-wrap" role="status">
      <div className="inline muted">
        <span className="spinner" /> {texto}
      </div>
    </div>
  );
}

const LINKS: { to: string; label: string; icon: IconName }[] = [
  { to: "/inicio", label: "Inicio", icon: "home" },
  { to: "/productos", label: "Catálogo", icon: "box" },
  { to: "/anuncios", label: "Mis anuncios", icon: "image" },
  { to: "/redes", label: "Redes y métricas", icon: "chart" },
  { to: "/marca", label: "Kit de marca", icon: "palette" },
];

function Layout() {
  const { user, logout } = useAuth();
  const { empresas, empresa, cargando, elegir } = useNegocio();
  const location = useLocation();
  const navigate = useNavigate();

  if (cargando) return <Cargando />;
  const enAlta = location.pathname === "/negocio/nuevo";
  if (!empresas.length && !enAlta) return <Navigate to="/negocio/nuevo" replace />;

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Principal">
        <Link to="/inicio" className="brand">
          <span className="brand-mark" aria-hidden="true">A</span>AdBrain
        </Link>

        {empresas.length > 0 && (
          <div className="field">
            <label htmlFor="negocio" className="visually-hidden">Negocio</label>
            <select
              id="negocio"
              className="select"
              value={empresa?.id}
              onChange={(e) => {
                if (e.target.value === "__nuevo") navigate("/negocio/nuevo");
                else elegir(e.target.value);
              }}
            >
              {empresas.map((e) => (
                <option key={e.id} value={e.id}>{e.nombre}</option>
              ))}
              <option value="__nuevo">+ Nuevo negocio</option>
            </select>
          </div>
        )}

        {empresa && (
          <Link to="/crear" className="btn primary">
            <Icon name="plus" /> Crear anuncio
          </Link>
        )}

        {empresa && (
          <div className="nav">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to}>
                <Icon name={l.icon} /> {l.label}
              </NavLink>
            ))}
          </div>
        )}

        <div className="sidebar-foot">
          <span title={user?.correo} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{user?.correo}</span>
          <button className="btn sm" onClick={() => logout().then(() => navigate("/login"))}>
            <Icon name="logout" size={16} /> Cerrar sesión
          </button>
        </div>
      </nav>

      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
