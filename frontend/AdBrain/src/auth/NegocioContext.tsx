import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api } from "../api";
import type { Empresa } from "../api";
import { useAuth } from "./AuthContext";

type NegocioValue = {
  empresas: Empresa[];
  empresa: Empresa | null;
  cargando: boolean;
  elegir: (id: string) => void;
  recargar: () => Promise<Empresa[]>;
};

const NegocioContext = createContext<NegocioValue | null>(null);

export function NegocioProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const clave = `adbrain:negocio:${user?.id}`;
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [actualId, setActualId] = useState<string | null>(() => localStorage.getItem(clave));
  const [cargando, setCargando] = useState(true);

  const recargar = useCallback(async () => {
    const r = await api<{ empresas: Empresa[] }>("/empresas");
    setEmpresas(r.empresas);
    return r.empresas;
  }, []);

  useEffect(() => {
    api<{ empresas: Empresa[] }>("/empresas")
      .then((r) => setEmpresas(r.empresas))
      .catch(() => setEmpresas([]))
      .finally(() => setCargando(false));
  }, []);

  const elegir = useCallback(
    (id: string) => {
      setActualId(id);
      localStorage.setItem(clave, id);
    },
    [clave],
  );

  const empresa = empresas.find((e) => e.id === actualId) ?? empresas[0] ?? null;

  return (
    <NegocioContext.Provider value={{ empresas, empresa, cargando, elegir, recargar }}>
      {children}
    </NegocioContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNegocio() {
  const ctx = useContext(NegocioContext);
  if (!ctx) throw new Error("useNegocio debe usarse dentro de NegocioProvider");
  return ctx;
}
