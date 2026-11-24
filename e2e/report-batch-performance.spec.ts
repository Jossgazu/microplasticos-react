import { expect, test } from "@playwright/test";

test.use({ channel: "chrome" });

const user = {
  id_usuario: 7, username: "qa-lotes", email: "qa@example.com", nombres: "QA",
  apellidos: "Lotes", nombre_completo: "QA Lotes", rol: "INVESTIGADOR",
  activo: true, fecha_registro: "2026-11-10T08:00:00-05:00",
};
const muestra = {
  id_muestra: 35, codigo: "QA-RENDIMIENTO", punto_monitoreo: "Carumas",
  fecha_colecta: "2026-11-10",
};
const datasetId = 19;
const lotePath = `/api/v1/datasets-analisis/${datasetId}/reporte/`;
const exportPath = `/api/v1/datasets-analisis/${datasetId}/exportar/`;
const sourceWidth = 4000;
const sourceHeight = 3000;
// WebP reales lossless de 400x300 y 1200x900 (raster uniforme sintético).
const webpThumb = Buffer.from("UklGRigAAABXRUJQVlA4TBwAAAAvj8FKAAfQ7na3u/8BAUnS//9kRP8z/vOf/2cK", "base64");
const webpPreview = Buffer.from("UklGRlAAAABXRUJQVlA4TEMAAAAvr8TgAAfQ7na3u/8BAEX6/58i+p/63//+97///e9///vf//73v//973//+9///ve///3vf//73//+97///e9//9sNAA==", "base64");

function fixture(total: number) {
  const details = Array.from({ length: total }, (_, index) => {
    const id = 1000 + total - index; // orden descendente del contrato backend
    return {
      id_analisis: id, id_dataset: datasetId, muestra, estado: "COMPLETADO",
      fecha_analisis: "2026-11-10T09:00:00-05:00", nombre_archivo_original: `LC C${index + 1}.png`,
      modelo_version: "YOLO11-qa", id_tarea: null, canal_led: "BLANCO",
      ruta_imagen_original: `/api/v1/private-media/analisis/${id}/original/`,
      ruta_imagen_segmentada: `/api/v1/private-media/analisis/${id}/anotada/`,
      tiempo_procesamiento_s: "2.10", total_particulas: 2,
      resumen: { total: 2, fibra: 2, fragmento: 0, confianza_media: 0.95 },
      particulas: [1, 2].map(n => ({
        id_particula: id * 10 + n, area_um2: "200.00", perimetro_um: "60.00",
        circularidad: "0.7000", convexidad: "0.8000", clase_n1: "NO_DETERMINADO",
        confianza_n1: null, clase_n2: null, confianza_n2: null, clase_n3: "ROJO",
        confianza_n3: null, clase_n4: "FIBRA", confianza_n4: "0.9500",
        bbox_xyxy: [1000 * n, 1000, 1000 * n + 400, 1500],
        segmentacion_xy: [[1000 * n, 1000], [1000 * n + 400, 1000], [1000 * n + 400, 1500]],
        color_rgb: [230, 20, 10], fuente_color: "MASCARA", escala_um_por_pixel: "1.000000",
      })),
      casillas: [],
    };
  });
  const dataset = {
    ...muestra, id_dataset: datasetId, nombre: "Lote rendimiento", version: "lote-qa",
    latitud: null, longitud: null, observaciones: "",
    fecha_registro: "2026-11-10T09:00:00-05:00", total_imagenes: total,
    total_analisis: total, total_particulas: total * 2, estado: "COMPLETADO",
    estados: { COMPLETADO: total, ERROR: 0, EN_COLA: 0, EN_PROCESO: 0 },
    ultima_fecha: "2026-11-10T09:00:00-05:00", preview_url: details[0].ruta_imagen_segmentada,
    imagen_reciente: null, usuario: user,
    analisis: details.map(({ id_analisis, id_dataset, estado, fecha_analisis, modelo_version,
      canal_led, total_particulas, ruta_imagen_original, ruta_imagen_segmentada }) => ({
      id_analisis, id_dataset, estado, fecha_analisis, modelo_version, canal_led, total_particulas,
      ruta_imagen_original, ruta_imagen_segmentada,
    })),
  };
  return { dataset, details };
}

for (const total of [1, 20, 100]) {
  test(`lote de ${total} imágenes: selección inmediata y derivados privados`, async ({ page }, testInfo) => {
    const data = fixture(total);
    const grouped: string[] = [];
    const individual: string[] = [];
    const media: string[] = [];
    const unexpected: string[] = [];
    const exports: unknown[] = [];
    let mediaCompleted = 0;
    let releaseMedia!: () => void;
    // Demora determinista: ninguna imagen termina hasta comprobar que la selección funciona.
    const mediaGate = new Promise<void>(resolve => { releaseMedia = resolve; });
    await page.route("**/api/v1/**", async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const match = path.match(/^\/api\/v1\/private-media\/analisis\/(\d+)\/(original|anotada)\/(?:(thumb|preview)\/)?$/);
      if (match) {
        expect(request.headers().authorization).toBe("Bearer token-qa");
        media.push(path);
        await mediaGate;
        const variant = match[3];
        await new Promise(resolve => setTimeout(resolve, variant === "thumb" ? 120 : variant === "preview" ? 220 : 500));
        const width = variant === "thumb" ? 400 : variant === "preview" ? 1200 : sourceWidth;
        try {
          await route.fulfill({
            status: 200, contentType: variant ? (total === 100 ? "application/octet-stream" : "image/webp") : "image/svg+xml",
            headers: { "X-Image-Width": String(sourceWidth), "X-Image-Height": String(sourceHeight) },
            body: variant === "thumb" ? webpThumb : variant === "preview" ? webpPreview :
              `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width * 3 / 4}"><rect width="100%" height="100%" fill="#ddd"/></svg>`,
          });
          mediaCompleted++;
        } catch {
          // La galería puede cancelar solicitudes al cambiar de página o desmontarse.
        }
        return;
      }
      let results: unknown;
      if (path.endsWith("/auth/csrf/")) results = { csrfToken: "csrf-qa" };
      else if (path.endsWith("/auth/token/refresh/")) results = { access: "token-qa", user };
      else if (path.endsWith("/auth/perfil/")) results = user;
      else if (path === lotePath && request.method() === "GET") {
        expect(request.headers().authorization).toBe("Bearer token-qa");
        grouped.push(path);
        await new Promise(resolve => setTimeout(resolve, 100));
        results = data;
      } else if (/\/api\/v1\/analisis\/\d+\/$/.test(path)) {
        individual.push(path);
        results = data.details.find(d => path.endsWith(`/${d.id_analisis}/`));
      } else if (path === exportPath && request.method() === "POST") {
        expect(request.headers().authorization).toBe("Bearer token-qa");
        exports.push(request.postDataJSON());
        await route.fulfill({ status: 200, contentType: "text/csv", body: "fixture;csv\n" });
        return;
      } else {
        unexpected.push(path);
        await route.fulfill({ status: 404, json: { detail: "Mock endpoint no disponible" } });
        return;
      }
      await route.fulfill({ status: 200, json: { success: true, status: 200, results } });
    });

    const metrics: Record<string, number> = {};
    const start = Date.now();
    const expectedIds = data.details.flatMap(d => d.particulas.map(p => p.id_particula));
    const selected = (count: number) => page.getByText(`${count} de ${total * 2} detecciones seleccionadas para exportación`, { exact: true });
    const gallery = page.getByRole("region", { name: "Revisión rápida del lote" });
    const originalRequests = () => media.filter(path => /\/(original|anotada)\/$/.test(path));

    try {
      await page.goto(`/reporte?dataset=${datasetId}`, { waitUntil: "domcontentloaded" });
      await expect(selected(total * 2)).toBeVisible();
      metrics.seleccionInicialMs = Date.now() - start;
      await expect.poll(() => media.length).toBeGreaterThan(0);
      expect(mediaCompleted).toBe(0);
      const selectionStart = Date.now();
      if (total > 1) {
        await expect(gallery.getByRole("article")).toHaveCount(12);
        await expect(gallery.getByRole("checkbox", { name: "Incluir toda la imagen 1 desde galería", exact: true })).toBeChecked();
        await gallery.getByRole("checkbox", { name: "Incluir toda la imagen 2 desde galería", exact: true }).uncheck();
        await expect(selected(total * 2 - 2)).toBeVisible();
        await gallery.getByRole("button", { name: "Siguiente galería" }).click();
        await expect(gallery.getByRole("article")).toHaveCount(Math.min(12, total - 12));
        await expect(gallery.getByText(`Imágenes 13–${Math.min(24, total)} de ${total}`)).toBeVisible();
        await gallery.getByRole("checkbox", { name: "Incluir toda la imagen 13 desde galería", exact: true }).uncheck();
        await expect(selected(total * 2 - 4)).toBeVisible();
        expectedIds.splice(24, 2);
        expectedIds.splice(2, 2);
        await gallery.getByRole("button", { name: "Anterior galería" }).click();
        await expect(gallery.getByRole("article")).toHaveCount(12);
        await expect(gallery.getByRole("checkbox", { name: "Incluir toda la imagen 2 desde galería", exact: true })).not.toBeChecked();
      } else {
        await expect(gallery).toHaveCount(0);
        await page.getByRole("button", { name: "Excluir todas de esta imagen" }).click();
        await expect(selected(0)).toBeVisible();
        await page.getByRole("button", { name: "Incluir todas de esta imagen" }).click();
        await expect(selected(2)).toBeVisible();
      }
      metrics.interaccionSeleccionMs = Date.now() - selectionStart;
      expect(mediaCompleted).toBe(0);
      expect(originalRequests()).toEqual([]);
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "CSV de selección" }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/\.csv$/);
      expect(exports).toEqual([{ formato: "csv", particula_ids: expectedIds }]);
      expect(mediaCompleted).toBe(0);

      const releaseTime = Date.now();
      releaseMedia();
      const viewer = page.getByRole("img", { name: `Imagen del análisis ${data.details[0].id_analisis}`, exact: true });
      await expect(viewer).toHaveAttribute("src", /^blob:/);
      await expect(viewer).toHaveJSProperty("naturalWidth", 1200);
      await expect(page.getByTestId("capa-particulas")).toHaveAttribute("viewBox", `0 0 ${sourceWidth} ${sourceHeight}`);
      await expect(page.getByTestId("capa-particulas").locator('rect[data-overlay="bbox"]').first()).toHaveAttribute("x", "1000");
      metrics.previewTrasLiberarMs = Date.now() - releaseTime;
      if (total > 1) {
        await expect(gallery.getByRole("img", { name: /^Miniatura de imagen / })).toHaveCount(12);
        await expect(gallery.getByRole("img", { name: "Miniatura de imagen 1", exact: true })).toHaveJSProperty("naturalWidth", 400);
      }
      // Cambiar a la imagen original a escala de ajuste sigue usando su preview.
      await page.getByRole("button", { name: "Original", exact: true }).click();
      await expect.poll(() => media.includes(data.details[0].ruta_imagen_original + "preview/")).toBe(true);
      await expect(viewer).toHaveJSProperty("naturalWidth", 1200);
      await expect(page.getByTestId("capa-particulas")).toHaveAttribute("viewBox", `0 0 ${sourceWidth} ${sourceHeight}`);
      expect(originalRequests()).toEqual([]);
      const zoomStart = Date.now();
      await page.getByRole("button", { name: "Ampliar", exact: true }).click();
      await expect(viewer).toHaveJSProperty("naturalWidth", sourceWidth);
      await expect(page.getByTestId("capa-particulas")).toHaveAttribute("viewBox", `0 0 ${sourceWidth} ${sourceHeight}`);
      metrics.zoomOriginalMs = Date.now() - zoomStart;
      expect(originalRequests()).toEqual([data.details[0].ruta_imagen_original]);
      expect(grouped).toEqual([lotePath]);
      expect(individual).toEqual([]);
      expect(unexpected).toEqual([]);
    } finally {
      releaseMedia();
      const report = { imagenes: total, ...metrics, getAgrupados: grouped.length, getIndividuales: individual.length,
        mediaSolicitadas: media.length, originalesCompletosSolicitados: originalRequests().length };
      console.log("Mediciones locales Chrome con API y latencias simuladas (no producción):", JSON.stringify(report));
      await testInfo.attach("mediciones-locales.json", { body: JSON.stringify(report, null, 2), contentType: "application/json" });
    }
  });
}
