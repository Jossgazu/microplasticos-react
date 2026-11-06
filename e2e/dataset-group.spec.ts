import { expect, test } from "@playwright/test";

const usuario = {
  id_usuario: 101,
  username: "investigador-e2e",
  email: "investigador-e2e@example.com",
  nombres: "Investigador",
  apellidos: "E2E",
  nombre_completo: "Investigador E2E",
  rol: "INVESTIGADOR",
  activo: true,
  fecha_registro: "2026-11-06T10:00:00-05:00",
};

const tinySvg = (label: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><text x="5" y="35">${label}</text></svg>`)}`;

const imagenes = Array.from({ length: 20 }, (_, index) => {
  const id = index + 1;
  return {
    id_analisis: id,
    estado: "COMPLETADO",
    modelo_version: "yolo11m-qa",
    canal_led: "BLANCO",
    fecha_analisis: "2026-11-06T10:00:00-05:00",
    fecha_inicio_procesamiento: "2026-11-06T10:00:01-05:00",
    fecha_fin_procesamiento: "2026-11-06T10:00:05-05:00",
    tiempo_procesamiento_s: "4.0",
    error_procesamiento: "",
    total_particulas: id,
    ruta_imagen_original: `${tinySvg(`original-${id}`)}#original-${id}`,
    ruta_imagen_segmentada: `${tinySvg(`anotada-${id}`)}#anotada-${id}`,
  };
});

const dataset = {
  id_muestra: 7,
  codigo: "LOTE-20-QA",
  punto_monitoreo: "Laboratorio E2E",
  latitud: null,
  longitud: null,
  fecha_colecta: "2026-11-06",
  observaciones: "Lote de veinte fotografías",
  fecha_registro: "2026-11-06T10:00:00-05:00",
  total_imagenes: 20,
  total_analisis: 20,
  total_particulas: 210,
  estado: "COMPLETADO",
  estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 20, ERROR: 0 },
  ultima_fecha: "2026-11-06T10:00:00-05:00",
  preview_url: imagenes[19].ruta_imagen_segmentada,
  imagen_reciente: imagenes[19],
  usuario,
};

test("20 imágenes se ven como un solo dataset y cada foto mantiene su imagen anotada", async ({ page }) => {
  const requests: string[] = [];

  await page.addInitScript((profile) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({
      access: "mock-access", refresh: "mock-refresh", user: profile,
    }));
  }, usuario);

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push(`${request.method()} ${url.pathname}${url.search}`);
    const isDatasetList = url.pathname.endsWith("/datasets-analisis/");
    const isDatasetDetail = url.pathname.endsWith("/datasets-analisis/7/");
    let results: unknown;
    let count: number | undefined;

    if (url.pathname.endsWith("/auth/perfil/")) {
      results = usuario;
    } else if (isDatasetList) {
      results = [dataset];
      count = 1;
    } else if (isDatasetDetail) {
      results = { ...dataset, analisis: imagenes };
    } else {
      throw new Error(`El panel no debería solicitar ${request.method()} ${url.pathname}`);
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, status: 200, results, count, next: null, previous: null }),
    });
  });

  await page.goto("/panel");
  await expect(page.getByText("Panel principal", { exact: true })).toBeVisible();
  await expect(page.getByText("Dataset de análisis #7", { exact: false })).toHaveCount(1);
  await expect(page.getByText("20 imágenes", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Ver reporte", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Ver 20 imágenes" }).click();
  const fotos = page.locator('img[alt^="Resultado del análisis #"]');
  await expect(fotos).toHaveCount(20);
  for (let i = 1; i <= 20; i += 1) {
    await expect(page.getByRole("img", { name: `Resultado del análisis #${i}`, exact: true }))
      .toHaveAttribute("src", new RegExp(`#anotada-${i}$`));
  }
  const toolbarPrimera = page.locator('[aria-label="Vista de imagen #1"]');
  await toolbarPrimera.getByRole("button", { name: "Original", exact: true }).click();
  await expect(page.getByRole("img", { name: "Resultado del análisis #1", exact: true }))
    .toHaveAttribute("src", /#original-1$/);
  await toolbarPrimera.getByRole("button", { name: "Con detecciones" }).click();
  await expect(page.getByRole("img", { name: "Resultado del análisis #1", exact: true }))
    .toHaveAttribute("src", /#anotada-1$/);
  await expect(page.locator("article").first().getByRole("link", { name: "Anotada", exact: true })).toHaveCount(0);
  await expect(page.locator("article").first().getByRole("link", { name: "Original", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Historial", exact: true }).click();
  await expect(page.getByText("LOTE-20-QA", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Panel", exact: true }).click();
  await expect(page.getByText("Dataset de análisis #7", { exact: false })).toHaveCount(1);

  expect(requests.filter((value) => /^GET \/api\/v1\/analisis\/\??/.test(value))).toHaveLength(0);
  expect(requests.filter((value) => /^GET \/api\/v1\/muestras\/\??/.test(value))).toHaveLength(0);
  expect(requests.filter((value) => value.includes("/datasets-analisis/7/"))).toHaveLength(1);
  expect(requests.filter((value) => value.includes("/datasets-analisis/") && !value.includes("/7/" )).length).toBeLessThanOrEqual(3);
});

test("no presenta la original como una imagen anotada cuando la API repite la misma URL", async ({ page }) => {
  await page.addInitScript((profile) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({
      access: "mock-access", refresh: "mock-refresh", user: profile,
    }));
  }, usuario);

  const soloUna = {
    ...dataset,
    total_imagenes: 1,
    total_analisis: 1,
    total_particulas: 1,
    estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 1, ERROR: 0 },
  };
  const imagenSinAnotacion = {
    ...imagenes[0],
    ruta_imagen_segmentada: imagenes[0].ruta_imagen_original,
  };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const results = path.endsWith("/auth/perfil/")
      ? usuario
      : path.endsWith("/datasets-analisis/7/")
        ? { ...soloUna, analisis: [imagenSinAnotacion] }
        : [soloUna];
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      success: true, status: 200, results, count: 1, next: null, previous: null,
    }) });
  });

  await page.goto("/panel");
  await page.getByRole("button", { name: "Ver 1 imágenes" }).click();
  await expect(page.getByRole("button", { name: "Con detecciones" })).toBeDisabled();
  await expect(page.getByText(/La API devolvió la misma ruta para ambas imágenes/)).toBeVisible();
  await expect(page.getByRole("img", { name: "Resultado del análisis #1" }))
    .toHaveAttribute("src", imagenes[0].ruta_imagen_original);
});

test("análisis terminado con cero detecciones enseña la original y deshabilita la anotada", async ({ page }) => {
  await page.addInitScript((profile) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({ access: "mock-access", refresh: "mock-refresh", user: profile }));
  }, usuario);

  const sinDetecciones = { ...imagenes[0], total_particulas: 0 };
  const agrupado = { ...dataset, total_imagenes: 1, total_analisis: 1, total_particulas: 0,
    estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 1, ERROR: 0 } };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const results = path.endsWith("/auth/perfil/") ? usuario
      : path.endsWith("/datasets-analisis/7/") ? { ...agrupado, analisis: [sinDetecciones] }
        : [agrupado];
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      success: true, status: 200, results, count: 1, next: null, previous: null,
    }) });
  });

  await page.goto("/panel");
  await page.getByRole("button", { name: "Ver 1 imágenes" }).click();
  const toolbar = page.locator('[aria-label="Vista de imagen #1"]');
  await expect(toolbar.getByRole("button", { name: "Con detecciones" })).toBeDisabled();
  await expect(toolbar.getByRole("button", { name: "Original", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: "Resultado del análisis #1" })).toHaveAttribute("src", sinDetecciones.ruta_imagen_original);
  await expect(page.locator("strong").filter({ hasText: "0 detecciones" })).toBeVisible();
  await expect(page.getByText("Sin detecciones; vista original")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ver reporte", exact: true })).toBeEnabled();
});

test("el administrador ve datasets de diferentes usuarios sin mezclarlos con los ZIP de entrenamiento", async ({ page }) => {
  const admin = {
    ...usuario,
    id_usuario: 1,
    username: "admin-e2e",
    email: "admin-e2e@example.com",
    nombres: "Admin",
    apellidos: "E2E",
    nombre_completo: "Admin E2E",
    rol: "ADMINISTRADOR",
  };
  const propio = {
    ...dataset,
    id_muestra: 8,
    codigo: "LOTE-ADMIN",
    usuario: admin,
    total_imagenes: 1,
    total_analisis: 1,
    total_particulas: 1,
    estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 1, ERROR: 0 },
  };
  const urls: string[] = [];
  await page.addInitScript((profile) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({
      access: "mock-access", refresh: "mock-refresh", user: profile,
    }));
  }, admin);

  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    urls.push(url.pathname);
    let results: unknown;
    let count: number | undefined;
    if (url.pathname.endsWith("/auth/perfil/")) {
      results = admin;
    } else if (url.pathname.endsWith("/admin/datasets-analisis/7/")) {
      results = { ...dataset, analisis: imagenes };
    } else if (url.pathname.endsWith("/admin/datasets-analisis/")) {
      results = [propio, dataset];
      count = 2;
    } else if (url.pathname.endsWith("/datasets-analisis/")) {
      results = [propio];
      count = 1;
    } else {
      throw new Error(`Ruta inesperada: ${url.pathname}`);
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      success: true, status: 200, results, count, next: null, previous: null,
    }) });
  });

  await page.goto("/panel");
  await expect(page.getByText("Panel principal", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Datasets de análisis", exact: true }).click();
  await expect(page.getByText("LOTE-ADMIN", { exact: true })).toBeVisible();
  await expect(page.getByText("LOTE-20-QA", { exact: true })).toBeVisible();
  await expect(page.getByText(/@investigador-e2e/)).toBeVisible();
  await page.getByRole("button", { name: "Ver 20 imágenes" }).click();
  await expect(page.locator('img[alt^="Resultado del análisis #"]')).toHaveCount(20);
  expect(urls).toContain("/api/v1/admin/datasets-analisis/");
  expect(urls).toContain("/api/v1/admin/datasets-analisis/7/");
  expect(urls.some((url) => url.endsWith("/admin/datasets/"))).toBe(false);
});

test("reporte consolidado muestra anotaciones correctas al cambiar entre las 20 imágenes", async ({ page }) => {
  await page.addInitScript((profile) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({
      access: "mock-access", refresh: "mock-refresh", user: profile,
    }));
  }, usuario);

  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const match = path.match(/\/analisis\/(\d+)\/$/);
    let results: unknown;
    let count: number | undefined;
    if (path.endsWith("/auth/perfil/")) {
      results = usuario;
    } else if (path.endsWith("/datasets-analisis/7/")) {
      results = { ...dataset, analisis: imagenes };
    } else if (path.endsWith("/datasets-analisis/")) {
      results = [dataset];
      count = 1;
    } else if (match) {
      const id = Number(match[1]);
      const imagen = imagenes[id - 1];
      results = {
        ...imagen,
        muestra: {
          id_muestra: dataset.id_muestra,
          codigo: dataset.codigo,
          punto_monitoreo: dataset.punto_monitoreo,
          fecha_colecta: dataset.fecha_colecta,
        },
        total_particulas: 0,
        resumen: { total: 0, fibra: 0, fragmento: 0, confianza_media: null },
        particulas: [],
      };
    } else {
      throw new Error(`Ruta inesperada en reporte: ${path}`);
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      success: true, status: 200, results, count, next: null, previous: null,
    }) });
  });

  await page.goto("/panel");
  // Se abre directamente desde el encabezado, sin expandir primero las fotos.
  await page.getByRole("button", { name: "Ver reporte", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Imagen analizada" })).toBeVisible();
  const foto = (id: number) => page.getByRole("img", { name: `Imagen del análisis ${id}`, exact: true });
  await expect(foto(1)).toHaveAttribute("src", /#anotada-1$/);

  // Cambiar a original en la primera foto no debe contagiar el modo a las siguientes.
  await page.getByRole("button", { name: "Original", exact: true }).click();
  await expect(foto(1)).toHaveAttribute("src", /#original-1$/);
  for (let id = 2; id <= 20; id += 1) {
    await page.getByRole("button", { name: `Imagen ${id} · 0 detecciones`, exact: true }).click();
    await expect(foto(id)).toHaveAttribute("src", new RegExp(`#anotada-${id}$`));
  }
});
