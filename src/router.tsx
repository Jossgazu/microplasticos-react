import { createRootRoute, createRoute, createRouter, parseSearchWith, stringifySearchWith } from "@tanstack/react-router";
import Home from "./pages/Home";

// Rutas con historial del navegador real; Home conserva el estado transitorio
// mientras cambia la ruta activa. La representación de cada vista está en Home.
const rootRoute = createRootRoute({ component: Home });
const createPage = <const TPath extends string>(path: TPath) => createRoute({
  getParentRoute: () => rootRoute,
  path,
  component: () => null,
});

const portadaRoute = createPage("/");
const loginRoute = createPage("/login");
const registroRoute = createPage("/registro");
const panelRoute = createPage("/panel");
const nuevaMuestraRoute = createPage("/nueva-muestra");
const cargarImagenesRoute = createPage("/cargar-imagenes");
const progresoRoute = createPage("/progreso");
const historialRoute = createPage("/historial");

// Algunas URLs copiadas desde mensajes terminan con una coma accidental,
// p. ej. /reporte?dataset=818,. Se acepta solo esa puntuación final, sin
// permitir valores ambiguos ni listas de IDs en el parámetro dataset.
export function normalizarDatasetSearch(valor: unknown): string | undefined {
  const texto = typeof valor === "number" && Number.isSafeInteger(valor)
    ? String(valor)
    : typeof valor === "string" ? valor.replace(/,$/, "") : "";
  if (!/^\d+$/.test(texto)) return undefined;
  const id = Number(texto);
  return Number.isSafeInteger(id) && id > 0 ? String(id) : undefined;
}

const reporteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reporte",
  validateSearch: (search: Record<string, unknown>): { ids?: string; dataset?: string } => ({
    // TanStack Router puede convertir ?ids=13 a Number(13) al parsear la URL.
    ids: typeof search.ids === "string"
      ? search.ids || undefined
      : typeof search.ids === "number" && Number.isSafeInteger(search.ids) && search.ids > 0
        ? String(search.ids)
        : undefined,
    // Forma canónica: la ruta del dataset, no la lista completa de análisis.
    dataset: normalizarDatasetSearch(search.dataset),
  }),
  component: () => null,
});
const usuariosRoute = createPage("/admin/usuarios");
const datasetsAnalisisRoute = createPage("/admin/datasets-analisis");
const modelosRoute = createPage("/admin/modelos");

const routeTree = rootRoute.addChildren([
  portadaRoute,
  loginRoute,
  registroRoute,
  panelRoute,
  nuevaMuestraRoute,
  cargarImagenesRoute,
  progresoRoute,
  historialRoute,
  reporteRoute,
  usuariosRoute,
  datasetsAnalisisRoute,
  modelosRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  // Las URLs canónicas usan dataset; ids permanece solo por compatibilidad.
  parseSearch: parseSearchWith((value) => value),
  stringifySearch: stringifySearchWith((value) => String(value)),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export function parseAnalysisIds(value: string): number[] {
  if (!value) return [];
  const parts = value.split(",");
  if (parts.length > 20) return [];
  const ids = parts.map((part) => Number(part));
  return ids.every((id) => Number.isSafeInteger(id) && id > 0) ? [...new Set(ids)] : [];
}
