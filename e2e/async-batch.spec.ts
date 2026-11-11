import { expect, test } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

test.use({ channel: "chrome" });

const imageDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/images");

test("lote: HTTP 202 con sondeo, HTTP 201 inmediato, fallo y reintento sin duplicar tareas", async ({ page }) => {
  const usuario = {
    id_usuario: 4,
    username: "qa",
    email: "qa@example.com",
    nombres: "QA",
    apellidos: "Pruebas",
    nombre_completo: "QA Pruebas",
    rol: "INVESTIGADOR",
    activo: true,
    fecha_registro: "2026-11-05T16:00:00-05:00",
  };
  const muestra = {
    id_muestra: 7,
    codigo: "LOTE-QA",
    punto_monitoreo: "Laboratorio QA",
    fecha_colecta: "2026-11-05",
    latitud: null,
    longitud: null,
    observaciones: null,
    fecha_registro: "2026-11-05T16:00:00-05:00",
    total_analisis: 0,
  };
  const analyses = new Map<number, ReturnType<typeof analysisFor>>();
  const calls = new Map<number, number>();
  let posts = 0;

  function analysisFor(id: number, estado: string) {
    return {
      id_analisis: id,
      id_tarea: `job-${id}`,
      estado,
      muestra: { id_muestra: muestra.id_muestra, codigo: muestra.codigo, punto_monitoreo: muestra.punto_monitoreo, fecha_colecta: muestra.fecha_colecta },
      fecha_analisis: "2026-11-05T16:00:00-05:00",
      modelo_version: "yolo11m-qa",
      canal_led: "BLANCO",
      ruta_imagen_original: null,
      ruta_imagen_segmentada: null,
      tiempo_procesamiento_s: estado === "COMPLETADO" ? "1.2" : null,
      total_particulas: estado === "COMPLETADO" ? 3 : 0,
      resumen: { total: estado === "COMPLETADO" ? 3 : 0, fibra: 2, fragmento: 1, confianza_media: 0.75 },
      particulas: [],
    };
  }

  await page.addInitScript((profile) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({ access: "mock-access", refresh: "mock-refresh", user: profile }));
  }, usuario);

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    let status = 200;
    let results: unknown;
    if (pathname.endsWith("/auth/csrf/")) {
      results = { csrfToken: "csrf-qa" };
    } else if (pathname.endsWith("/auth/token/refresh/")) {
      results = { access: "mock-access", user: usuario };
    } else if (pathname.endsWith("/auth/perfil/")) {
      results = usuario;
    } else if (pathname.endsWith("/datasets-analisis/") && request.method() === "GET") {
      // El panel consulta resúmenes por dataset, no diez páginas de imágenes.
      results = [];
    } else if (pathname.endsWith("/muestras/") && request.method() === "GET") {
      results = [];
    } else if (pathname.endsWith("/muestras/") && request.method() === "POST") {
      status = 201;
      results = muestra;
    } else if (pathname.endsWith("/analisis/") && request.method() === "GET") {
      results = [...analyses.values()];
    } else if (pathname.endsWith("/analisis/") && request.method() === "POST") {
      posts += 1;
      const id = 40 + posts;
      status = id === 42 || id === 44 ? 201 : 202;
      const analysis = analysisFor(id, status === 201 ? "COMPLETADO" : "EN_COLA");
      results = analysis;
      analyses.set(id, analysis);
    } else if (/\/analisis\/\d+\/$/.test(pathname)) {
      const id = Number(pathname.match(/\/(\d+)\/$/)?.[1]);
      const count = (calls.get(id) || 0) + 1;
      calls.set(id, count);
      const nextState = id === 43 ? "ERROR" : count === 1 ? "EN_PROCESO" : "COMPLETADO";
      const analysis = analysisFor(id, nextState);
      results = analysis;
      analyses.set(id, analysis);
    } else {
      throw new Error(`Ruta de API sin respuesta simulada: ${request.method()} ${pathname}`);
    }
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ success: true, status, results, next: null }) });
  });

  await page.goto("/panel");
  await expect(page.getByText("Panel principal", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "+ Nueva muestra" }).first().click();
  await page.getByLabel("Código de muestra").fill("LOTE-QA");
  await page.getByLabel("Fecha de colecta").fill("2026-11-05");
  await page.getByLabel("Punto de monitoreo").fill("Laboratorio QA");
  await page.getByRole("button", { name: "Continuar a carga" }).click();
  await expect(page.getByRole("heading", { name: /Paso 2 de 2: carga de datos por lote/i })).toBeVisible();
  await expect(page.getByText("Canal LED de iluminación")).toHaveCount(0);

  await page.locator('input[type="file"]').setInputFiles([
    path.join(imageDirectory, "micrografia-le-c4.webp"),
    path.join(imageDirectory, "micrografia-lc-c4.webp"),
    path.join(imageDirectory, "micrografia-lb-c6.webp"),
  ]);
  await page.getByRole("button", { name: "Iniciar análisis real" }).click();
  await expect(page.getByText("En cola en el servidor").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Ver reporte (2)" })).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByText(/El lote terminó con 1 error/)).toBeVisible();
  expect(posts).toBe(3);
  expect(calls.get(42)).toBeUndefined(); // La respuesta HTTP 201 terminal no necesita sondeo.

  await page.getByRole("button", { name: "Reintentar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ver reporte (3)" })).toBeEnabled();
  expect(posts).toBe(4);
  expect(calls.get(44)).toBeUndefined();
  expect(calls.get(41)).toBe(2);
  expect(calls.get(43)).toBe(1);
});
