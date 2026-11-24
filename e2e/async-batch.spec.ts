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
  let datasetPosts = 0;
  const datasetIds: number[] = [];
  const uploadedDatasets: number[] = [];

  function analysisFor(id: number, estado: string, idDataset = datasetIds.at(-1) ?? 707) {
    return {
      id_analisis: id,
      id_dataset: idDataset,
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
    } else if (pathname.endsWith("/datasets-analisis/") && request.method() === "POST") {
      const payload = request.postDataJSON() as { id_muestra: number; clave_lote: string };
      expect(payload.id_muestra).toBe(muestra.id_muestra);
      expect(payload.clave_lote).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      datasetPosts += 1;
      const idDataset = 706 + datasetPosts;
      datasetIds.push(idDataset);
      status = 201;
      results = { id_dataset: idDataset, id_muestra: muestra.id_muestra, codigo: muestra.codigo, punto_monitoreo: muestra.punto_monitoreo };
    } else if (pathname.endsWith("/muestras/") && request.method() === "GET") {
      results = [];
    } else if (pathname.endsWith("/muestras/") && request.method() === "POST") {
      status = 201;
      results = muestra;
    } else if (pathname.endsWith("/analisis/") && request.method() === "GET") {
      results = [...analyses.values()];
    } else if (pathname.endsWith("/analisis/") && request.method() === "POST") {
      const body = request.postData() || "";
      const datasetId = datasetIds.at(-1);
      expect(datasetId).toBeDefined();
      expect(body).toContain('name="muestra_id"\r\n\r\n7');
      expect(body).toContain('name="dataset_id"\r\n\r\n' + datasetId);
      uploadedDatasets.push(datasetId!);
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
  await expect(page.getByRole("heading", { name: /Paso 2 de 2: crear lote y cargar imágenes/i })).toBeVisible();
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
  expect(datasetPosts).toBe(1);
  expect(datasetIds).toEqual([707]);
  expect(uploadedDatasets).toEqual([707, 707, 707]);
  expect(posts).toBe(3);
  expect(calls.get(42)).toBeUndefined(); // La respuesta HTTP 201 terminal no necesita sondeo.

  await page.getByRole("button", { name: "Reintentar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ver reporte (3)" })).toBeEnabled();
  expect(posts).toBe(4);
  expect(calls.get(44)).toBeUndefined();
  expect(calls.get(41)).toBe(2);
  expect(calls.get(43)).toBe(1);
  expect(datasetPosts).toBe(1); // Reintentar imagen no puede duplicar DATASETM.
  expect(uploadedDatasets).toEqual([707, 707, 707, 707]);

  // Segunda carga sobre la MISMA muestra: un nuevo DATASETM, independiente.
  await expect(page.getByRole("button", { name: "Nuevo lote de esta muestra" })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("heading", { name: /Paso 2 de 2: crear lote y cargar imágenes/i })).toBeVisible();
  await page.getByRole("button", { name: "Nuevo lote de esta muestra" }).click();
  await page.locator('input[type="file"]').setInputFiles(
    path.join(imageDirectory, "micrografia-le-c4.webp"),
  );
  await page.getByRole("button", { name: "Iniciar análisis real" }).click();
  await expect(page.getByRole("button", { name: "Ver reporte (1)" })).toBeEnabled({ timeout: 30_000 });
  expect(datasetPosts).toBe(2);
  expect(datasetIds).toEqual([707, 708]);
  expect(uploadedDatasets).toEqual([707, 707, 707, 707, 708]);
  expect(posts).toBe(5);
});
