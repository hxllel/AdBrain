import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api, SESION_EXPIRADA } from "../api";
import type { Usuario } from "../api";

type AuthValue = {
  user: Usuario | null;
  cargando: boolean;
  login: (correo: string, contrasena: string, recordar: boolean) => Promise<void>;
  registrar: (correo: string, contrasena: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  // Al abrir la app se pregunta al backend quién es el usuario de la cookie.
  // No se guarda nada del usuario en localStorage: la sesión vive en el servidor.
  useEffect(() => {
    api<{ user: Usuario }>("/auth/me")
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setCargando(false));

    const expirada = () => setUser(null);
    window.addEventListener(SESION_EXPIRADA, expirada);
    return () => window.removeEventListener(SESION_EXPIRADA, expirada);
  }, []);

  const login = useCallback(async (correo: string, contrasena: string, recordar: boolean) => {
    const r = await api<{ user: Usuario }>("/auth/login", { method: "POST", json: { correo, contrasena, recordar } });
    setUser(r.user);
  }, []);

  const registrar = useCallback(async (correo: string, contrasena: string) => {
    const r = await api<{ user: Usuario }>("/auth/register", { method: "POST", json: { correo, contrasena } });
    setUser(r.user);
  }, []);

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, cargando, login, registrar, logout }}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
