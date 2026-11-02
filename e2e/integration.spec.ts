import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(directory, "../..");
const artifacts = path.resolve(directory, "../artifacts");
const imagePath = path.join(root, "code", "predicciones", "prueba", "LC C4.jpg");
const datasetPath = path.join(artifacts, "dataset-e2e.zip");

async function login(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).first().click();
  await page.getByLabel("Correo", { exact: false }).fill(email);
  await page.getByLabel("Contraseña", { exact: false }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page.getByText("Panel principal", { exact: true })).toBeVisible();
}

test("flujo real: registro, muestra, YOLO, reporte, CSV, historial y JWT", async ({ page }) => {
  const suffix = Date.now();
  const email = `e2e-${suffix}@example.com`;
  const password = "Microplasticos2026!";
  const sample = `E2E-${suffix}`;

  await page.goto("/");
  await page.getByRole("button", { name: "Registrarse", exact: true }).first().click();
  await page.getByLabel("Nombre completo").fill("Prueba E2E");
  await page.getByLabel("Correo", { exact: false }).fill(email);
  await page.getByLabel("Contraseña", { exact: false }).fill(password);
  await page.getByRole("button", { name: "Registrar investigador", exact: true }).click();
  await expect(page.getByText("Panel principal", { exact: true })).toBeVisible();
  await expect(page.getByText("Prueba.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Todavía no hay análisis/)).toBeVisible();
  await page.screenshot({ path: path.join(artifacts, "01-panel.png"), fullPage: true });

  await page.getByRole("button", { name: "+ Nueva muestra", exact: true }).first().click();
  await page.getByLabel("Código de muestra").fill(sample);
  await page.getByLabel("Fecha de colecta").fill("2026-10-31");
  await page.getByLabel("Punto de monitoreo").fill("Carumas E2E");
  await page.getByLabel("Latitud", { exact: true }).fill("-16.72");
  await page.getByLabel("Longitud", { exact: true }).fill("-70.69");
  await page.getByLabel("Observaciones").fill("Registro automatizado de integración");
  await page.getByRole("button", { name: "Continuar a carga", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Paso 2 de 2: carga de imágenes", exact: true })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles(imagePath);
  await expect(page.getByText("LC C4.jpg", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Iniciar análisis real", exact: true }).click();
  const reportButton = page.getByRole("button", { name: "Ver reporte (1)", exact: true });
  await expect(reportButton).toBeEnabled({ timeout: 180_000 });
  await expect(page.getByText("6 partículas", { exact: true })).toBeVisible();
  await page.screenshot({ path: path.join(artifacts, "02-analisis-real.png"), fullPage: true });
  await reportButton.click();

  await expect(page.getByText("Reporte del análisis", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: `Muestra ${sample}` })).toBeVisible();
  await expect(page.getByText("6", { exact: true }).first()).toBeVisible();
  await expect(page.getByAltText(/Detecciones del análisis/)).toBeVisible();
  await expect(page.getByText(/N2 · Tipo de polímero: no disponible/)).toBeVisible();
  await page.screenshot({ path: path.join(artifacts, "03-reporte-real.png"), fullPage: true });

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV", exact: true }).click();
  const download = await downloadPromise;
  const csvPath = path.join(artifacts, "resultados-e2e.csv");
  await download.saveAs(csvPath);
  const csv = readFileSync(csvPath, "utf8");
  expect(csv).toContain(sample);
  expect(csv).toContain("FIBRA");

  await page.getByRole("button", { name: "Historial", exact: true }).click();
  const row = page.locator("tr").filter({ hasText: sample });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "[Ver]", exact: true }).click();
  await expect(page.getByRole("heading", { name: `Muestra ${sample}` })).toBeVisible();

  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page.getByRole("button", { name: "Registrarse", exact: true }).first()).toBeVisible();
  await login(page, email, password);

  await page.evaluate(() => {
    const key = "microplasticos.auth.v1";
    const session = JSON.parse(localStorage.getItem(key) || "{}");
    session.access = "token-deliberadamente-invalido";
    localStorage.setItem(key, JSON.stringify(session));
  });
  await page.reload();
  await expect(page.getByText("Panel principal", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("microplasticos.auth.v1") || "{}").access)).not.toBe("token-deliberadamente-invalido");
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
});

test("administración real: usuarios, dataset y estado del modelo", async ({ page }) => {
  await login(page, "admin-e2e@example.com", "AdminE2E2026!");

  await page.getByRole("button", { name: "Usuarios", exact: true }).click();
  await expect(page.getByText("admin-e2e", { exact: true })).toBeVisible();
  const suffix = Date.now();
  await page.getByLabel("Nombre completo").fill("Usuario Administrado E2E");
  await page.getByLabel("Usuario", { exact: false }).fill(`usuario-${suffix}`);
  await page.getByLabel("Correo", { exact: false }).fill(`usuario-${suffix}@example.com`);
  await page.getByLabel("Contraseña temporal").fill("ClaveAdministrada2026!");
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByText(/creado\.$/)).toBeVisible();

  await page.getByRole("button", { name: "Modelo y dataset", exact: true }).click();
  await page.getByLabel("Versión", { exact: false }).fill(`e2e-${suffix}`);
  await page.locator('input[type="file"]').setInputFiles(datasetPath);
  await page.getByRole("button", { name: "Guardar dataset", exact: true }).click();
  await expect(page.getByText(/registrado con 1 imágenes/)).toBeVisible();
  await expect(page.getByText(`e2e-${suffix}`, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Reentrenar", exact: true }).click();
  await expect(page.getByText("Versión activa", { exact: true })).toBeVisible();
  await expect(page.getByText("yolo11m-mp-v1", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lanzar reentrenamiento", exact: true })).toBeEnabled();
  await page.screenshot({ path: path.join(artifacts, "04-admin-modelo.png"), fullPage: true });
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
});
