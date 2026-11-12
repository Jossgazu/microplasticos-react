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

describe("descargarReportePdf: PDF de dataset autenticado y sin URLs arbitrarias", () => {
  it("descarga el PDF del dataset con nombre estable y limpia el ObjectURL", async () => {
    vi.useFakeTimers();
    mockFetch().mockResolvedValueOnce(pdfResponse());

    await descargarReportePdf({ datasetId: 19 });

    expectAuthorizedRequest("/api/v1/datasets-analisis/19/reporte/pdf/");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect((createObjectURL.mock.calls[0][0] as Blob).size).toBeGreaterThan(0);
    expect(click).toHaveBeenCalledTimes(1);
    expect(click.mock.instances[0].download).toBe("microplastscan-dataset-19.pdf");
    expect(click.mock.instances[0].href).toBe("blob:pdf-test");
    expect(document.querySelectorAll('a[href="blob:pdf-test"]')).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:pdf-test");
  });

  it("hace una sola petición al dataset, sin query analisis_ids ni enlaces externos", async () => {
    vi.useFakeTimers();
    mockFetch().mockResolvedValueOnce(pdfResponse());

    await descargarReportePdf({ datasetId: 31 });

    expectAuthorizedRequest("/api/v1/datasets-analisis/31/reporte/pdf/");
    expect(mockFetch().mock.calls[0][0]).not.toContain("analisis_ids");
    expect(mockFetch().mock.calls[0][0]).not.toContain("?");
    expect(click.mock.instances[0].download).toBe("microplastscan-dataset-31.pdf");
    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:pdf-test");
  });

  it.each([
    { datasetId: 0 },
    { datasetId: -1 },
    { datasetId: 2.4 },
    { datasetId: Number.NaN },
    { datasetId: Number.POSITIVE_INFINITY },
    { datasetId: Number.MAX_SAFE_INTEGER + 1 },
    { datasetId: undefined as unknown as number },
    { datasetId: "1,2" as unknown as number },
    { datasetId: [1, 2] as unknown as number },
  ])("rechaza datasetId inválido sin efectuar petición ni descarga: $datasetId", async ({ datasetId }) => {
    await expect(descargarReportePdf({ datasetId })).rejects.toBeInstanceOf(ApiError);
    expect(mockFetch()).not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it.each([401, 403, 404, 406, 500])("ante HTTP %i con JSON propaga error sin abrir ni descargar PDF", async (status) => {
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

    await expect(descargarReportePdf({ datasetId: 10 })).rejects.toBeInstanceOf(ApiError);
    if (status !== 401) expectAuthorizedRequest("/api/v1/datasets-analisis/10/reporte/pdf/");
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it("rechaza HTML/error disfrazado de respuesta exitosa y no descarga", async () => {
    mockFetch().mockResolvedValueOnce(new Response("<html>Error</html>", {
      status: 200,
      headers: { "Content-Type": "text/html" },
    }));

    await expect(descargarReportePdf({ datasetId: 10 })).rejects.toMatchObject({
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

    await expect(descargarReportePdf({ datasetId: 10 })).rejects.toMatchObject({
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

    await expect(descargarReportePdf({ datasetId: 8 })).rejects.toThrow("clic no disponible");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('a[href="blob:pdf-test"]')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:pdf-test");
  });
});
