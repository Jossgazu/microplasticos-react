// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, descargarReportePdf, guardarSesion, limpiarSesion, type Usuario } from "./api";

const fakeUser: Usuario = {
  id_usuario: 23,
  username: "qa_pdf",
  email: "pdf@example.invalid",
  nombres: "Prueba",
  apellidos: "PDF",
  nombre_completo: "Prueba PDF",
  rol: "INVESTIGADOR",
  activo: true,
  fecha_registro: "2026-11-01T00:00:00Z",
};

const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:pdf-test");
const revokeObjectURL = vi.fn();
const click = vi.fn();
const pdfBytes = new Blob(["%PDF-1.7\n%%EOF"], { type: "application/pdf" });

function mockFetch() {
  return vi.mocked(fetch);
}

beforeEach(() => {
  vi.resetAllMocks();
  guardarSesion({ access: "jwt-ficticio-en-memoria", user: fakeUser });
  vi.stubGlobal("fetch", vi.fn());
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: createObjectURL,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: revokeObjectURL,
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(click);
});

afterEach(() => {
  vi.useRealTimers();
  limpiarSesion();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function pdfResponse() {
  return new Response(pdfBytes, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="reporte.pdf"',
    },
  });
}

function expectAuthorizedRequest(expectedPath: string) {
  expect(mockFetch()).toHaveBeenCalledTimes(1);
  const [url, options] = mockFetch().mock.calls[0] as [string, RequestInit];
  expect(url).toBe(expectedPath);
  expect(options.method ?? "GET").toBe("GET");
  expect(options.credentials).toBe("include");
  expect(options.cache).toBe("no-store");
  expect(new Headers(options.headers).get("Authorization")).toBe("Bearer jwt-ficticio-en-memoria");
  expect(new Headers(options.headers).get("Accept")).toBe("application/pdf");
}

describe("descargarReportePdf: descarga real autenticada y sin URLs arbitrarias", () => {
  it("genera PDF de un único análisis con un nombre seguro y limpia el ObjectURL", async () => {
    vi.useFakeTimers();
    mockFetch().mockResolvedValueOnce(pdfResponse());

    await descargarReportePdf({ analisisIds: [19] });

    expectAuthorizedRequest("/api/v1/resultados/exportar/pdf/?analisis_ids=19");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect((createObjectURL.mock.calls[0][0] as Blob).size).toBeGreaterThan(0);
    expect(click).toHaveBeenCalledTimes(1);
    expect(click.mock.instances[0].download).toBe("reporte_analisis_19.pdf");
    expect(click.mock.instances[0].href).toBe("blob:pdf-test");
    expect(document.querySelectorAll('a[href="blob:pdf-test"]')).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:pdf-test");
  });

  it("serializa varios IDs exclusivamente en la ruta fija autenticada y asigna nombre consolidado", async () => {
    vi.useFakeTimers();
    mockFetch().mockResolvedValueOnce(pdfResponse());

    await descargarReportePdf({ analisisIds: [1, 2, 31] });

    expectAuthorizedRequest("/api/v1/resultados/exportar/pdf/?analisis_ids=1%2C2%2C31");
    expect(click.mock.instances[0].download).toBe("reporte_analisis_seleccionados.pdf");
    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:pdf-test");
  });

  it.each([
    [],
    [0],
    [-1],
    [1, 2.4],
    [Number.NaN],
    [Number.POSITIVE_INFINITY],
    [Number.MAX_SAFE_INTEGER + 1],
  ].map((ids) => ({ ids })))("rechaza IDs inválidos sin efectuar ninguna petición ni iniciar descarga: $ids", async ({ ids }) => {
    await expect(descargarReportePdf({ analisisIds: ids })).rejects.toBeInstanceOf(ApiError);
    expect(mockFetch()).not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it.each([401, 403, 404, 500])("ante HTTP %i propaga el error sin abrir ni descargar PDF", async (status) => {
    mockFetch().mockResolvedValueOnce(new Response(
      JSON.stringify({ success: false, status, error: "Exportación denegada" }),
      { status, headers: { "Content-Type": "application/json" } },
    ));
    // Un 401 inicia la recuperación de refresh de fetchApi, que puede usar CSRF.
    if (status === 401) {
      mockFetch().mockImplementationOnce(async (url) => {
        expect(String(url)).toContain("/auth/csrf/");
        return new Response("{}", { status: 403 });
      });
    }

    await expect(descargarReportePdf({ analisisIds: [10] })).rejects.toBeInstanceOf(ApiError);
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it("rechaza HTML/error disfrazado de respuesta exitosa y no descarga", async () => {
    mockFetch().mockResolvedValueOnce(new Response("<html>Error</html>", {
      status: 200,
      headers: { "Content-Type": "text/html" },
    }));

    await expect(descargarReportePdf({ analisisIds: [10] })).rejects.toMatchObject({
      name: "ApiError",
      status: 502,
    });
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it("rechaza respuesta PDF vacía y no genera un enlace inútil", async () => {
    mockFetch().mockResolvedValueOnce(new Response(null, {
      status: 200,
      headers: { "Content-Type": "application/pdf" },
    }));

    await expect(descargarReportePdf({ analisisIds: [10] })).rejects.toMatchObject({
      name: "ApiError",
      status: 502,
    });
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it("retira el enlace y libera el ObjectURL aunque el clic de descarga falle", async () => {
    vi.useFakeTimers();
    mockFetch().mockResolvedValueOnce(pdfResponse());
    click.mockImplementationOnce(() => { throw new Error("clic no disponible"); });

    await expect(descargarReportePdf({ analisisIds: [8] })).rejects.toThrow("clic no disponible");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('a[href="blob:pdf-test"]')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:pdf-test");
  });
});
