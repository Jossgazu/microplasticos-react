/**
 * Contrato único de URL de la API.
 *
 * VITE_API_URL identifica el prefijo de la API UNA SOLA VEZ:
 *   /api/v1                         (preferido; Netlify/Vite proxy)
 *   http://localhost:8000/api/v1    (backend directo en desarrollo)
 *
 * Las URLs absolutas que devuelve Django se resuelven contra la misma base
 * configurada. Nunca se envía Authorization a un host arbitrario incluido
 * por accidente en una respuesta del servidor.
 */
const API_PREFIX = "/api/v1";
// El backend de análisis es un origen propio y explícitamente confiable.
// No aceptar este destino desde una URL recibida en la respuesta de la API.
const DIRECT_ANALYSIS_API = "https://microplasticos.duckdns.org/api/v1";

export function normalizarBaseApi(value?: string): string {
  const configurada = value?.trim().replace(/\/+$/, "") || API_PREFIX;
  const origen = configurada.startsWith("/") || /^https?:\/\//i.test(configurada)
    ? configurada
    : `https://${configurada}`;
  if (/\/api\/v1\/api\/v1(?:\/|$)/i.test(origen)) {
    throw new Error("VITE_API_URL contiene el prefijo /api/v1 duplicado.");
  }
  // Conservar compatibilidad con un origen backend sin /api/v1 en .env,
  // sin duplicar el prefijo cuando se proporciona de forma explícita.
  return /\/api\/v1$/i.test(origen) ? origen : `${origen}${API_PREFIX}`;
}

/**
 * En producción el navegador utiliza el proxy /api de Netlify en su propio
 * origen. Ignorar variables de entorno heredadas que apunten a DuckDNS evita
 * cookies de terceros (CSRF y refresh) en Chrome y Edge.
 */
export function baseApiParaEntorno(value: string | undefined, production: boolean): string {
  return normalizarBaseApi(production ? API_PREFIX : value);
}

/**
 * Las peticiones de carga (>6 MB) y seguimiento se hacen directamente al
 * backend en producción, sin pasar por el proxy de Netlify (límite de 26 s).
 * Login, refresh HttpOnly y CSRF permanecen en /api del mismo origen.
 */
export function baseAnalisisParaEntorno(value: string | undefined, production: boolean): string {
  return production ? DIRECT_ANALYSIS_API : normalizarBaseApi(value);
}

export function construirUrlApi(path: string, base: string): string {
  const recurso = path.trim();
  if (!recurso || recurso.startsWith("//")) {
    throw new Error("La ruta de API no es válida.");
  }

  let ruta = recurso;
  if (/^https?:\/\//i.test(recurso)) {
    const absoluta = new URL(recurso);
    if (absoluta.username || absoluta.password || !/^\/api\/v1(?:\/|$)/i.test(absoluta.pathname)) {
      throw new Error("La URL absoluta no corresponde a un recurso de la API.");
    }
    // Un next paginado o URL privada generada por Django usa ahora siempre
    // el proxy/origen de VITE_API_URL; no solicita al host del enlace recibido.
    ruta = `${absoluta.pathname}${absoluta.search}`;
  } else if (/^[a-z][\w+.-]*:/i.test(recurso) || recurso.includes("#")) {
    throw new Error("Esquema o fragmento no permitido en una ruta de API.");
  }

  // Rutas relativas al recurso (/auth/perfil/) y prefijadas
  // (/api/v1/private-media/...) se normalizan exactamente igual.
  ruta = ruta.replace(/^\/+/, "");
  ruta = ruta.replace(/^api\/v1(?=\/|\?|$)/i, "").replace(/^\/+/, "");
  if (/^api\/v1(?:\/|\?|$)/i.test(ruta)) {
    throw new Error("El recurso contiene un prefijo /api/v1 duplicado.");
  }
  return `${base}/${ruta}`;
}
