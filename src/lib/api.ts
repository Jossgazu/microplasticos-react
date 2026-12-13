import { getAuthSession, setAuthSession } from "../store/authSession";
import { baseAnalisisParaEntorno, baseApiParaEntorno, construirUrlApi } from "./apiUrl";
import { registrarDimensiones } from "./variantesImagen";

export const API_URL = baseApiParaEntorno(import.meta.env.VITE_API_URL, import.meta.env.PROD);
export const ANALISIS_API_URL = baseAnalisisParaEntorno(import.meta.env.VITE_API_URL, import.meta.env.PROD);
const STORAGE_KEY = "microplasticos.auth.v1";
export const SESSION_EXPIRED_EVENT = "microplasticos:session-expired";


export type Usuario = {
  id_usuario: number;
  username: string;
  email: string;
  nombres: string;
  apellidos: string;
  nombre_completo: string;
  rol: string;
  activo: boolean;
  fecha_registro: string;
};

export type Sesion = {
  access: string;
  user: Usuario;
};

export type Muestra = {
  id_muestra: number;
  codigo: string;
  punto_monitoreo: string;
  latitud: string | null;
  longitud: string | null;
  fecha_colecta: string;
  observaciones: string | null;
  fecha_registro: string;
  total_analisis: number;
};

export type MuestraInput = {
  codigo: string;
  punto_monitoreo: string;
  latitud?: number | null;
  longitud?: number | null;
  fecha_colecta: string;
  observaciones?: string;
};

export type Particula = {
  id_particula: number;
  /** Casilla asignada dentro de la imagen; null cuando no hay asociación. */
  id_casilla?: number | null;
  area_um2: string;
  perimetro_um: string;
  circularidad: string;
  convexidad: string;
  clase_n1: string;
  confianza_n1: string;
  clase_n2: string | null;
  confianza_n2: string | null;
  clase_n3: string;
  color_automatico?: string | null;
  fecha_revision_color?: string | null;
  calibracion_verificada?: boolean;
  confianza_n3: string;
  clase_n4: string;
  confianza_n4: string;
  bbox_xyxy: number[] | null;
  /** Contorno [x, y] sobre la imagen original; NULL si el modelo sólo detecta cajas. */
  segmentacion_xy?: [number, number][] | null;
  /** RGB promedio de píxeles dentro de la máscara, o del recorte si detect. */
  color_rgb?: [number, number, number] | null;
  fuente_color?: "MASCARA" | "CAJA";
  escala_um_por_pixel?: string | number | null;
};

/** Casilla detectada por el modelo auxiliar en coordenadas de la imagen original. */
export type Casilla = {
  id_casilla: number;
  etiqueta: string;
  bbox_xyxy: number[] | null;
  /** DRF DecimalField se serializa como cadena por defecto. */
  confianza: string | number | null;
  cantidad_particulas: number;
};

export type Analisis = {
  id_analisis: number;
  /** Identificador del lote DATASETM; distinto de muestra.id_muestra. */
  id_dataset?: number | null;
  fk_dataset?: number | null;
  muestra: Pick<Muestra, "id_muestra" | "codigo" | "punto_monitoreo" | "fecha_colecta">;
  modelo_version: string;
  /** Ausentes en análisis históricos procesados antes del detector de casillas. */
  modelo_casillas_version?: string | null;
  estado_casillas?: string | null;
  casillas?: Casilla[] | null;
  id_tarea: string | null;
  fecha_analisis: string;
  /** Nombre real de carga cuando está disponible; antes se guardaba solo UUID. */
  nombre_archivo_original?: string;
  ruta_imagen_original: string | null;
  ruta_imagen_segmentada: string | null;
  canal_led: string;
  tiempo_procesamiento_s: string | null;
  estado: "EN_COLA" | "EN_PROCESO" | "COMPLETADO" | "ERROR";
  total_particulas: number;
  resumen: {
    total: number;
    fibra: number;
    fragmento: number;
    confianza_media: number;
  };
  particulas: Particula[];
};

// DATASETM representa un lote de carga vinculado a una MUESTRA. Una muestra
// puede contener varios datasets; los ZIP de entrenamiento son independientes.
export type ImagenDatasetAnalisis = {
  id_analisis: number;
  fecha_analisis: string;
  estado: Analisis["estado"];
  modelo_version?: string;
  total_particulas: number;
  ruta_imagen_original: string | null;
  ruta_imagen_segmentada: string | null;
};

export type DatasetAnalisis = {
  id_dataset: number;
  id_muestra: number;
  nombre?: string;
  codigo: string;
  punto_monitoreo: string;
  latitud: string | null;
  longitud: string | null;
  fecha_colecta: string;
  observaciones: string | null;
  fecha_registro: string;
  total_imagenes: number;
  total_analisis: number;
  total_particulas: number;
  estado: string;
  estados: Record<Analisis["estado"], number>;
  ultima_fecha: string | null;
  preview_url: string | null;
  imagen_reciente: Pick<ImagenDatasetAnalisis, "id_analisis" | "fecha_analisis" | "estado" | "ruta_imagen_original" | "ruta_imagen_segmentada"> | null;
  usuario?: Pick<Usuario, "id_usuario" | "username" | "nombre_completo" | "email">;
};

export type DatasetAnalisisDetalle = DatasetAnalisis & {
  analisis: ImagenDatasetAnalisis[];
};

export type PaginaDatasetsAnalisis = {
  results: DatasetAnalisis[];
  count: number;
  next: string | null;
  previous: string | null;
};

export type FiltrosDatasetsAnalisis = {
  page?: number;
  page_size?: number;
  estado?: string;
  fecha_desde?: string;
  fecha_hasta?: string;
  codigo?: string;
  buscar?: string;
  punto_monitoreo?: string;
  usuario?: number;
};

export type Distribucion = { clase: string; total: number };

export type Reporte = {
  analisis: {
    id_analisis: number;
    muestra: string;
    punto_monitoreo: string;
    fecha_colecta: string;
    fecha_analisis: string;
    modelo_version: string;
    canal_led: string;
    estado: string;
    tiempo_procesamiento_s: number | null;
  };
  resumen: {
    total_particulas: number;
    area_total_um2: number | null;
    area_promedio_um2: number | null;
    area_maxima_um2: number | null;
    perimetro_promedio_um: number | null;
    circularidad_promedio: number | null;
    convexidad_promedio: number | null;
  };
  distribucion: {
    n1: Distribucion[];
    n2: Distribucion[];
    n3: Distribucion[];
    n4: Distribucion[];
  };
};

type Envelope<T> = {
  success: boolean;
  status: number;
  results: T;
  error?: unknown;
  count?: number;
  next?: string | null;
  previous?: string | null;
};

type RequestOptions = RequestInit & { auth?: boolean; apiTarget?: "principal" | "analisis" };

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function leerSesion(): Sesion | null {
  return getAuthSession();
}

export function guardarSesion(session: Sesion): void {
  // No guardar nunca JWT en almacenamiento persistente del navegador.
  setAuthSession({ access: session.access, user: session.user });
  if (typeof window !== "undefined") window.localStorage?.removeItem(STORAGE_KEY);
}

export function limpiarSesion(): void {
  setAuthSession(null);
  // Eliminar explícitamente sesiones inseguras creadas por versiones previas.
  if (typeof window !== "undefined") window.localStorage?.removeItem(STORAGE_KEY);
}

function buildUrl(path: string, base = API_URL): string {
  return construirUrlApi(path, base);
}

function mensajeDeError(payload: unknown, status: number): string {
  if (typeof payload === "object" && payload !== null && "error" in payload) {
    let error = (payload as { error: unknown }).error;
    if (typeof error === "string") {
      try {
        error = JSON.parse(error);
      } catch {
        return String(error);
      }
    }
    if (typeof error === "string") return error;
    if (typeof error === "object" && error !== null) {
      const messages = Object.values(error).flatMap((value) =>
        Array.isArray(value) ? value.map(String) : [String(value)],
      );
      if (messages.length) return messages.join(" ");
    }
  }
  if (status === 401) return "Las credenciales no son válidas o la sesión expiró.";
  if (status === 403) return "No tienes permisos para realizar esta acción.";
  if (status === 404) return "El recurso solicitado no existe.";
  if (status >= 500) return "El servidor no pudo completar la operación. Inténtalo nuevamente.";
  return `La solicitud no pudo completarse (HTTP ${status}).`;
}

async function leerPayload(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

let refreshPromise: Promise<Sesion | null> | null = null;
let csrfPromise: Promise<string> | null = null;

async function obtenerTokenCsrf(): Promise<string> {
  if (csrfPromise) return csrfPromise;
  csrfPromise = (async () => {
    const response = await fetch(buildUrl("/auth/csrf/"), {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    const payload = (await leerPayload(response)) as Envelope<{ csrfToken?: string }> | null;
    const token = payload?.results?.csrfToken;
    if (!response.ok || !token) throw new ApiError("No se pudo iniciar la sesión segura (CSRF).", response.status);
    return token;
  })().finally(() => {
    csrfPromise = null;
  });
  return csrfPromise;
}

function renovarSesion(): Promise<Sesion | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const current = leerSesion();
    try {
      const csrfToken = await obtenerTokenCsrf();
      const response = await fetch(buildUrl("/auth/token/refresh/"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
        body: "{}",
      });
      const payload = (await leerPayload(response)) as Envelope<Partial<Sesion>> | null;
      if (!response.ok || !payload?.results?.access) {
        limpiarSesion();
        if (current && typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        return null;
      }
      let user = payload.results.user || current?.user;
      if (!user) {
        const profileResponse = await fetch(buildUrl("/auth/perfil/"), {
          credentials: "include",
          headers: { Authorization: `Bearer ${payload.results.access}` },
          cache: "no-store",
        });
        const profile = (await leerPayload(profileResponse)) as Envelope<Usuario> | null;
        if (!profileResponse.ok || !profile?.results) return null;
        user = profile.results;
      }
      const next: Sesion = {
        access: payload.results.access,
        user,
      };
      guardarSesion(next);
      return next;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

// Se usa en el montaje inicial. El token de acceso vive solo en RAM,
// por lo tanto después de recargar se recupera mediante cookie HttpOnly.
export function restaurarSesion(): Promise<Sesion | null> {
  return renovarSesion();
}

async function fetchApi(path: string, options: RequestOptions = {}, retry = true): Promise<Response> {
  const { auth = true, apiTarget = "principal", headers: originalHeaders, ...init } = options;
  const directo = apiTarget === "analisis" && ANALISIS_API_URL !== API_URL;
  const headers = new Headers(originalHeaders);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const session = leerSesion();
  if (auth && session) headers.set("Authorization", `Bearer ${session.access}`);
  const unsafe = !["GET", "HEAD", "OPTIONS"].includes((init.method || "GET").toUpperCase());
  const needsCsrf = unsafe && (
    !auth || path.startsWith("/auth/token/refresh/") || path.startsWith("/auth/cerrar-sesion/")
  );
  if (needsCsrf) headers.set("X-CSRFToken", await obtenerTokenCsrf());

  let response: Response;
  try {
    // No enviar las cookies de refresh/CSRF a otro origen. La API de análisis
    // recibe el JWT existente en Authorization; su CORS permite el dominio web.
    response = await fetch(buildUrl(path, directo ? ANALISIS_API_URL : API_URL), {
      ...init,
      credentials: directo ? "omit" : "include",
      headers,
    });
  } catch {
    if (init.signal?.aborted) throw new DOMException("Solicitud cancelada.", "AbortError");
    throw new ApiError("No se pudo conectar con el backend. Comprueba que esté activo.");
  }

  if (response.status === 401 && auth && retry) {
    const renewed = await renovarSesion();
    if (!renewed) throw new ApiError("Tu sesión expiró. Inicia sesión nuevamente.", 401);
    return fetchApi(path, options, false);
  }
  return response;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetchApi(path, options);
  const payload = await leerPayload(response);
  if (!response.ok) throw new ApiError(mensajeDeError(payload, response.status), response.status);
  if (payload === null) return undefined as T;
  if (typeof payload === "object" && payload !== null && "results" in payload) {
    return (payload as Envelope<T>).results;
  }
  return payload as T;
}

async function listarTodo<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  let next: string | null = path;
  let pages = 0;
  while (next && pages < 100) {
    const response = await fetchApi(next);
    const payload = (await leerPayload(response)) as Envelope<T[]> | null;
    if (!response.ok || !payload) throw new ApiError(mensajeDeError(payload, response.status), response.status);
    items.push(...payload.results);
    next = payload.next || null;
    pages += 1;
  }
  return items;
}

export async function registrar(nombre_completo: string, email: string, password: string): Promise<Sesion> {
  return apiRequest<Sesion>("/auth/registro/", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ nombre_completo, email, password }),
  });
}

export async function iniciarSesion(email: string, password: string): Promise<Sesion> {
  return apiRequest<Sesion>("/auth/token/", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ email, password }),
  });
}

export function obtenerPerfil(): Promise<Usuario> {
  return apiRequest<Usuario>("/auth/perfil/");
}

export async function cerrarSesion(): Promise<void> {
  await apiRequest("/auth/cerrar-sesion/", {
    method: "POST",
    auth: false,
    body: "{}",
  });
}

/** Imágenes privadas: nunca enviar JWT a URLs no incluidas en el contrato API. */
function rutaPrivadaSegura(url: string, patron: RegExp): string {
  const origenActual = typeof window === "undefined" ? "http://localhost" : window.location?.origin || "http://localhost";
  const absoluta = new URL(url, origenActual);
  // Django sigue serializando URLs absolutas con su host de origen (DuckDNS),
  // aunque React ahora use el proxy de Netlify del mismo origen. Aceptar ese
  // origen SOLAMENTE como referencia a una ruta privada conocida; el fetch
  // real nunca sale hacia DuckDNS con el JWT desde el navegador.
  const origenApi = new URL(API_URL, origenActual).origin;
  const origenBackend = "https://microplasticos.duckdns.org";
  const origenPermitido = absoluta.origin === origenApi || absoluta.origin === origenBackend;
  if (
    !origenPermitido ||
    !patron.test(absoluta.pathname) ||
    absoluta.username || absoluta.password || absoluta.search || absoluta.hash
  ) {
    throw new ApiError("URL ajena a la API privada; solicitud rechazada.", 400);
  }
  // Una ruta canónica; construirUrlApi decide el origen configurado.
  // Nunca extraer el host de una URL devuelta por el backend para usarlo
  // como destino de una solicitud con JWT.
  return absoluta.pathname;
}

export async function descargarImagenProtegida(url: string, signal?: AbortSignal): Promise<Blob> {
  const recurso = rutaPrivadaSegura(
    url,
    /^\/api\/v1\/private-media\/analisis\/[1-9]\d*\/(?:original|anotada)\/(?:thumb\/|preview\/)?$/,
  );
  // DRF negocia la respuesta antes de que la vista entregue FileResponse.
  // Accept: image/* puede devolver 406 aunque el archivo sea accesible.
  // Aceptamos la respuesta y comprobamos Content-Type=image/* DESPUÉS.
  const response = await fetchApi(recurso, { signal, cache: "no-store", headers: { Accept: "*/*" } });
  if (response.status === 202) throw new ApiError("Vista previa en preparación.", 202);
  if (!response.ok) throw new ApiError("No tienes acceso a la imagen o el archivo no existe.", response.status);
  const tipo = (response.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  const webpSinMime = tipo === "application/octet-stream" && /\/(thumb|preview)\/$/.test(recurso);
  if (!tipo.startsWith("image/") && !webpSinMime) throw new ApiError("El servidor no devolvió un archivo de imagen.", 502);
  let blob: Blob;
  if (webpSinMime) {
    // Compatibilidad acotada con proxies anteriores: comprobar el contenedor
    // RIFF/WebP, su longitud declarada y el primer chunk antes de tiparlo.
    const bytes = await response.arrayBuffer();
    const firma = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 16));
    const ascii = (inicio: number, fin: number) => String.fromCharCode(...firma.slice(inicio, fin));
    if (firma.length !== 16 || ascii(0, 4) !== "RIFF" || ascii(8, 12) !== "WEBP" ||
        new DataView(bytes).getUint32(4, true) + 8 !== bytes.byteLength ||
        !["VP8 ", "VP8L", "VP8X"].includes(ascii(12, 16))) {
      throw new ApiError("El servidor no devolvió un archivo WebP válido.", 502);
    }
    blob = new Blob([bytes], { type: "image/webp" });
  } else blob = await response.blob();
  registrarDimensiones(blob, Number(response.headers.get("X-Image-Width")), Number(response.headers.get("X-Image-Height")));
  return blob;
}

export async function descargarArchivoAdministrativoSeguro(url: string, nombre: string): Promise<void> {
  const recurso = rutaPrivadaSegura(
    url,
    /^\/api\/v1\/private-media\/(?:datasets\/[1-9]\d*\/archivo|entrenamientos\/[1-9]\d*\/modelo)\/$/,
  );
  const response = await fetchApi(recurso);
  if (!response.ok) throw new ApiError("El archivo no existe o no tienes permisos.", response.status);
  guardarDescarga(await response.blob(), nombre);
}

function guardarDescarga(blob: Blob, nombre: string): void {
  const temporal = URL.createObjectURL(blob);
  try {
    const enlace = document.createElement("a");
    enlace.href = temporal;
    enlace.download = nombre.replace(/[^a-zA-Z0-9._-]/g, "_");
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(temporal), 1000);
  }
}

export function listarMuestras(): Promise<Muestra[]> {
  return listarTodo<Muestra>("/muestras/");
}

function queryDatasets(filters: FiltrosDatasetsAnalisis): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== "" && !(key === "estado" && value === "todos")) params.set(key, String(value));
  });
  return params.toString();
}

export async function listarDatasetsAnalisis(filters: FiltrosDatasetsAnalisis = {}, admin = false): Promise<PaginaDatasetsAnalisis> {
  const base = admin ? "/admin/datasets-analisis/" : "/datasets-analisis/";
  const query = queryDatasets(filters);
  const response = await fetchApi(`${base}${query ? `?${query}` : ""}`);
  const payload = (await leerPayload(response)) as Envelope<DatasetAnalisis[]> | null;
  if (!response.ok || !payload) throw new ApiError(mensajeDeError(payload, response.status), response.status);
  return {
    results: payload.results,
    count: payload.count ?? payload.results.length,
    next: payload.next ?? null,
    previous: payload.previous ?? null,
  };
}

export function obtenerDatasetAnalisis(id: number, admin = false): Promise<DatasetAnalisisDetalle> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError("El dataset solicitado no es válido.");
  const base = admin ? "/admin/datasets-analisis/" : "/datasets-analisis/";
  return apiRequest<DatasetAnalisisDetalle>(`${base}${id}/`);
}

export function obtenerReporteLote(id: number, admin = false): Promise<{ dataset: DatasetAnalisisDetalle; details: Analisis[] }> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError("El dataset solicitado no es válido.");
  const base = admin ? "/admin/datasets-analisis/" : "/datasets-analisis/";
  return apiRequest(`${base}${id}/reporte/`, { apiTarget: "analisis" });
}

export async function descargarDeteccionesDataset(id: number, admin = false): Promise<void> {
  const dataset = await obtenerDatasetAnalisis(id, admin);
  const imagenes = dataset.analisis.filter((imagen) => imagen.estado === "COMPLETADO" && imagen.total_particulas > 0);
  if (!imagenes.length) throw new ApiError("Este dataset aún no tiene imágenes con detecciones.");

  const extensiones: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  async function* archivosAnotados() {
    for (const imagen of imagenes) {
      const ruta = imagen.ruta_imagen_segmentada;
      if (!ruta || ruta === imagen.ruta_imagen_original) {
        throw new ApiError(`Falta la imagen anotada del análisis #${imagen.id_analisis}.`);
      }
      const input = await descargarImagenProtegida(ruta);
      const extension = extensiones[input.type];
      if (!extension || !input.size) throw new ApiError(`La imagen anotada del análisis #${imagen.id_analisis} no es válida.`);
      yield { name: `analisis-${imagen.id_analisis}.${extension}`, input };
    }
  }
  const { downloadZip } = await import("client-zip");
  const zip = await downloadZip(archivosAnotados()).blob().catch(() => {
    throw new ApiError("No se pudo completar el ZIP. Comprueba que las imágenes anotadas estén disponibles y vuelve a intentarlo.");
  });
  guardarDescarga(zip, `dataset-${id}-detecciones.zip`);
}

export function crearDatasetAnalisis(input: { id_muestra: number; nombre?: string; clave_lote?: string }): Promise<DatasetAnalisis> {
  if (!Number.isSafeInteger(input.id_muestra) || input.id_muestra <= 0) {
    throw new ApiError("La muestra para el nuevo dataset no es válida.", 400);
  }
  if (input.clave_lote !== undefined &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.clave_lote)) {
    throw new ApiError("La clave del lote no es válida.", 400);
  }
  const nombre = input.nombre?.trim();
  return apiRequest<DatasetAnalisis>("/datasets-analisis/", {
    method: "POST",
    body: JSON.stringify({
      id_muestra: input.id_muestra,
      ...(nombre ? { nombre } : {}),
      ...(input.clave_lote ? { clave_lote: input.clave_lote } : {}),
    }),
  });
}

/** Sólo administradores: modifica la muestra que agrupa las imágenes del dataset. */
export type ActualizarDatasetAnalisisInput = Partial<Pick<
  MuestraInput,
  "codigo" | "punto_monitoreo" | "fecha_colecta" | "latitud" | "longitud" | "observaciones"
>>;

function validarIdDatasetAnalisis(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError("El identificador del dataset no es válido.");
  }
}

export function actualizarDatasetAnalisisAdmin(
  id: number,
  cambios: ActualizarDatasetAnalisisInput,
): Promise<DatasetAnalisisDetalle> {
  validarIdDatasetAnalisis(id);
  return apiRequest<DatasetAnalisisDetalle>(`/admin/datasets-analisis/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(cambios),
  });
}

export type EliminacionDatasetAnalisisResultado = {
  id_dataset: number;
  id_muestra: number;
  eliminado: boolean;
  analisis_eliminados: number;
  particulas_eliminadas: number;
  archivos_programados: number;
};

/** La operación administra también los análisis asociados; el servidor devuelve sus totales. */
export function eliminarDatasetAnalisisAdmin(id: number): Promise<EliminacionDatasetAnalisisResultado> {
  validarIdDatasetAnalisis(id);
  return apiRequest<EliminacionDatasetAnalisisResultado>(`/admin/datasets-analisis/${id}/`, { method: "DELETE" });
}

export function crearMuestra(input: MuestraInput): Promise<Muestra> {
  return apiRequest<Muestra>("/muestras/", { method: "POST", body: JSON.stringify(input) });
}

/** Metadatos persistidos de una muestra propia, sin modificar imágenes asociadas. */
export function obtenerMuestra(id: number): Promise<Muestra> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError("El identificador de la muestra no es válido.");
  return apiRequest<Muestra>(`/muestras/${id}/`);
}

/** La carga de imágenes reutiliza el mismo id_muestra luego de guardar cambios. */
export function actualizarMuestra(id: number, cambios: MuestraInput): Promise<Muestra> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError("El identificador de la muestra no es válido.");
  return apiRequest<Muestra>(`/muestras/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(cambios),
  });
}

export function listarAnalisis(filters: { estado?: string; fecha_desde?: string; fecha_hasta?: string } = {}): Promise<Analisis[]> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value && value !== "todos") params.set(key, value);
  });
  const query = params.toString();
  return listarTodo<Analisis>(`/analisis/${query ? `?${query}` : ""}`);
}

export function obtenerAnalisis(id: number, signal?: AbortSignal): Promise<Analisis> {
  return apiRequest<Analisis>(`/analisis/${id}/`, { signal, apiTarget: "analisis" });
}

export function revisarColorParticula(id: number, color: string): Promise<Particula> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError("El identificador de la partícula no es válido.");
  return apiRequest<Particula>(`/particulas/${id}/color/`, {
    method: "PATCH",
    body: JSON.stringify({ color }),
  });
}

export function obtenerReporte(id: number): Promise<Reporte> {
  return apiRequest<Reporte>(`/analisis/${id}/reporte/`);
}

export function ejecutarAnalisis(muestraId: number, imagen: File, canalLed: string, datasetId: number, signal?: AbortSignal): Promise<Analisis> {
  if (!Number.isSafeInteger(muestraId) || muestraId <= 0 ||
      !Number.isSafeInteger(datasetId) || datasetId <= 0) {
    throw new ApiError("La muestra o el dataset del análisis no es válido.", 400);
  }
  const body = new FormData();
  body.append("muestra_id", String(muestraId));
  body.append("dataset_id", String(datasetId));
  body.append("canal_led", canalLed);
  body.append("imagen", imagen, imagen.name);
  // El backend puede responder 201 (inferencia inmediata) o 202 (tarea en cola).
  return apiRequest<Analisis>("/analisis/", { method: "POST", body, signal, apiTarget: "analisis" });
}

function pausaCancelable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new DOMException("Consulta cancelada.", "AbortError"));
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(new DOMException("Consulta cancelada.", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

export async function seguirAnalisis(
  id: number,
  options: {
    signal?: AbortSignal;
    onUpdate?: (analisis: Analisis) => void;
    intervaloMs?: number;
    maxConsultas?: number;
  } = {},
): Promise<Analisis> {
  const { signal, onUpdate, intervaloMs = 4000, maxConsultas = 450 } = options;
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError("El servidor no devolvió un ID de análisis válido.");

  let fallosTemporales = 0;
  for (let intento = 0; intento < maxConsultas; intento += 1) {
    await pausaCancelable(intervaloMs, signal);
    let analisis: Analisis;
    try {
      analisis = await obtenerAnalisis(id, signal);
      fallosTemporales = 0;
    } catch (reason) {
      if (signal?.aborted) throw reason;
      // Un error 5xx del proxy al consultar no implica que Celery haya
      // fallado. Se puede repetir un GET sin riesgo de duplicar análisis.
      if (reason instanceof ApiError && (reason.status === 0 || reason.status >= 500)) {
        fallosTemporales += 1;
        if (fallosTemporales < 5) continue;
        throw new ApiError(
          "No se puede consultar el estado del servidor. El análisis puede seguir en cola; reanuda la consulta sin volver a subir la imagen.",
          reason.status,
        );
      }
      throw reason;
    }
    onUpdate?.(analisis);
    if (analisis.estado === "COMPLETADO" || analisis.estado === "ERROR") return analisis;
    if (analisis.estado !== "EN_COLA" && analisis.estado !== "EN_PROCESO") {
      throw new ApiError(`Estado de análisis desconocido: ${String(analisis.estado)}.`);
    }
  }
  throw new ApiError("La consulta del análisis tardó demasiado. Puedes reanudarla sin subir de nuevo la imagen.");
}

type MetadatosArchivoCsv = {
  codigoMuestra?: string | null;
  datasetId?: number | null;
  fechaColecta?: string | null;
};

/** Nombre de descarga basado en los datos del lote y la fecha local de Perú. */
export function nombreArchivoResultadosCsv(archivo: MetadatosArchivoCsv, fechaExportacion = new Date()): string {
  const codigo = (archivo.codigoMuestra ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s/g, " ").replace(/[^ -~]/g, "").toLowerCase().replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[-\s]+/g, "-").replace(/^[-_]+|[-_]+$/g, "").slice(0, 40) || "muestra";
  const lote = typeof archivo.datasetId === "number" && Number.isSafeInteger(archivo.datasetId) && archivo.datasetId > 0
    ? `lote-${archivo.datasetId}` : "lote-sin-id";
  const colecta = (archivo.fechaColecta ?? "").trim();
  const esFecha = /^\d{4}-\d{2}-\d{2}$/.test(colecta) && !Number.isNaN(Date.parse(`${colecta}T00:00:00Z`))
    && new Date(`${colecta}T00:00:00Z`).toISOString().slice(0, 10) === colecta;
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(fechaExportacion);
  const fecha = (tipo: "year" | "month" | "day") => partes.find((parte) => parte.type === tipo)?.value;
  return `microplastscan_${codigo}_${lote}_colecta-${esFecha ? colecta : "sin-fecha"}_exportado-${fecha("year")}-${fecha("month")}-${fecha("day")}.csv`;
}

export async function descargarResultadosCsv(filters: {
  analisis?: number;
  muestra?: string;
  analisisIds?: number[];
  formato?: "laboratorio" | "casillas" | "cientifico" | "tecnico";
  /** Metadatos para el nombre descargado; nunca se añaden a los filtros de la consulta. */
  archivo?: MetadatosArchivoCsv;
}): Promise<void> {
  const params = new URLSearchParams();
  if (filters.analisis) params.set("analisis", String(filters.analisis));
  if (filters.muestra) params.set("muestra", filters.muestra);
  if (filters.analisisIds?.length) params.set("analisis_ids", [...new Set(filters.analisisIds)].join(","));
  if (filters.formato) params.set("formato", filters.formato);
  const response = await fetchApi(`/resultados/exportar/?${params.toString()}`);
  if (!response.ok) {
    const payload = await leerPayload(response);
    throw new ApiError(mensajeDeError(payload, response.status), response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  const baseNombre = filters.muestra ? `resultados_${filters.muestra}` : filters.analisisIds?.length === 1
    ? `resultados_analisis_${filters.analisisIds[0]}` : "resultados_analisis_seleccionados";
  const sufijo = filters.formato === "casillas" ? "_casillas" : filters.formato === "cientifico" ? "_cientifico" : filters.formato === "tecnico" ? "_tecnico" : "";
  // Django decide el nombre definitivo cuando hay varios lotes y devuelve un
  // nombre genérico. Para versiones anteriores sin esa cabecera, replicamos
  // localmente la convención de Django con las fechas en America/Lima.
  const nombreServidor = response.headers.get("Content-Disposition")?.match(/\bfilename="([^"]+)"/i)?.[1];
  const nombreValido = nombreServidor && /^microplastscan_[a-z0-9_-]+(?:_lote-(?:\d+|sin-id)_colecta-(?:\d{4}-\d{2}-\d{2}|sin-fecha))?_exportado-\d{4}-\d{2}-\d{2}\.csv$/.test(nombreServidor);
  anchor.download = filters.archivo
    ? (nombreValido ? nombreServidor : nombreArchivoResultadosCsv(filters.archivo))
    : `${baseNombre}${sufijo}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Descarga el PDF renderizado por Django, autenticado mediante fetchApi.
 * No se reciben URLs externas ni se exponen los JWT en enlaces de descarga.
 */
export async function descargarReportePdf({ datasetId }: { datasetId: number }): Promise<void> {
  if (!Number.isSafeInteger(datasetId) || datasetId <= 0) {
    throw new ApiError("Selecciona un dataset válido para exportar el PDF.", 400);
  }

  const response = await fetchApi("/datasets-analisis/" + datasetId + "/reporte/pdf/", {
    cache: "no-store",
    headers: { Accept: "application/pdf" },
  });
  if (!response.ok) {
    const payload = await leerPayload(response);
    throw new ApiError(mensajeDeError(payload, response.status), response.status);
  }
  const contentType = response.headers.get("Content-Type")?.toLowerCase() || "";
  if (!contentType.startsWith("application/pdf")) {
    throw new ApiError("El servidor no devolvió un PDF válido.", 502);
  }
  const blob = await response.blob();
  if (!blob.size) throw new ApiError("El servidor devolvió un PDF vacío.", 502);

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  try {
    anchor.href = url;
    anchor.download = "microplastscan-dataset-" + datasetId + ".pdf";
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}


/** Exportación parcial: el servidor valida cada ID contra el dataset y el usuario autenticado. */
export async function descargarSeleccionDataset({
  datasetId, particulaIds, formato, archivo,
}: {
  datasetId: number;
  particulaIds: number[];
  formato: "csv" | "pdf";
  archivo: MetadatosArchivoCsv;
}): Promise<void> {
  if (!Number.isSafeInteger(datasetId) || datasetId <= 0) {
    throw new ApiError("El lote seleccionado no es válido.", 400);
  }
  if (!particulaIds.length || particulaIds.length > 10000 ||
    particulaIds.some((id) => !Number.isSafeInteger(id) || id <= 0) ||
    new Set(particulaIds).size !== particulaIds.length) {
    throw new ApiError("Selecciona detecciones válidas y sin repetir antes de exportar.", 400);
  }
  const response = await fetchApi(`/datasets-analisis/${datasetId}/exportar/`, {
    method: "POST",
    cache: "no-store",
    headers: { Accept: formato === "pdf" ? "application/pdf" : "text/csv" },
    body: JSON.stringify({ formato, particula_ids: particulaIds }),
  });
  if (!response.ok) {
    const payload = await leerPayload(response);
    throw new ApiError(mensajeDeError(payload, response.status), response.status);
  }
  const contentType = response.headers.get("Content-Type")?.toLowerCase() || "";
  if (!(formato === "pdf" ? contentType.startsWith("application/pdf") : contentType.startsWith("text/csv"))) {
    throw new ApiError("El servidor no devolvió el tipo de archivo solicitado.", 502);
  }
  const blob = await response.blob();
  if (!blob.size) throw new ApiError("El servidor devolvió un archivo vacío.", 502);
  const recibido = response.headers.get("Content-Disposition")?.match(/\bfilename="([^"]+)"/i)?.[1];
  const csvValido = /^microplastscan_[a-z0-9_-]+_seleccion-\d+\.csv$/i;
  const pdfValido = /^(?:microplastscan_[a-z0-9_-]+_seleccion-\d+|microplastscan-reporte-[a-z0-9_-]+(?:-dataset-\d+)?(?:-seleccion-\d+)?)\.pdf$/i;
  const nombreAlternativo = formato === "csv"
    ? nombreArchivoResultadosCsv(archivo).replace(/\.csv$/, `_seleccion-${particulaIds.length}.csv`)
    : `microplastscan-dataset-${datasetId}-seleccion-${particulaIds.length}.pdf`;
  const nombre = recibido && (formato === "csv" ? csvValido : pdfValido).test(recibido)
    ? recibido : nombreAlternativo;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  try {
    anchor.href = url;
    anchor.download = nombre;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export type DatasetVersion = {
  id_dataset: number;
  nombre: string;
  version: string;
  descripcion: string | null;
  archivo_url: string | null;
  total_imagenes: number;
  fecha_creacion: string;
};

export type Entrenamiento = {
  id_entrenamiento: number;
  dataset: number | null;
  dataset_nombre: string | null;
  dataset_version: string | null;
  dataset_imagenes: number | null;
  version: string;
  origen: "ENTRENADO" | "IMPORTADO";
  estado: "EN_COLA" | "ENTRENANDO" | "COMPLETADO" | "ERROR";
  epocas_totales: number;
  epoca_actual: number;
  metricas: Record<string, number>;
  modelo_url: string | null;
  error: string;
  activo: boolean;
  fecha_inicio: string;
  fecha_fin: string | null;
};

export type ModeloActual = {
  id?: string;
  nombre?: string;
  version: string;
  ruta: string;
  origen: "ENTRENADO" | "IMPORTADO" | "PREDETERMINADO";
  imagen_size: number;
  confianza: number;
  um_por_pixel: number;
  entrenamiento_activo: number | null;
  metricas: Record<string, number>;
};

/** Un checkpoint YOLO listo para inferencia; no necesita un dataset de entrenamiento. */
export type ModeloDisponible = {
  id: string;
  nombre: string;
  version: string;
  origen: "PREDETERMINADO" | "IMPORTADO" | "ENTRENADO";
  activo: boolean;
  disponible: boolean;
  archivo: string | null;
  id_entrenamiento: number | null;
  estado: string;
  dataset: number | null;
  fecha_creacion?: string | null;
};

export function listarModelosDisponibles(): Promise<ModeloDisponible[]> {
  return apiRequest<ModeloDisponible[]>("/admin/modelos/");
}

export function actualizarModeloDisponible(id: string, input: { nombre?: string; version?: string }): Promise<ModeloDisponible> {
  if (!/^predeterminado$|^importado-\d+$/.test(id)) throw new ApiError("Identificador de modelo inválido.");
  return apiRequest<ModeloDisponible>(`/admin/modelos/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function activarModeloDisponible(id: string): Promise<ModeloDisponible> {
  if (!/^predeterminado$|^importado-\d+$/.test(id)) throw new ApiError("Identificador de modelo inválido.");
  return apiRequest<ModeloDisponible>(`/admin/modelos/${id}/activar/`, { method: "POST" });
}

export function listarUsuarios(): Promise<Usuario[]> {
  return listarTodo<Usuario>("/admin/usuarios/");
}

export function crearUsuario(input: {
  nombre_completo: string;
  username: string;
  email: string;
  password: string;
  rol: string;
  activo: boolean;
}): Promise<Usuario> {
  return apiRequest<Usuario>("/admin/usuarios/", { method: "POST", body: JSON.stringify(input) });
}

export function actualizarUsuario(id: number, input: { nombre_completo: string; rol: string; activo: boolean }): Promise<Usuario> {
  return apiRequest<Usuario>(`/admin/usuarios/${id}/`, { method: "PATCH", body: JSON.stringify(input) });
}

export function listarDatasets(): Promise<DatasetVersion[]> {
  return listarTodo<DatasetVersion>("/admin/datasets/");
}

export function crearDataset(input: { nombre: string; version: string; descripcion: string; archivo: File }): Promise<DatasetVersion> {
  const body = new FormData();
  body.append("nombre", input.nombre);
  body.append("version", input.version);
  body.append("descripcion", input.descripcion);
  body.append("archivo", input.archivo, input.archivo.name);
  return apiRequest<DatasetVersion>("/admin/datasets/", { method: "POST", body });
}

export function listarEntrenamientos(): Promise<Entrenamiento[]> {
  return listarTodo<Entrenamiento>("/admin/entrenamientos/");
}

export function crearEntrenamiento(datasetId: number, epocas: number): Promise<Entrenamiento> {
  return apiRequest<Entrenamiento>("/admin/entrenamientos/", {
    method: "POST",
    body: JSON.stringify({ dataset_id: datasetId, epocas }),
  });
}

export function importarModelo(version: string, archivo: File, nombre?: string): Promise<Entrenamiento> {
  const body = new FormData();
  body.append("version", version.trim());
  if (nombre?.trim()) body.append("nombre", nombre.trim());
  body.append("archivo", archivo, archivo.name);
  return apiRequest<Entrenamiento>("/admin/modelos/importar/", { method: "POST", body });
}

export function obtenerEntrenamiento(id: number): Promise<Entrenamiento> {
  return apiRequest<Entrenamiento>(`/admin/entrenamientos/${id}/`);
}

export function activarEntrenamiento(id: number): Promise<Entrenamiento> {
  return apiRequest<Entrenamiento>(`/admin/entrenamientos/${id}/activar/`, { method: "POST" });
}

export function obtenerModeloActual(): Promise<ModeloActual> {
  return apiRequest<ModeloActual>("/admin/modelo/");
}
