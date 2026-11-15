import { expect, test } from "@playwright/test";

test("catálogo YOLO: modelo predeterminado e importado, edición y activación", async ({ page }) => {
  const admin = {
    id_usuario: 1, username: "admin", email: "admin@example.com",
    nombres: "Admin", apellidos: "Test", nombre_completo: "Admin Test",
    rol: "ADMINISTRADOR", activo: true, fecha_registro: "2026-11-06T12:00:00-05:00",
  };
  const modelos = [
    { id: "predeterminado", nombre: "Modelo base", version: "v1", origen: "PREDETERMINADO", activo: false, disponible: true, archivo: "best.pt", id_entrenamiento: null, dataset: null, estado: "COMPLETADO" },
    { id: "importado-23", nombre: "Modelo importado", version: "v2", origen: "IMPORTADO", activo: true, disponible: true, archivo: "otro.pt", id_entrenamiento: 23, dataset: null, estado: "COMPLETADO" },
  ];
  const requests: string[] = [];
  await page.addInitScript((user) => {
    localStorage.setItem("microplasticos.auth.v1", JSON.stringify({ access: "test", refresh: "test", user }));
  }, admin);
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    requests.push(req.method() + " " + path);
    let data: unknown;
    if (path.endsWith("/auth/csrf/")) data = { csrfToken: "csrf-modelos" };
    else if (path.endsWith("/auth/token/refresh/")) data = { access: "test" };
    else if (path.endsWith("/auth/perfil/")) data = admin;
    else if (path.endsWith("/datasets-analisis/")) data = [];
    else if (path.endsWith("/admin/modelos/")) data = modelos;
    else if (path.endsWith("/admin/modelos/importar/") && req.method() === "POST") {
      const contenido = req.postData() || "";
      expect(contenido).toContain("nuevo-modelo.pt");
      modelos.push({
        id: "importado-24", nombre: "Modelo nuevo", version: "v3",
        origen: "IMPORTADO", activo: false, disponible: true, archivo: "nuevo-modelo.pt",
        id_entrenamiento: 24, dataset: null, estado: "COMPLETADO",
      });
      data = { id_entrenamiento: 24, nombre: "Modelo nuevo", version: "v3" };
    }
    else if (path.endsWith("/admin/modelo/")) {
      const m = modelos.find((item) => item.activo)!;
      data = { ...m, imagen_size: 640, confianza: 0.25, um_por_pixel: 1, metricas: {} };
    } else if (path.endsWith("/admin/modelos/predeterminado/activar/") && req.method() === "POST") {
      modelos.forEach((item) => { item.activo = item.id === "predeterminado"; });
      data = modelos[0];
    } else if (path.endsWith("/admin/modelos/predeterminado/") && req.method() === "PATCH") {
      Object.assign(modelos[0], req.postDataJSON());
      data = modelos[0];
    } else throw new Error("Ruta imprevista " + path);
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, status: 200, results: data, count: Array.isArray(data) ? data.length : undefined, next: null }) });
  });

  await page.goto("/admin/modelos");
  await expect(page.getByRole("heading", { name: "Catálogo de modelos" })).toBeVisible();
  const base = page.locator("article").filter({ hasText: "Predeterminado · Django" });
  await expect(base).toBeVisible();
  await expect(base.getByRole("heading", { name: "Modelo base" })).toBeVisible();
  await expect(page.locator("article").filter({ hasText: "Importado · .pt" }).getByRole("heading", { name: "Modelo importado" })).toBeVisible();
  await base.getByRole("button", { name: "Usar este modelo" }).click();
  await expect(base.getByText("ACTIVO", { exact: true })).toBeVisible();

  await base.getByRole("button", { name: "Editar nombre / versión" }).click();
  await base.getByRole("textbox", { name: "Nombre", exact: true }).fill("Modelo calibrado");
  await base.getByRole("textbox", { name: "Versión", exact: true }).fill("v1.1");
  await base.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(base.getByText("Modelo calibrado", { exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Nombre del modelo" }).fill("Modelo nuevo");
  await page.getByRole("textbox", { name: "Versión", exact: true }).fill("v3");
  await page.locator('input[type="file"][accept=".pt"]').setInputFiles({
    name: "nuevo-modelo.pt",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("checkpoint-mock"),
  });
  await page.getByRole("button", { name: "Guardar modelo .pt" }).click();
  await expect(page.getByRole("heading", { name: "Modelo nuevo" })).toBeVisible();
  await expect(base.getByText("ACTIVO", { exact: true })).toBeVisible();
  expect(requests).toContain("POST /api/v1/admin/modelos/predeterminado/activar/");
  expect(requests).toContain("PATCH /api/v1/admin/modelos/predeterminado/");
  expect(requests).toContain("POST /api/v1/admin/modelos/importar/");
  expect(requests.some((value) => value.includes("/admin/entrenamientos/"))).toBe(false);
  expect(requests.some((value) => value.includes("/admin/datasets/"))).toBe(false);
});
