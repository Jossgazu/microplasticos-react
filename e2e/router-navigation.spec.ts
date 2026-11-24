import { expect, test } from "@playwright/test";

const usuario = {
  id_usuario: 308,
  username: "navegacion-e2e",
  email: "navegacion@example.com",
  nombres: "QA",
  apellidos: "Navegación",
  nombre_completo: "QA Navegación",
  rol: "INVESTIGADOR",
  activo: true,
  fecha_registro: "2026-11-06T12:00:00Z",
};

test("rutas públicas y guardias de autenticación", async ({ page }) => {
  await page.goto("/panel");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();

  await page.goto("/registro");
  await expect(page.getByRole("heading", { name: "Crear cuenta" })).toBeVisible();
  await page.getByRole("tab", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/admin/modelos");
  await expect(page).toHaveURL(/\/login$/);
});

test("deep link, volver/avanzar, refresh, reporte por URL y guardia admin", async ({ page }) => {
  let datasetsCalls = 0;
  await page.addInitScript((profile) => {
    localStorage.setItem("microplasticos.auth.v1", JSON.stringify({
      access: "mock-access", refresh: "mock-refresh", user: profile,
    }));
  }, usuario);

  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    let results: unknown = [];
    let count: number | undefined;
    if (url.pathname.endsWith("/auth/csrf/")) {
      results = { csrfToken: "csrf-navegacion" };
    } else if (url.pathname.endsWith("/auth/token/refresh/")) {
      results = { access: "mock-access" };
    } else if (url.pathname.endsWith("/auth/perfil/")) {
      results = usuario;
    } else if (url.pathname.endsWith("/datasets-analisis/")) {
      datasetsCalls += 1;
      count = 0;
    } else if (/\/analisis\/13\/$/.test(url.pathname)) {
      results = {
        id_analisis: 13,
        estado: "COMPLETADO",
        id_tarea: null,
        muestra: { id_muestra: 7, codigo: "MUESTRA-QA", punto_monitoreo: "Laboratorio", fecha_colecta: "2026-11-06" },
        modelo_version: "yolo11m-qa",
        fecha_analisis: "2026-11-06T12:00:00Z",
        ruta_imagen_original: null,
        ruta_imagen_segmentada: null,
        canal_led: "BLANCO",
        tiempo_procesamiento_s: "1.2",
        total_particulas: 0,
        resumen: { total: 0, fibra: 0, fragmento: 0, confianza_media: 0 },
        particulas: [],
      };
    } else {
      throw new Error("Endpoint no esperado: " + url.pathname);
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, status: 200, results, count, next: null }),
    });
  });

  await page.goto("/historial");
  await expect(page).toHaveURL(/\/historial$/);
  await expect(page.getByRole("heading", { name: "Tus datasets de análisis" })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/historial$/);
  await expect(page.getByRole("heading", { name: "Tus datasets de análisis" })).toBeVisible();

  await page.getByRole("button", { name: "Inicio", exact: true }).first().click();
  await expect(page).toHaveURL(/\/panel$/);
  await expect(page.getByText("Panel principal", { exact: true })).toBeVisible();
  const afterPanel = datasetsCalls;
  await page.goBack();
  await expect(page).toHaveURL(/\/historial$/);
  await expect(page.getByRole("heading", { name: "Tus datasets de análisis" })).toBeVisible();
  expect(datasetsCalls).toBe(afterPanel); // Cache de consulta fresco y deduplicado.
  await page.goForward();
  await expect(page).toHaveURL(/\/panel$/);

  await page.goto("/reporte?ids=13");
  await expect(page).toHaveURL(/\/reporte\?ids=13$/);
  await expect(page.getByRole("heading", { name: "Resultados MUESTRA-QA" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Resultados MUESTRA-QA" })).toBeVisible();

  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL(/\/panel$/);
});
