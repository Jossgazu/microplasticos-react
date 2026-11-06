import { create } from "zustand";
import type { Sesion } from "../lib/api";

/**
 * Token de acceso VOLÁTIL: nunca persistir JWT (access/refresh) en
 * localStorage, sessionStorage, IndexedDB ni cookies legibles por JavaScript.
 *
 * El refresh token vive exclusivamente en una cookie HttpOnly emitida por
 * Django. Tras recargar la página, AuthProvider pide un access nuevo.
 */
type AuthSessionState = {
  session: Sesion | null;
  setSession: (session: Sesion | null) => void;
};

export const useAuthSessionStore = create<AuthSessionState>((set) => ({
  session: null,
  setSession: (session) => set({ session }),
}));

export const getAuthSession = () => useAuthSessionStore.getState().session;
export const setAuthSession = (session: Sesion | null) =>
  useAuthSessionStore.getState().setSession(session);
