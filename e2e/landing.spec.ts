import { expect, test } from "@playwright/test";

test.use({ channel: "chrome" });

test("portada actualizada: marca, micrografías del proyecto y solo acceso/login", async ({ page }) => {
  await page.route("**/api/v1/auth/**", async (route) => {
    if (route.request().url().includes("/auth/csrf/")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        success: true, results: { csrfToken: "token-de-prueba" },
      }) });
    } else {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({
        success: false, error: "Sin sesión",
      }) });
    }
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Del aire a.*los datos/s })).toBeVisible();
  await expect(page.getByText("El propósito del proyecto")).toBeVisible();
  await expect(page.getByText("microplastscan.online").first()).toBeVisible();

  const fotos = page.locator('img[src="/images/campo-micrografico-2026.jpg"], img[src="/images/analisis-fibra-2026.jpg"]');
  await expect(fotos).toHaveCount(3);
  for (const imagen of await fotos.all()) {
    await imagen.scrollIntoViewIfNeeded();
    await expect.poll(() => imagen.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }

  await expect(page.getByRole("button", { name: /Historial de Análisis/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Reporte de Análisis/i })).toHaveCount(0);
  await page.locator("section").first().getByRole("button", { name: /Iniciar sesión/i }).click();
  await expect(page.getByLabel("Correo", { exact: false })).toBeVisible();
});
