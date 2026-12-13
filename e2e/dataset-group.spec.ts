import { expect, test, type Page, type Route } from "@playwright/test";

test.use({ channel: "chrome" });

async function simularRestauracionSesion(route: Route): Promise<boolean> {
  const pathname = new URL(route.request().url()).pathname;
  const results = pathname.endsWith("/auth/csrf/")
    ? { csrfToken: "csrf-qa" }
    : pathname.endsWith("/auth/token/refresh/")
      ? { access: "mock-access" }
      : null;
  if (!results) return false;
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true, status: 200, results }),
  });
  return true;
}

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

const rutaImagenPrivada = (id: number, vista: "original" | "anotada") =>
  `/api/v1/private-media/analisis/${id}/${vista}/`;

// Las imágenes reales no son URLs públicas: fetchApi envía Bearer, recibe
// image/* y el componente crea un blob: temporal para el elemento <img>.
async function simularImagenPrivada(route: Route): Promise<boolean> {
  const path = new URL(route.request().url()).pathname;
  const match = path.match(/^\/api\/v1\/private-media\/analisis\/(\d+)\/(original|anotada)\/(?:thumb\/|preview\/)?$/);
  if (!match) return false;
  expect(route.request().headers().authorization).toBe("Bearer mock-access");
  const [, id, vista] = match;
  await route.fulfill({
    status: 200,
    contentType: "image/svg+xml",
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><text x="5" y="35">${vista}-${id}</text></svg>`,
  });
  return true;
}

async function comprobarImagenPrivada(page: Page, alt: string, contenido: string) {
  const imagen = page.getByRole("img", { name: alt, exact: true });
  await expect(imagen).toHaveAttribute("src", /^blob:/);
  await expect(imagen).toHaveJSProperty("naturalWidth", 120);
  const svg = await imagen.evaluate(async (elemento: HTMLImageElement) =>
    (await fetch(elemento.src)).text(),
  );
  expect(svg).toContain(contenido);
}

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
    ruta_imagen_original: rutaImagenPrivada(id, "original"),
    ruta_imagen_segmentada: rutaImagenPrivada(id, "anotada"),
  };
});

const dataset = {
  id_dataset: 7,
  nombre: "LOTE-20-QA",
  version: "lote-caso20",
  id_muestra: 7,
  codigo: "LOTE-20-QA",
  punto_monitoreo: "Laboratorio E2E",
  latitud: "-16.409047",
  longitud: "-71.537451",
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

test("descarga en ZIP las imágenes anotadas del dataset con detecciones", async ({ page }, testInfo) => {
  const solicitadas: string[] = [];
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aN8AAAAASUVORK5CYII=", "base64");
  const analisis = [imagenes[0], { ...imagenes[1], total_particulas: 0 }, imagenes[2], { ...imagenes[3], estado: "ERROR" }];
  let faltaArchivo = true;
  await page.route("**/api/v1/**", async (route) => {
    if (await simularRestauracionSesion(route)) return;
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/private-media/")) {
      expect(route.request().headers().authorization).toBe("Bearer mock-access");
      solicitadas.push(path);
      if (faltaArchivo && path === rutaImagenPrivada(3, "anotada")) {
        await route.fulfill({ status: 404 });
      } else {
        await route.fulfill({ contentType: "image/png", body: png });
      }
      return;
    }
    if (path.endsWith("/auth/perfil/")) {
      await route.fulfill({ json: { results: usuario } });
    } else if (path.endsWith("/datasets-analisis/7/")) {
      await route.fulfill({ json: { results: { ...dataset, analisis } } });
    } else {
      expect(path).toMatch(/\/datasets-analisis\/$/);
      await route.fulfill({ json: { results: [dataset], count: 1, next: null, previous: null } });
    }
  });
  await page.goto("/panel");
  const boton = page.getByRole("button", { name: "Descargar imágenes con detecciones (ZIP)" });
  const descargas: string[] = [];
  page.on("download", (download) => descargas.push(download.suggestedFilename()));
  await boton.click();
  await expect(page.getByRole("alert")).toContainText("No se pudo completar el ZIP");
  expect(descargas).toEqual([]);
  faltaArchivo = false;
  const descargaPendiente = page.waitForEvent("download");
  await boton.click();
  const zip = await descargaPendiente;
  expect(zip.suggestedFilename()).toBe("dataset-7-detecciones.zip");
  await zip.saveAs(testInfo.outputPath(zip.suggestedFilename()));
  const archivos = [rutaImagenPrivada(1, "anotada"), rutaImagenPrivada(3, "anotada")];
  expect(solicitadas).toEqual([...archivos, ...archivos]);
});

test("20 imágenes se ven como un solo dataset y cada foto mantiene su imagen anotada", async ({ page }) => {
  const requests: string[] = [];
  const hostOriginalDeDjango = "https://microplasticos.duckdns.org";

  await page.addInitScript((profile) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({
      access: "mock-access", refresh: "mock-refresh", user: profile,
    }));
  }, usuario);

  await page.route("**/api/v1/**", async (route) => {
    if (new URL(route.request().url()).pathname.startsWith("/api/v1/private-media/")) {
      // El backend devuelve URLs absolutas de DuckDNS, pero el navegador debe
      // recuperar los bytes sólo a través del proxy del frontend.
      expect(new URL(route.request().url()).origin).toBe("http://localhost:7100");
    }
    if (await simularImagenPrivada(route)) return;
    if (await simularRestauracionSesion(route)) return;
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
      results = {
        ...dataset,
        analisis: imagenes.map((img) => ({
          ...img,
          ruta_imagen_original: hostOriginalDeDjango + img.ruta_imagen_original,
          ruta_imagen_segmentada: hostOriginalDeDjango + img.ruta_imagen_segmentada,
        })),
      };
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
  await expect(page.getByText("Laboratorio E2E", { exact: true })).toBeVisible();
  await expect(page.getByText(/Lat\. -16\.409047.*Lon\. -71\.537451/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver en Google Maps" })).toHaveAttribute("href", /-16\.409047%2C-71\.537451/);
  await expect(page.getByRole("button", { name: "Ver reporte", exact: true })).toBeVisible();
  const botonImagenes = page.getByRole("button", { name: "Ver 20 imágenes" });
  const botonReporte = page.getByRole("button", { name: "Ver reporte", exact: true });
  await expect(botonImagenes).toHaveCSS("background-color", "rgb(19, 29, 27)");
  await expect(botonReporte).toHaveCSS("background-color", "rgb(12, 95, 84)");
  await expect(botonImagenes).toHaveClass(/focus-visible:ring-2/);
  await expect(botonReporte).toHaveClass(/focus-visible:ring-2/);
  await botonReporte.hover();
  await expect(botonReporte).toHaveCSS("background-color", "rgb(10, 63, 57)");

  await page.getByRole("button", { name: "Ver 20 imágenes" }).click();
  const fotos = page.locator('img[alt^="Resultado del análisis #"]');
  await expect(fotos).toHaveCount(12);
  for (let i = 1; i <= 12; i += 1) {
    await comprobarImagenPrivada(page, `Resultado del análisis #${i}`, `anotada-${i}`);
  }
  const toolbarPrimera = page.locator('[aria-label="Vista de imagen #1"]');
  await toolbarPrimera.getByRole("button", { name: "Original", exact: true }).click();
  await comprobarImagenPrivada(page, "Resultado del análisis #1", "original-1");
  await toolbarPrimera.getByRole("button", { name: "Con detecciones" }).click();
  await comprobarImagenPrivada(page, "Resultado del análisis #1", "anotada-1");
  await page.getByRole("button", { name: "Siguiente galería" }).click();
  await expect(fotos).toHaveCount(8);
  await comprobarImagenPrivada(page, "Resultado del análisis #20", "anotada-20");
  await page.getByRole("button", { name: "Anterior galería" }).click();
  await expect(fotos).toHaveCount(12);
  await expect(page.locator("article").first().getByRole("link", { name: "Anotada", exact: true })).toHaveCount(0);
  await expect(page.locator("article").first().getByRole("link", { name: "Original", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Consultar resultados", exact: true }).click();
  await expect(page.getByText("LOTE-20-QA", { exact: true })).toBeVisible();
  await expect(page.getByRole("table", { name: "Datasets de análisis" })).toBeVisible();
  await page.getByRole("button", { name: "Ver detalles", exact: true }).click();
  await expect(page.getByText("Lote de veinte fotografías", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Tarjetas", exact: true }).click();
  await expect(page.getByRole("table", { name: "Datasets de análisis" })).toHaveCount(0);
  await page.getByRole("button", { name: "Inicio", exact: true }).click();
  await expect(page.getByText("Dataset de análisis #7", { exact: false })).toHaveCount(1);

  expect(requests.filter((value) => /^GET \/api\/v1\/analisis\/\??/.test(value))).toHaveLength(0);
  expect(requests.filter((value) => /^GET \/api\/v1\/muestras\/\??/.test(value))).toHaveLength(0);
  expect(requests.filter((value) => value.includes("/datasets-analisis/7/"))).toHaveLength(1);
  expect(requests.filter((value) => value.includes("/datasets-analisis/") && !value.includes("/7/" )).length).toBeLessThanOrEqual(3);
});

test("acciones del dataset siguen legibles y separadas en móvil; el reporte sin completados está deshabilitado", async ({ page }) => {
  await page.addInitScript((profile) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({
      access: "mock-access", refresh: "mock-refresh", user: profile,
    }));
  }, usuario);
  const sinCompletados = {
    ...dataset,
    total_imagenes: 1,
    total_analisis: 1,
    total_particulas: 0,
    estado: "EN_COLA",
    estados: { EN_COLA: 1, EN_PROCESO: 0, COMPLETADO: 0, ERROR: 0 },
  };
  await page.route("**/api/v1/**", async (route) => {
    if (await simularImagenPrivada(route)) return;
    if (await simularRestauracionSesion(route)) return;
    const pathname = new URL(route.request().url()).pathname;
    const results = pathname.endsWith("/auth/perfil/")
      ? usuario
      : pathname.endsWith("/datasets-analisis/7/")
        ? { ...sinCompletados, analisis: [] }
        : [sinCompletados];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, status: 200, results, count: 1, next: null, previous: null }),
    });
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/panel");
  const botonImagenes = page.getByRole("button", { name: "Ver 1 imágenes" });
  const botonReporte = page.getByRole("button", { name: "Ver reporte", exact: true });
  await expect(botonImagenes).toBeVisible();
  await expect(botonReporte).toBeDisabled();
  await expect(botonReporte).toHaveCSS("background-color", "rgb(236, 232, 222)");
  await expect(botonReporte).toHaveCSS("color", "rgb(70, 81, 77)");
  const cajaImagenes = await botonImagenes.boundingBox();
  const cajaReporte = await botonReporte.boundingBox();
  expect(cajaImagenes).not.toBeNull();
  expect(cajaReporte).not.toBeNull();
  expect(cajaImagenes!.x).toBeGreaterThanOrEqual(0);
  expect(cajaReporte!.y).toBeGreaterThan(cajaImagenes!.y + cajaImagenes!.height - 1);
  expect(cajaImagenes!.width).toBeGreaterThan(250);
  expect(cajaReporte!.width).toBeGreaterThan(250);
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
    if (await simularImagenPrivada(route)) return;
    if (await simularRestauracionSesion(route)) return;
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
  await comprobarImagenPrivada(page, "Resultado del análisis #1", "original-1");
});

test("análisis terminado con cero detecciones enseña la original y deshabilita la anotada", async ({ page }) => {
  await page.addInitScript((profile) => {
    window.localStorage.setItem("microplasticos.auth.v1", JSON.stringify({ access: "mock-access", refresh: "mock-refresh", user: profile }));
  }, usuario);

  const sinDetecciones = { ...imagenes[0], total_particulas: 0 };
  const agrupado = { ...dataset, total_imagenes: 1, total_analisis: 1, total_particulas: 0,
    estados: { EN_COLA: 0, EN_PROCESO: 0, COMPLETADO: 1, ERROR: 0 } };
  await page.route("**/api/v1/**", async (route) => {
    if (await simularImagenPrivada(route)) return;
    if (await simularRestauracionSesion(route)) return;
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
  await comprobarImagenPrivada(page, "Resultado del análisis #1", "original-1");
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
    id_dataset: 8,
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
    if (await simularImagenPrivada(route)) return;
    if (await simularRestauracionSesion(route)) return;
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
  await page.getByRole("button", { name: "Administrar lotes", exact: true }).click();
  await expect(page.getByText("LOTE-ADMIN", { exact: true })).toBeVisible();
  await expect(page.getByText("LOTE-20-QA", { exact: true })).toBeVisible();
  await expect(page.getByText(/@investigador-e2e/)).toBeVisible();
  await page.getByRole("button", { name: "Ver 20 imágenes" }).click();
  await expect(page.locator('img[alt^="Resultado del análisis #"]')).toHaveCount(12);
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
    if (await simularImagenPrivada(route)) return;
    if (await simularRestauracionSesion(route)) return;
    const path = new URL(route.request().url()).pathname;
    const match = path.match(/\/analisis\/(\d+)\/$/);
    let results: unknown;
    let count: number | undefined;
    if (path.endsWith("/auth/perfil/")) {
      results = usuario;
    } else if (path.endsWith("/datasets-analisis/7/")) {
      results = { ...dataset, analisis: imagenes };
    } else if (path.endsWith("/datasets-analisis/7/reporte/")) {
      await route.fulfill({ status: 404, json: { detail: "Endpoint legacy" } });
      return;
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
        total_particulas: id,
        resumen: { total: id, fibra: id, fragmento: 0, confianza_media: null },
        particulas: Array.from({ length: id }, (_, index) => ({
          id_particula: id * 1000 + index,
          area_um2: "100.00",
          perimetro_um: "40.00",
          circularidad: "0.8000",
          convexidad: "0.9000",
          clase_n1: "NO_DETERMINADO",
          confianza_n1: null,
          clase_n2: null,
          confianza_n2: null,
          clase_n3: "ROJO",
          confianza_n3: null,
          clase_n4: "FIBRA",
          confianza_n4: "0.9500",
          bbox_xyxy: [1, 1, 11, 15],
          segmentacion_xy: null,
          color_rgb: [210, 55, 40],
          fuente_color: "CAJA",
          escala_um_por_pixel: "1.000000",
        })),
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
  await comprobarImagenPrivada(page, "Imagen del análisis 1", "anotada-1");

  // Cambiar a original en la primera foto no debe contagiar el modo a las siguientes.
  await page.getByRole("button", { name: "Original", exact: true }).click();
  await comprobarImagenPrivada(page, "Imagen del análisis 1", "original-1");
  for (let id = 2; id <= 20; id += 1) {
    await page.getByRole("button", { name: `Imagen ${id} · ${id} detecciones`, exact: true }).click();
    await comprobarImagenPrivada(page, `Imagen del análisis ${id}`, `anotada-${id}`);
  }
});
