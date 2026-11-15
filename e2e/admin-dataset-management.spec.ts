import { expect, test } from "@playwright/test";

test.use({ channel: "chrome" });

const administrador = {
  id_usuario: 1,
  username: "admin-pruebas",
  email: "admin@example.com",
  nombres: "Admin",
  apellidos: "QA",
  nombre_completo: "Admin QA",
  rol: "ADMINISTRADOR",
  activo: true,
  fecha_registro: "2026-11-06T12:00:00Z",
};

const propietario = {
  id_usuario: 72,
  username: "investigador-72",
  nombre_completo: "Investigador Externo",
  email: "investigador@example.com",
};

const dataset = {
  id_dataset: 9,
  nombre: "Lote de análisis LOTE-OTRO",
  version: "lote-a1b2c3d4",
  id_muestra: 9,
  codigo: "LOTE-OTRO",
  punto_monitoreo: "Carumas",
  fecha_colecta: "2026-11-05",
  latitud: "-16.720000",
  longitud: "-70.690000",
  observaciones: "Antes de editar",
  fecha_registro: "2026-11-06T12:00:00Z",
  total_imagenes: 2,
  total_analisis: 2,
  total_particulas: 5,
  estado: "COMPLETADO",
  estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 2, ERROR: 0 },
  ultima_fecha: "2026-11-06T12:00:00Z",
  preview_url: null,
  imagen_reciente: null,
  usuario: propietario,
};

type Registro = typeof dataset;
type Modificacion = Partial<Registro>;

async function montarAdmin(
  page: import("@playwright/test").Page,
  handlers: {
    patch?: (body: Modificacion) => { status: number; results?: unknown; error?: unknown };
    delete?: () => { status: number; results?: unknown; error?: unknown };
  } = {},
) {
  let datasets: Registro[] = [structuredClone(dataset)];
  const requests: { method: string; url: string; body?: Modificacion }[] = [];
  await page.addInitScript((usuario) => {
    localStorage.setItem("microplasticos.auth.v1", JSON.stringify({
      access: "token-test", refresh: "token-refresh", user: usuario,
    }));
  }, administrador);

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const isList = url.pathname.endsWith("/admin/datasets-analisis/");
    const isDetail = url.pathname.endsWith("/admin/datasets-analisis/9/");
    const body = request.postDataJSON() as Modificacion | undefined;
    requests.push({ method: request.method(), url: url.pathname + url.search, body });
    let status = 200;
    let results: unknown = [];
    let error: unknown;
    if (url.pathname.endsWith("/auth/csrf/")) {
      results = { csrfToken: "csrf-test" };
    } else if (url.pathname.endsWith("/auth/token/refresh/")) {
      results = { access: "token-test", user: administrador };
    } else if (url.pathname.endsWith("/auth/perfil/")) {
      results = administrador;
    } else if (isList && request.method() === "GET") {
      results = datasets;
    } else if (isDetail && request.method() === "PATCH") {
      const response = handlers.patch?.(body || {}) || {
        status: 200, results: { ...datasets[0], ...body, analisis: [] },
      };
      status = response.status;
      results = response.results;
      error = response.error;
      if (status === 200 && datasets[0]) datasets = [{ ...datasets[0], ...body }];
      if (status === 404) datasets = [];
    } else if (isDetail && request.method() === "DELETE") {
      const response = handlers.delete?.() || {
        status: 200,
        results: { id_muestra: 9, eliminado: true, analisis_eliminados: 2, particulas_eliminadas: 5, archivos_programados: 4 },
      };
      status = response.status;
      results = response.results;
      error = response.error;
      if (status === 200 || status === 204 || status === 404) datasets = [];
    } else {
      throw new Error(`Ruta no esperada: ${request.method()} ${url.pathname}`);
    }
    await route.fulfill({
      status,
      contentType: "application/json",
      body: status === 204 ? "" : JSON.stringify({
        success: status < 400,
        status,
        results,
        error,
        count: isList ? datasets.length : undefined,
        next: null,
        previous: null,
      }),
    });
  });

  await page.goto("/admin/datasets-analisis");
  await expect(page.getByRole("heading", { name: "LOTE-OTRO", exact: true })).toBeVisible();
  return requests;
}

test("administrador edita dataset de otro usuario y refresca la consulta global", async ({ page }) => {
  const requests = await montarAdmin(page);
  expect(requests.some(({ url }) => url.includes("/admin/datasets-analisis/") && url.includes("?usuario="))).toBe(false);

  await page.getByRole("button", { name: "Editar dataset LOTE-OTRO" }).click();
  const form = page.getByRole("form", { name: "Editar datos de LOTE-OTRO" });
  await expect(form.getByText(/Investigador Externo/)).toBeVisible();
  await form.getByLabel(/Código de muestra/).fill("LOTE-EDITADO");
  await form.getByLabel(/Punto de monitoreo/).fill("Calacoa");
  await form.getByLabel(/Observaciones/).fill("Editado por administrador");
  await form.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(page.getByText("Dataset «LOTE-EDITADO» actualizado correctamente.")).toBeVisible();
  await expect(page.getByText("LOTE-EDITADO", { exact: true })).toBeVisible();
  const mutation = requests.find((entry) => entry.method === "PATCH");
  expect(mutation?.url).toBe("/api/v1/admin/datasets-analisis/9/");
  expect(mutation?.body).toMatchObject({
    codigo: "LOTE-EDITADO",
    punto_monitoreo: "Calacoa",
    observaciones: "Editado por administrador",
  });
  expect(requests.filter((entry) => entry.method === "GET" && entry.url.includes("/admin/datasets-analisis/")).length).toBeGreaterThan(1);
});

test("eliminación requiere código exacto y presenta recuentos reales del servidor", async ({ page }) => {
  const requests = await montarAdmin(page);
  await page.getByRole("button", { name: "Eliminar dataset LOTE-OTRO" }).click();
  const dialog = page.getByRole("dialog", { name: "Eliminar dataset «LOTE-OTRO»" });
  await expect(dialog.getByText(/no se puede deshacer/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Eliminar definitivamente" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancelar eliminación" }).click();
  expect(requests.some((entry) => entry.method === "DELETE")).toBe(false);

  await page.getByRole("button", { name: "Eliminar dataset LOTE-OTRO" }).click();
  await dialog.getByRole("textbox", { name: "Confirmar código del dataset" }).fill("LOTE-OTRO");
  await dialog.getByRole("button", { name: "Eliminar definitivamente" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /2 análisis y 5 partículas eliminados/ })).toBeVisible();
  await expect(page.getByText("No se encontraron datasets.")).toBeVisible();
  expect(requests.filter((entry) => entry.method === "DELETE")).toHaveLength(1);
});

test("conflicto 409 detiene la eliminación y muestra explicación dentro del diálogo", async ({ page }) => {
  const requests = await montarAdmin(page, {
    delete: () => ({ status: 409, error: { detail: ["Hay tareas en ejecución."] } }),
  });
  await page.getByRole("button", { name: "Eliminar dataset LOTE-OTRO" }).click();
  const dialog = page.getByRole("dialog", { name: "Eliminar dataset «LOTE-OTRO»" });
  await dialog.getByRole("textbox", { name: "Confirmar código del dataset" }).fill("LOTE-OTRO");
  await dialog.getByRole("button", { name: "Eliminar definitivamente" }).click();
  await expect(dialog.getByRole("alert")).toContainText("tareas o recursos en uso");
  await expect(page.getByRole("heading", { name: "LOTE-OTRO", exact: true })).toBeVisible();
  expect(requests.filter((entry) => entry.method === "DELETE")).toHaveLength(1);
});

test("404 en PATCH cierra el formulario y actualiza el listado", async ({ page }) => {
  await montarAdmin(page, {
    patch: () => ({ status: 404, error: { detail: "No existe la muestra." } }),
  });
  await page.getByRole("button", { name: "Editar dataset LOTE-OTRO" }).click();
  await page.getByRole("form", { name: "Editar datos de LOTE-OTRO" })
    .getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("alert").first()).toContainText("ya no existe");
  await expect(page.getByRole("form", { name: "Editar datos de LOTE-OTRO" })).not.toBeVisible();
  await expect(page.getByText("No se encontraron datasets.")).toBeVisible();
});

test("403 al editar informa ausencia de permisos y no altera el dataset", async ({ page }) => {
  await montarAdmin(page, {
    patch: () => ({ status: 403, error: { detail: "Permiso denegado." } }),
  });
  await page.getByRole("button", { name: "Editar dataset LOTE-OTRO" }).click();
  await page.getByRole("form", { name: "Editar datos de LOTE-OTRO" })
    .getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("alert").first()).toContainText("No tienes permisos de administrador");
  await expect(page.getByRole("heading", { name: "LOTE-OTRO", exact: true })).toBeVisible();
});

test("404 al eliminar elimina el diálogo y recupera la lista actual", async ({ page }) => {
  await montarAdmin(page, {
    delete: () => ({ status: 404, error: { detail: "Este dataset ya fue eliminado." } }),
  });
  await page.getByRole("button", { name: "Eliminar dataset LOTE-OTRO" }).click();
  const dialog = page.getByRole("dialog", { name: "Eliminar dataset «LOTE-OTRO»" });
  await dialog.getByRole("textbox", { name: "Confirmar código del dataset" }).fill("LOTE-OTRO");
  await dialog.getByRole("button", { name: "Eliminar definitivamente" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("alert").first()).toContainText("ya no existe");
  await expect(page.getByText("No se encontraron datasets.")).toBeVisible();
});
