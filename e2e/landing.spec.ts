import { expect, test } from "@playwright/test";

test("portada: micrografías reales, explicación y acceso al análisis", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Detectar.*Cuantificar.*Investigar/s })).toBeVisible();
  await expect(page.getByText("El problema que aborda")).toBeVisible();

  const fotos = page.locator('img[src^="/images/micrografia-"]');
  await expect(fotos).toHaveCount(3);
  for (const imagen of await fotos.all()) {
    await expect.poll(() => imagen.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }

  await page.getByRole("button", { name: /Cómo funciona/i }).click();
  await expect(page.getByText("Metodología", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Iniciar un análisis/i }).click();
  await expect(page.getByLabel("Correo", { exact: false })).toBeVisible();
});
