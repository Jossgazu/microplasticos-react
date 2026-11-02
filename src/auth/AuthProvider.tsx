import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  SESSION_EXPIRED_EVENT,
  cerrarSesion,
  guardarSesion,
  iniciarSesion,
  leerSesion,
  limpiarSesion,
  obtenerPerfil,
  registrar,
  type Sesion,
  type Usuario,
} from "../lib/api";
import { AuthContext } from "./context";

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Usuario | null>(() => leerSesion()?.user || null);
  const [loading, setLoading] = useState(() => Boolean(leerSesion()));

  useEffect(() => {
    let active = true;
    if (!leerSesion()) {
      setLoading(false);
      return;
    }
    obtenerPerfil()
      .then((profile) => {
        if (!active) return;
        setUser(profile);
        const session = leerSesion();
        if (session) guardarSesion({ ...session, user: profile });
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const expired = () => {
      setUser(null);
      setLoading(false);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login: async (email: string, password: string) => {
        const session: Sesion = await iniciarSesion(email, password);
        guardarSesion(session);
        setUser(session.user);
      },
      register: async (name: string, email: string, password: string) => {
        const session = await registrar(name, email, password);
        guardarSesion(session);
        setUser(session.user);
      },
      logout: async () => {
        try {
          await cerrarSesion();
        } finally {
          limpiarSesion();
          setUser(null);
        }
      },
    }),
    [loading, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
