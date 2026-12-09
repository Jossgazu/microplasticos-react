import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

test.use({ channel: "chrome" });

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mockPort = 7200 + Math.floor(Math.random() * 250);
const mockOrigin = `http://127.0.0.1:${mockPort}`;

const usuario = {
  id_usuario: 74,
  username: "investigador-mapa",
  email: "mapa@example.com",
  nombres: "Investigador",
  apellidos: "Mapa",
  nombre_completo: "Investigador Mapa",
  rol: "INVESTIGADOR",
  activo: true,
  fecha_registro: "2026-11-08T09:00:00-05:00",
};

type MuestraSimulada = {
  id_muestra: number;
  codigo: string;
  punto_monitoreo: string;
  fecha_colecta: string;
  latitud: number | string | null;
  longitud: number | string | null;
  observaciones: string;
  fecha_registro: string;
  total_analisis: number;
};

async function prepararFormulario(page: Page, url = "/nueva-muestra") {
  let guardada: MuestraSimulada | null = null;
  const mutaciones: Array<{ metodo: string; cuerpo: Record<string, unknown> }> = [];

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const metodo = request.method();
    let status = 200;
    let results: unknown;

    if (url.pathname.endsWith("/auth/csrf/")) {
      results = { csrfToken: "csrf-solo-para-test" };
    } else if (url.pathname.endsWith("/auth/token/refresh/")) {
      results = { access: "token-solo-para-test", user: usuario };
    } else if (url.pathname.endsWith("/auth/perfil/")) {
      results = usuario;
    } else if (url.pathname.endsWith("/datasets-analisis/") && metodo === "GET") {
      results = [];
    } else if (url.pathname.endsWith("/muestras/") && metodo === "POST") {
      const datos = request.postDataJSON() as Record<string, unknown>;
      mutaciones.push({ metodo, cuerpo: datos });
      guardada = {
        ...datos,
        id_muestra: 74,
        fecha_registro: "2026-11-08T09:00:00-05:00",
        total_analisis: 0,
      } as MuestraSimulada;
      status = 201;
      results = guardada;
    } else if (url.pathname.endsWith("/muestras/74/") && metodo === "GET") {
      if (!guardada) throw new Error("GET /muestras/74/ antes del POST de prueba.");
      results = guardada;
    } else if (url.pathname.endsWith("/muestras/74/") && metodo === "PATCH") {
      if (!guardada) throw new Error("PATCH sin muestra previamente creada.");
      const datos = request.postDataJSON() as Record<string, unknown>;
      mutaciones.push({ metodo, cuerpo: datos });
      guardada = { ...guardada, ...datos };
      results = guardada;
    } else {
      throw new Error(`Endpoint no esperado: ${metodo} ${url.pathname}`);
    }

    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify({ success: true, status, results, count: 0, next: null, previous: null }),
    });
  });

  await page.goto(url);
  await expect(page.getByLabel("Código de muestra")).toBeVisible();
  return mutaciones;
}

test("Google Maps está a la derecha del punto y se pueden guardar coordenadas manualmente sin abrirlo", async ({ page }) => {
  const peticionesExternas: string[] = [];
  page.on("request", (request) => {
    // No incluir ni mostrar parámetros del proveedor, especialmente claves.
    if (new URL(request.url()).hostname === "maps.googleapis.com") peticionesExternas.push("solicitud");
  });
  const mutaciones = await prepararFormulario(page);
  await expect(page.getByRole("heading", { name: /Paso 1 de 2: datos de la muestra/i })).toBeVisible();
  const punto = await page.getByLabel("Punto de monitoreo").boundingBox();
  const botonMapa = page.getByRole("button", { name: "Seleccionar ubicación en Google Maps" });
  const boton = await botonMapa.boundingBox();
  expect(punto).not.toBeNull();
  expect(boton).not.toBeNull();
  expect(boton!.x).toBeGreaterThanOrEqual(punto!.x + punto!.width - 1);
  await expect(botonMapa.locator("svg")).toHaveAttribute("fill", "none");
  // No abrir el mapa: la prueba del fallback sin clave depende del entorno
  // y una .env.local con clave válida cargaría legítimamente el SDK real.
  await expect(botonMapa).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("region", { name: /Mapa de Google Maps/ })).toHaveCount(0);
  await page.getByLabel("Código de muestra").fill("MAPA-QA-1");
  await page.getByLabel("Punto de monitoreo").fill("Lugar escrito manualmente");
  await page.getByLabel("Latitud").fill("-16.398812");
  await page.getByLabel("Longitud").fill("-71.536921");
  await page.getByLabel("Fecha de colecta").fill("2026-11-08");
  await page.getByRole("button", { name: "Continuar a carga" }).click();

  await expect(page).toHaveURL(/\/cargar-imagenes$/);
  expect(mutaciones).toHaveLength(1);
  expect(mutaciones[0].cuerpo).toMatchObject({
    codigo: "MAPA-QA-1",
    punto_monitoreo: "Lugar escrito manualmente",
    latitud: -16.398812,
    longitud: -71.536921,
    fecha_colecta: "2026-11-08",
  });
  expect(peticionesExternas).toHaveLength(0);
});

test("volver a datos y recargar conserva fecha, coordenadas y punto sin duplicar la muestra", async ({ page }) => {
  const mutaciones = await prepararFormulario(page);
  await page.getByLabel("Código de muestra").fill("MAPA-QA-2");
  await page.getByLabel("Punto de monitoreo").fill("Carumas, sector A");
  await page.getByLabel("Latitud").fill("-16.712345");
  await page.getByLabel("Longitud").fill("-70.691234");
  await page.getByLabel("Fecha de colecta").fill("2026-11-07");

  await page.getByRole("button", { name: "Continuar a carga" }).click();
  await expect(page).toHaveURL(/\/cargar-imagenes$/);
  await page.getByRole("button", { name: "Volver a datos" }).click();
  await expect(page).toHaveURL(/\/nueva-muestra$/);
  await expect(page.getByLabel("Fecha de colecta")).toHaveValue("2026-11-07");
  await expect(page.getByLabel("Punto de monitoreo")).toHaveValue("Carumas, sector A");
  await expect(page.getByLabel("Latitud")).toHaveValue("-16.712345");
  await expect(page.getByLabel("Longitud")).toHaveValue("-70.691234");

  await page.reload();
  await expect(page.getByLabel("Fecha de colecta")).toHaveValue("2026-11-07");
  await expect(page.getByLabel("Latitud")).toHaveValue("-16.712345");
  await expect(page.getByLabel("Longitud")).toHaveValue("-70.691234");
  await expect(page.getByLabel("Punto de monitoreo")).toHaveValue("Carumas, sector A");
  expect(mutaciones.filter(({ metodo }) => metodo === "POST")).toHaveLength(1);
});

/**
 * Sólo un servidor Vite local con una cadena aleatoria ficticia: no se usa ni
 * imprime ninguna clave de Google. El SDK se sustituye ANTES de cargar React.
 * Permite probar clics sin llamadas reales a Google ni servicios facturables.
 */
test.describe("Google Maps simulado, sin peticiones a Google", () => {
  let server: ChildProcess | null = null;

  test.beforeAll(async () => {
    server = spawn(process.execPath, [
      path.join(frontendRoot, "node_modules", "vite", "bin", "vite.js"),
      "--host", "127.0.0.1",
      "--port", String(mockPort),
      "--strictPort",
    ], {
      cwd: frontendRoot,
      env: { ...process.env, VITE_GOOGLE_MAPS_API_KEY: randomBytes(24).toString("hex") },
      stdio: "ignore",
      windowsHide: true,
    });
    await expect.poll(async () => {
      if (!server || server.exitCode !== null) return false;
      try {
        const response = await fetch(mockOrigin);
        return response.ok;
      } catch {
        return false;
      }
    }, { timeout: 30_000, intervals: [250, 500, 1000] }).toBe(true);
  });

  test.afterAll(() => {
    server?.kill();
    server = null;
  });

  async function instalarGoogleSimulado(page: Page): Promise<string[]> {
    const peticionesGoogle: string[] = [];
    await page.route(/https:\/\/maps\.googleapis\.com\//, (route) => {
      peticionesGoogle.push("solicitud interceptada");
      return route.abort("blockedbyclient");
    });
    await page.addInitScript(() => {
      type Posicion = { lat: number; lng: number };
      type EventoMapa = { latLng: { lat: () => number; lng: () => number } };

      class MapaSimulado {
        center: Posicion;
        zoom: number;

        constructor(_contenedor: HTMLElement, opciones: { center: Posicion; zoom: number }) {
          this.center = opciones.center;
          this.zoom = opciones.zoom;
        }

        setCenter(posicion: Posicion) { this.center = posicion; }
        setZoom(valor: number) { this.zoom = valor; }
        getZoom() { return this.zoom; }

        addListener(nombre: string, listener: (evento: EventoMapa) => void) {
          if (nombre === "click") {
            Object.assign(window, {
              __clickMapaSimulado: (lat: number, lng: number) =>
                listener({ latLng: { lat: () => lat, lng: () => lng } }),
            });
          }
          return {
            remove() {
              Object.assign(window, { __clickMapaSimulado: undefined });
            },
          };
        }
      }

      class MarcadorSimulado {
        map: MapaSimulado | null;
        position: Posicion;
        constructor(opciones: { map: MapaSimulado; position: Posicion }) {
          this.map = opciones.map;
          this.position = opciones.position;
        }
      }

      class GeocodificadorSimulado {
        async geocode(solicitud: { location?: Posicion; address?: string }) {
          await (window as Window & { esperarGeocodificacion?: () => Promise<void> }).esperarGeocodificacion?.();
          const location = solicitud.location || { lat: -16.404500, lng: -71.535200 };
          return Promise.resolve({
            results: [{
              formatted_address: "Punto sugerido, Arequipa, Perú",
              geometry: {
                location: { lat: () => location.lat, lng: () => location.lng },
              },
            }],
          });
        }
      }

      Object.assign(window, {
        google: {
          maps: {
            importLibrary: async (nombre: string) => {
              if (nombre === "maps") return { Map: MapaSimulado };
              if (nombre === "marker") return { AdvancedMarkerElement: MarcadorSimulado };
              if (nombre === "geocoding") return { Geocoder: GeocodificadorSimulado };
              throw new Error(`Librería de mapa no prevista en prueba: ${nombre}`);
            },
          },
        },
      });
    });
    return peticionesGoogle;
  }

  async function clickMapa(page: Page, lat: number, lng: number) {
    await page.evaluate(([nuevaLat, nuevaLng]) => {
      const trigger = (window as Window & {
        __clickMapaSimulado?: (lat: number, lng: number) => void;
      }).__clickMapaSimulado;
      if (!trigger) throw new Error("El SDK de mapa simulado no registró su listener de clic.");
      trigger(nuevaLat, nuevaLng);
    }, [lat, lng] as const);
  }

  test("clic en mapa rellena latitud, longitud y lugar sugerido sin servicio real", async ({ page }) => {
    const peticionesGoogle = await instalarGoogleSimulado(page);
    await prepararFormulario(page, `${mockOrigin}/nueva-muestra`);
    await page.getByRole("button", { name: "Seleccionar ubicación en Google Maps" }).click();
    const region = page.getByRole("region", { name: /Mapa de Google Maps/ });
    await expect(region).toHaveAttribute("aria-busy", "false");

    await clickMapa(page, -16.412345, -71.537800);
    await expect(page.getByLabel("Latitud")).toHaveValue("-16.412345");
    await expect(page.getByLabel("Longitud")).toHaveValue("-71.537800");
    await expect(page.getByLabel("Punto de monitoreo")).toHaveValue("Punto sugerido, Arequipa, Perú");
    await expect(page.getByText("Nombre aplicado")).toBeVisible();
    expect(peticionesGoogle).toHaveLength(0);
  });

  test("un nombre editado durante la geocodificación se conserva hasta aceptar la sugerencia", async ({ page }) => {
    const direccion = Promise.withResolvers<void>();
    await page.exposeFunction("esperarGeocodificacion", () => direccion.promise);
    const peticionesGoogle = await instalarGoogleSimulado(page);
    await prepararFormulario(page, `${mockOrigin}/nueva-muestra`);
    await page.getByLabel("Código de muestra").fill("MAPA-QA-3");

    await page.getByLabel("Fecha de colecta").fill("2026-11-08");
    await page.getByRole("button", { name: "Seleccionar ubicación en Google Maps" }).click();
    await expect(page.getByRole("region", { name: /Mapa de Google Maps/ })).toHaveAttribute("aria-busy", "false");

    await clickMapa(page, -16.408765, -71.535432);
    await page.getByLabel("Punto de monitoreo").fill("Mi sitio de colecta escrito manualmente");
    direccion.resolve();
    await expect(page.getByLabel("Latitud")).toHaveValue("-16.408765");
    await expect(page.getByLabel("Longitud")).toHaveValue("-71.535432");
    await expect(page.getByLabel("Punto de monitoreo")).toHaveValue("Mi sitio de colecta escrito manualmente");
    await expect(page.getByRole("button", { name: "Usar ubicación sugerida" })).toBeVisible();
    await page.getByRole("button", { name: "Usar ubicación sugerida" }).click();
    await expect(page.getByLabel("Punto de monitoreo")).toHaveValue("Punto sugerido, Arequipa, Perú");

    // Tras guardar y volver a datos se conservan fecha y coordenadas del mapa.
    await page.getByRole("button", { name: "Continuar a carga" }).click();
    await expect(page).toHaveURL(/\/cargar-imagenes$/);
    await page.getByRole("button", { name: "Volver a datos" }).click();
    await expect(page.getByLabel("Fecha de colecta")).toHaveValue("2026-11-08");
    await expect(page.getByLabel("Latitud")).toHaveValue("-16.408765");
    await expect(page.getByLabel("Longitud")).toHaveValue("-71.535432");
    await expect(page.getByLabel("Punto de monitoreo")).toHaveValue("Punto sugerido, Arequipa, Perú");
    expect(peticionesGoogle).toHaveLength(0);
  });
});
