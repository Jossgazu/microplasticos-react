import { expect, test } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

test.use({ channel: "chrome" });

const imageDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/images");

test("Volver a datos: edita la muestra real vía PATCH, mantiene archivos y no duplica el POST", async ({ page }) => {
  const usuario = {
    id_usuario: 83, username: "investigador-edicion", email: "qa-edicion@example.com",
    nombres: "QA", apellidos: "Edición", nombre_completo: "QA Edición",
    rol: "INVESTIGADOR", activo: true, fecha_registro: "2026-11-06T14:00:00-05:00",
  };

  let muestra = {
    id_muestra: 23, codigo: "MOQ-E2E", punto_monitoreo: "Carumas",
    fecha_colecta: "2026-11-06", latitud: null as number | null,
    longitud: null as number | null, observaciones: "",
    fecha_registro: "2026-11-06T14:00:00-05:00", total_analisis: 0,
  };
  let posts = 0;
  let gets = 0;
  const patches: Record<string, unknown>[] = [];
  let fallarSiguientePatch = true;

  await page.addInitScript((user) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({
      access: "test-access", refresh: "test-refresh", user,
    }));
  }, usuario);

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const metodo = request.method();
    let status = 200;
    let results: unknown = [];
    let error: string | undefined;

    if (pathname.endsWith("/auth/csrf/")) {
      results = { csrfToken: "csrf-test-edicion" };
    } else if (pathname.endsWith("/auth/token/refresh/")) {
      results = { access: "test-access" };
    } else if (pathname.endsWith("/auth/perfil/")) {
      results = usuario;
    } else if (pathname.endsWith("/muestras/") && metodo === "POST") {
      posts += 1;
      status = 201;
      muestra = { ...muestra, ...JSON.parse(request.postData() || "{}") };
      results = muestra;
    } else if (pathname.endsWith(`/muestras/${muestra.id_muestra}/`) && metodo === "PATCH") {
      const cambios = JSON.parse(request.postData() || "{}") as Record<string, unknown>;
      patches.push(cambios);
      if (fallarSiguientePatch) {
        status = 400;
        error = "Validación de muestra simulada";
        fallarSiguientePatch = false;
      } else {
        muestra = { ...muestra, ...cambios };
        results = muestra;
      }
    } else if (pathname.endsWith(`/muestras/${muestra.id_muestra}/`) && metodo === "GET") {
      gets += 1;
      results = muestra;
    } else if (pathname.endsWith("/muestras/") && metodo === "GET") {
      results = posts ? [muestra] : [];
    } else if (pathname.endsWith("/datasets-analisis/") || pathname.endsWith("/analisis/")) {
      results = [];
    } else {
      throw new Error(`API no simulada: ${metodo} ${pathname}`);
    }
    await route.fulfill({
      status, contentType: "application/json",
      body: JSON.stringify({ success: status < 400, status, results, error, count: Array.isArray(results) ? results.length : undefined, next: null }),
    });
  });

  // A las 01:40 UTC del 7/11 todavía es 6/11 en Lima: no usar toISOString().
  await page.clock.setFixedTime(new Date("2026-11-07T01:40:00Z"));
  await page.goto("/panel");
  await expect(page.getByText("Panel principal", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "+ Nueva muestra" }).first().click();
  await expect(page).toHaveURL(/\/nueva-muestra$/);

  await page.getByLabel("Código de muestra").fill("MOQ-E2E");
  await page.getByRole("button", { name: "Hoy" }).click();
  await expect(page.getByLabel("Fecha de colecta")).toHaveValue("2026-11-06");
  await page.getByLabel("Punto de monitoreo").fill("Carumas");
  await page.getByRole("button", { name: "Continuar a carga" }).click();
  await expect(page).toHaveURL(/\/cargar-imagenes$/);
  expect(posts).toBe(1);

  const imagen = "micrografia-le-c4.webp";
  await page.locator('input[type="file"]').setInputFiles(path.join(imageDirectory, imagen));
  await expect(page.getByText(imagen, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Volver a datos" }).click();
  await expect(page.getByText("Editar muestra", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Código de muestra")).toBeEnabled();

  await page.getByLabel("Código de muestra").fill("MOQ-E2E-EDITADA");
  await page.getByLabel("Punto de monitoreo").fill("San Cristóbal");
  await page.getByLabel("Latitud").fill("-16.42");
  await page.getByLabel("Longitud").fill("-71.55");
  await page.getByLabel("Observaciones").fill("Colecta revisada");

  await page.getByRole("button", { name: "Guardar cambios y continuar" }).click();
  await expect(page.getByRole("alert")).toContainText("Validación de muestra simulada");
  await expect(page).toHaveURL(/\/nueva-muestra$/);
  await expect(page.getByLabel("Código de muestra")).toHaveValue("MOQ-E2E-EDITADA");
  expect(posts).toBe(1);
  expect(patches).toHaveLength(1);

  await page.getByRole("button", { name: "Guardar cambios y continuar" }).click();
  await expect(page).toHaveURL(/\/cargar-imagenes$/);
  expect(posts).toBe(1);
  expect(patches).toHaveLength(2);
  expect(patches[1]).toMatchObject({
    codigo: "MOQ-E2E-EDITADA", punto_monitoreo: "San Cristóbal",
    latitud: -16.42, longitud: -71.55, observaciones: "Colecta revisada",
  });
  await expect(page.getByText(imagen, { exact: true })).toBeVisible();
  await expect(page.getByText("1 de 100 imágenes en el lote")).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/nueva-muestra$/);
  await expect(page.getByLabel("Código de muestra")).toHaveValue("MOQ-E2E-EDITADA");
  await page.reload();
  await expect(page.getByLabel("Código de muestra")).toHaveValue("MOQ-E2E-EDITADA");
  await expect(page.getByLabel("Punto de monitoreo")).toHaveValue("San Cristóbal");
  expect(gets).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Guardar cambios y continuar" }).click();
  await expect(page).toHaveURL(/\/cargar-imagenes$/);
  await expect(page.getByText(imagen, { exact: true })).toBeVisible();
  expect(posts).toBe(1);
  expect(patches).toHaveLength(3);
});
