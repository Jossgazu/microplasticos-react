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
  restaurarSesion,
  type Sesion,
  type Usuario,
} from "../lib/api";
import { AuthContext } from "./context";
import { limpiarCacheDatasetsAnalisis } from "../store/datasetsAnalisis";
import { limpiarFlujo } from "../lib/workflowSession";
import { limpiarProgresoLote } from "../lib/batchProgress";
import { eliminarImagenesSeleccionadas } from "../lib/selectedFiles";

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Usuario | null>(() => leerSesion()?.user || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    // El JWT de acceso no está persistido. Tras recargar, restaurar la sesión
    // leyendo exclusivamente la cookie HttpOnly del backend.
    restaurarSesion()
      .then((restored) => {
        if (!restored) return null;
        return obtenerPerfil();
      })
      .then((profile) => {
        if (!active) return;
        setUser(profile || null);
        const session = leerSesion();
        if (session && profile) guardarSesion({ ...session, user: profile });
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
      limpiarCacheDatasetsAnalisis();
      limpiarFlujo();
      limpiarProgresoLote();
      const userId = leerSesion()?.user.id_usuario;
      if (userId) void eliminarImagenesSeleccionadas(userId);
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
        limpiarCacheDatasetsAnalisis();
        limpiarFlujo();
        limpiarProgresoLote();
        guardarSesion(session);
        setUser(session.user);
      },
      register: async (name: string, email: string, password: string) => {
        const session = await registrar(name, email, password);
        limpiarCacheDatasetsAnalisis();
        limpiarFlujo();
        limpiarProgresoLote();
        guardarSesion(session);
        setUser(session.user);
      },
      logout: async () => {
        const userId = leerSesion()?.user.id_usuario;
        // El refresh es HttpOnly: solo el servidor puede revocarlo.
        // Si falla la petición no simular un logout definitivo, ya que la
        // cookie podría permanecer vigente en el navegador.
        await cerrarSesion();
        limpiarCacheDatasetsAnalisis();
        limpiarFlujo();
        limpiarProgresoLote();
        if (userId) void eliminarImagenesSeleccionadas(userId);
        limpiarSesion();
        setUser(null);
      },
    }),
    [loading, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
