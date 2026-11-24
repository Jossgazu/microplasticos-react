import { expect, test, type Route } from "@playwright/test";

test.use({ channel: "chrome" });

const administrador = {
  id_usuario: 1,
  username: "admin-reporte",
  email: "admin-reporte@example.com",
  nombres: "Admin",
  apellidos: "Reporte",
  nombre_completo: "Admin Reporte",
  rol: "ADMINISTRADOR",
  activo: true,
  fecha_registro: "2026-11-10T08:00:00-05:00",
};

const propietario = {
  id_usuario: 42,
  username: "usuario-dueño",
  nombre_completo: "Investigador Propietario",
  email: "investigador@example.com",
};

const dataset = {
  id_dataset: 9,
  nombre: "LOTE-OTRO-USUARIO",
  version: "lote-admin09",
  id_muestra: 9,
  codigo: "LOTE-OTRO-USUARIO",
  punto_monitoreo: "Carumas",
  fecha_colecta: "2026-11-10",
  fecha_registro: "2026-11-10T09:00:00-05:00",
  latitud: null,
  longitud: null,
  observaciones: "",
  total_imagenes: 2,
  total_analisis: 2,
  total_particulas: 2,
  estado: "COMPLETADO",
  estados: { COMPLETADO: 2, ERROR: 0, EN_COLA: 0, EN_PROCESO: 0 },
  ultima_fecha: "2026-11-10T09:00:00-05:00",
  preview_url: "/api/v1/private-media/analisis/92/anotada/",
  imagen_reciente: null,
  usuario: propietario,
};

const imagenes = [91, 92].map((id) => ({
  id_analisis: id,
  fecha_analisis: "2026-11-10T09:01:00-05:00",
  estado: "COMPLETADO",
  modelo_version: "YOLO11-qa",
  total_particulas: 1,
  ruta_imagen_original: `/api/v1/private-media/analisis/${id}/original/`,
  ruta_imagen_segmentada: `/api/v1/private-media/analisis/${id}/anotada/`,
  canal_led: "BLANCO",
}));

async function imagenPrivada(route: Route): Promise<boolean> {
  const match = new URL(route.request().url()).pathname.match(
    /^\/api\/v1\/private-media\/analisis\/(91|92)\/(original|anotada)\/(?:thumb\/|preview\/)?$/,
  );
  if (!match) return false;
  expect(route.request().headers().authorization).toBe("Bearer token-administrador");
  await route.fulfill({
    status: 200,
    contentType: "image/svg+xml",
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><text x="2" y="20">${match[1]}-${match[2]}</text></svg>`,
  });
  return true;
}

test("administrador abre informe consolidado e individual de datasets de otros usuarios", async ({ page }) => {
  const endpoints: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    endpoints.push(url.pathname);
    if (await imagenPrivada(route)) return;

    let results: unknown;
    let count: number | undefined;
    if (url.pathname.endsWith("/auth/csrf/")) {
      results = { csrfToken: "csrf-admin" };
    } else if (url.pathname.endsWith("/auth/token/refresh/")) {
      results = { access: "token-administrador", user: administrador };
    } else if (url.pathname.endsWith("/auth/perfil/")) {
      results = administrador;
    } else if (url.pathname.endsWith("/admin/datasets-analisis/")) {
      results = [dataset];
      count = 1;
    } else if (url.pathname.endsWith("/admin/datasets-analisis/9/")) {
      results = { ...dataset, analisis: imagenes };
    } else if (url.pathname.endsWith("/admin/datasets-analisis/9/reporte/")) {
      // Compatibilidad con el backend anterior: el lote y sus análisis se cargan
      // por separado únicamente cuando el endpoint agrupado no está disponible.
      await route.fulfill({ status: 404, json: { detail: "Not found." } });
      return;
    } else {
      const match = url.pathname.match(/\/analisis\/(91|92)\/$/);
      if (!match) throw new Error(`Endpoint imprevisto: ${url.pathname}`);
      const id = Number(match[1]);
      const imagen = imagenes.find((item) => item.id_analisis === id)!;
      results = {
        ...imagen,
        muestra: {
          id_muestra: dataset.id_muestra,
          codigo: dataset.codigo,
          punto_monitoreo: dataset.punto_monitoreo,
          fecha_colecta: dataset.fecha_colecta,
        },
        resumen: { total: 1, fibra: 1, fragmento: 0, confianza_media: 0.95 },
        tiempo_procesamiento_s: "2.10",
        particulas: [{
          id_particula: id * 10,
          area_um2: "200.00",
          perimetro_um: "60.00",
          circularidad: "0.7000",
          convexidad: "0.8000",
          clase_n1: "NO_DETERMINADO",
          confianza_n1: null,
          clase_n2: null,
          confianza_n2: null,
          clase_n3: "ROJO",
          confianza_n3: null,
          clase_n4: "FIBRA",
          confianza_n4: "0.9500",
          bbox_xyxy: [0, 0, 10, 20],
          segmentacion_xy: [[0, 0], [10, 0], [10, 20], [0, 20]],
          color_rgb: [230, 20, 10],
          fuente_color: "MASCARA",
          escala_um_por_pixel: "1.000000",
        }],
      };
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, status: 200, results, count, next: null, previous: null }),
    });
  });

  await page.goto("/admin/datasets-analisis");
  await expect(page.getByRole("heading", { name: "LOTE-OTRO-USUARIO" })).toBeVisible();
  await expect(page.getByText(/Investigador Propietario/).first()).toBeVisible();

  // Reporte del lote: el admin no necesita expandir ni ser propietario.
  await page.getByRole("button", { name: "Ver reporte", exact: true }).click();
  await expect(page).toHaveURL(/\/reporte\?dataset=9$/);
  await expect(page.getByRole("heading", { name: "Detalle de detecciones" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Longitud de caja (µm*)" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Imagen del análisis 91" })).toHaveAttribute("src", /^blob:/);
  await expect(page.getByText("RGB(230, 20, 10)").first()).toBeVisible();
  await page.getByRole("button", { name: "#910", exact: true }).click();
  await expect(page.getByLabel("Contorno de segmentación seleccionado")).toBeVisible();
  await expect(page.getByText(/Ver coordenadas de segmentación \(4 vértices/)).toBeVisible();
  expect(endpoints).toContain("/api/v1/analisis/91/");
  expect(endpoints).toContain("/api/v1/analisis/92/");
  expect(endpoints).toContain("/api/v1/admin/datasets-analisis/9/reporte/");

  // Reporte individual: accesible también dentro del dataset administrativo.
  await page.goto("/admin/datasets-analisis");
  await page.getByRole("button", { name: "Ver 2 imágenes" }).click();
  await page.getByRole("button", { name: "Ver reporte de imagen" }).first().click();
  await expect(page).toHaveURL(/\/reporte\?ids=91$/);
  await expect(page.getByRole("heading", { name: "Detalle de detecciones" })).toBeVisible();
});
