// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  activarEntrenamiento,
  activarModeloDisponible,
  actualizarDatasetAnalisisAdmin,
  actualizarModeloDisponible,
  actualizarMuestra,
  actualizarUsuario,
  apiRequest,
  cerrarSesion,
  crearDataset,
  crearDatasetAnalisis,
  crearEntrenamiento,
  crearMuestra,
  crearUsuario,
  descargarArchivoAdministrativoSeguro,
  descargarImagenProtegida,
  descargarResultadosCsv,
  descargarSeleccionDataset,
  eliminarDatasetAnalisisAdmin,
  ejecutarAnalisis,
  guardarSesion,
  importarModelo,
  iniciarSesion,
  limpiarSesion,
  listarAnalisis,
  listarDatasets,
  listarDatasetsAnalisis,
  listarEntrenamientos,
  listarMuestras,
  listarModelosDisponibles,
  listarUsuarios,
  nombreArchivoResultadosCsv,
  obtenerAnalisis,
  obtenerDatasetAnalisis,
  obtenerEntrenamiento,
  obtenerModeloActual,
  obtenerMuestra,
  obtenerReporte,
  registrar,
  restaurarSesion,
  seguirAnalisis,
  type Usuario,
} from "./api";

const fakeUser: Usuario = {
  id_usuario: 4, username: "qa_user", nombres: "QA", apellidos: "Investigador",
  nombre_completo: "QA Investigador", email: "qa@example.invalid", rol: "INVESTIGADOR",
  activo: true, fecha_registro: "2026-11-11T10:00:00Z",
};

function json(results: unknown, extra: Record<string, unknown> = {}, status = 200) {
  return new Response(JSON.stringify({ success: status < 400, status, results, ...extra }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
const createObjectURL = vi.fn(() => "blob:descarga-qa");
const revokeObjectURL = vi.fn();
const anchorClick = vi.fn();

beforeEach(() => {
  guardarSesion({ access: "JWT-sintetico-para-pruebas", user: fakeUser });
  // Response.text()/blob() consumen el cuerpo; cada fetch debe recibir su
  // propia instancia. Nunca reutilizar una Response entre peticiones.
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => json({ id: 5 })));
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(anchorClick);
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  anchorClick.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  limpiarSesion();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function fetchMock(): ReturnType<typeof vi.fn> {
  return vi.mocked(fetch) as ReturnType<typeof vi.fn>;
}
function requests() {
  return fetchMock().mock.calls.map(([url, init]) => ({
    url: String(url), method: (init as RequestInit | undefined)?.method ?? "GET",
    init: init as RequestInit | undefined,
  }));
}

describe("API: validaciones de rutas y resultados", () => {
  it("crea exactamente un DATASETM desde la muestra con clave idempotente y JWT, sin usar dataset de entrenamiento", async () => {
    const clave_lote = "123e4567-e89b-42d3-a456-426614174000";
    fetchMock().mockResolvedValueOnce(json({ id_dataset: 707, id_muestra: 21, codigo: "QA-21" }));
    const nuevo = await crearDatasetAnalisis({ id_muestra: 21, clave_lote });
    expect(nuevo.id_dataset).toBe(707);
    expect(nuevo.id_muestra).toBe(21);
    expect(requests()).toHaveLength(1);
    expect(requests()[0]).toMatchObject({ url: "/api/v1/datasets-analisis/", method: "POST" });
    expect(requests()[0].init?.body).toBe(JSON.stringify({ id_muestra: 21, clave_lote }));
    expect(new Headers(requests()[0].init?.headers).get("Authorization")).toBe("Bearer JWT-sintetico-para-pruebas");
    expect(requests()[0].init?.credentials).toBe("include");
  });

  it("rechaza una muestra o clave_lote mal formadas antes de enviar POST y acepta un nombre opcional saneado", async () => {
    for (const id of [0, -1, 2.3, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => crearDatasetAnalisis({ id_muestra: id })).toThrow(ApiError);
    }
    expect(() => crearDatasetAnalisis({ id_muestra: 21, clave_lote: "https://malicioso.example" })).toThrow(ApiError);
    expect(fetchMock()).not.toHaveBeenCalled();
    fetchMock().mockResolvedValueOnce(json({ id_dataset: 712, id_muestra: 21 }));
    await crearDatasetAnalisis({ id_muestra: 21, nombre: "  Lote UV QA  " });
    expect(requests()[0].init?.body).toBe(JSON.stringify({ id_muestra: 21, nombre: "Lote UV QA" }));
  });

  it("rechaza dataset_id inválido en subida y no envía ninguna imagen", () => {
    expect(() => ejecutarAnalisis(21, new File(["x"], "qa.png"), "BLANCO", 0)).toThrow(ApiError);
    expect(() => ejecutarAnalisis(21, new File(["x"], "qa.png"), "BLANCO", 1.5)).toThrow(ApiError);
    expect(fetchMock()).not.toHaveBeenCalled();
  });

  it.each([
    ["obtener muestra", () => obtenerMuestra(0)],
    ["actualizar muestra", () => actualizarMuestra(-1, { codigo: "QA", punto_monitoreo: "Carumas", fecha_colecta: "2026-11-11" })],
    ["detalle de dataset", () => obtenerDatasetAnalisis(Number.NaN)],
    ["editar dataset", () => actualizarDatasetAnalisisAdmin(0, { codigo: "QA" })],
    ["eliminar dataset", () => eliminarDatasetAnalisisAdmin(-12)],
    ["editar modelo desconocido", () => actualizarModeloDisponible("http://evil.example", { nombre: "QA" })],
    ["activar modelo desconocido", () => activarModeloDisponible("importado-abc")],
  ])("rechaza %s antes de realizar alguna solicitud", (_name, operation) => {
    expect(operation).toThrow(ApiError);
    expect(fetchMock()).not.toHaveBeenCalled();
  });

  it("acepta listas paginadas y concatena elementos sin perder el orden", async () => {
    fetchMock()
      .mockResolvedValueOnce(json([{ id_muestra: 1 }], { next: "/api/v1/muestras/?page=2" }))
      .mockResolvedValueOnce(json([{ id_muestra: 2 }], { next: null }));
    const data = await listarMuestras();
    expect(data.map((m) => m.id_muestra)).toEqual([1, 2]);
    expect(requests().map((r) => r.url)).toEqual([
      "/api/v1/muestras/",
      "/api/v1/muestras/?page=2",
    ]);
  });

  it("devuelve resultados o un cuerpo vacío cuando la API los entrega así", async () => {
    fetchMock().mockResolvedValueOnce(json({ code: "ok" }));
    await expect(apiRequest<{ code: string }>("/healthz/")).resolves.toEqual({ code: "ok" });
    fetchMock().mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(apiRequest<void>("/healthz/")).resolves.toBeUndefined();
  });

  it("convierte validaciones DRF en mensajes legibles y conserva HTTP 400", async () => {
    fetchMock().mockResolvedValueOnce(new Response(JSON.stringify({
      error: { codigo: ["Código repetido"], fecha_colecta: ["Fecha inválida"] },
    }), { status: 400 }));
    await expect(crearMuestra({ codigo: "QA", punto_monitoreo: "Carumas", fecha_colecta: "2026-11-11" }))
      .rejects.toMatchObject({
        name: "ApiError", status: 400,
        message: "Código repetido Fecha inválida",
      });
  });

  it("informa un 503 como error del servidor y no confunde HTML con una respuesta JSON correcta", async () => {
    fetchMock().mockResolvedValueOnce(new Response("<html>unavailable</html>", { status: 503 }));
    await expect(obtenerReporte(5)).rejects.toMatchObject({ status: 503, message: expect.stringContaining("servidor") });
    fetchMock().mockResolvedValueOnce(new Response("servidor en mantenimiento", { status: 200 }));
    await expect(apiRequest<string>("/healthz/")).resolves.toBe("servidor en mantenimiento");
  });

  it("convierte fallos de conexión en ApiError, sin reintentar acciones POST", async () => {
    fetchMock().mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(crearMuestra({ codigo: "QA", punto_monitoreo: "Carumas", fecha_colecta: "2026-11-11" }))
      .rejects.toMatchObject({ name: "ApiError", message: expect.stringContaining("backend") });
    expect(fetchMock()).toHaveBeenCalledTimes(1);
  });

  it("conserva AbortError si se cancela una petición en lugar de declararla caída de red", async () => {
    const controller = new AbortController();
    controller.abort();
    fetchMock().mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(obtenerAnalisis(12, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("lista datasets con filtros normalizados, ruta administrativa y paginación", async () => {
    fetchMock().mockResolvedValueOnce(json([{ id_muestra: 4 }], { count: 9, next: "?page=2", previous: null }));
    const admin = await listarDatasetsAnalisis({
      codigo: "QA-019", estado: "COMPLETADO", usuario: 7, page: 2, page_size: 6,
    }, true);
    expect(admin.count).toBe(9);
    expect(admin.next).toBe("?page=2");
    expect(requests()[0].url).toContain("/admin/datasets-analisis/?");
    for (const part of ["codigo=QA-019", "estado=COMPLETADO", "usuario=7", "page=2", "page_size=6"]) {
      expect(requests()[0].url).toContain(part);
    }
    fetchMock().mockResolvedValueOnce(json([{ id_muestra: 2 }]));
    const own = await listarDatasetsAnalisis({ estado: "todos", codigo: "" });
    expect(own.count).toBe(1);
    expect(requests()[1].url).toBe("/api/v1/datasets-analisis/");
    fetchMock().mockResolvedValueOnce(json([]));
    await listarDatasetsAnalisis({ buscar: "todos", punto_monitoreo: "Cayma", estado: "todos", page: 1 });
    expect(requests()[2].url).toContain("buscar=todos");
    expect(requests()[2].url).toContain("punto_monitoreo=Cayma");
    expect(requests()[2].url).not.toContain("estado=");
  });

  it("rechaza respuesta vacía al listar datasets y no crea un resultado inventado", async () => {
    fetchMock().mockResolvedValueOnce(new Response(null, { status: 200 }));
    await expect(listarDatasetsAnalisis()).rejects.toBeInstanceOf(ApiError);
  });

  it("construye filtros y rutas para listados y consultas administrativas sin mezclarlas", async () => {
    for (const fn of [
      () => listarAnalisis({ estado: "COMPLETADO", fecha_desde: "2026-11-01" }),
      () => listarUsuarios(),
      () => listarDatasets(),
      () => listarEntrenamientos(),
      () => listarModelosDisponibles(),
    ]) {
      fetchMock().mockResolvedValueOnce(json([]));
      await fn();
    }
    expect(requests().map((r) => r.url)).toEqual([
      "/api/v1/analisis/?estado=COMPLETADO&fecha_desde=2026-11-01",
      "/api/v1/admin/usuarios/",
      "/api/v1/admin/datasets/",
      "/api/v1/admin/entrenamientos/",
      "/api/v1/admin/modelos/",
    ]);
  });

  it("consulta detalles en rutas correctas y aplica métodos de edición sin enviar datos ajenos", async () => {
    await obtenerDatasetAnalisis(5, true);
    await obtenerDatasetAnalisis(5);
    await obtenerMuestra(5);
    await obtenerReporte(5);
    await obtenerEntrenamiento(8);
    await obtenerModeloActual();
    await actualizarMuestra(5, { codigo: "QA", punto_monitoreo: "Carumas", fecha_colecta: "2026-11-11" });
    await actualizarDatasetAnalisisAdmin(5, { punto_monitoreo: "Carumas" });
    await eliminarDatasetAnalisisAdmin(5);
    expect(requests().map((r) => [r.url, r.method])).toEqual([
      ["/api/v1/admin/datasets-analisis/5/", "GET"],
      ["/api/v1/datasets-analisis/5/", "GET"],
      ["/api/v1/muestras/5/", "GET"],
      ["/api/v1/analisis/5/reporte/", "GET"],
      ["/api/v1/admin/entrenamientos/8/", "GET"],
      ["/api/v1/admin/modelo/", "GET"],
      ["/api/v1/muestras/5/", "PATCH"],
      ["/api/v1/admin/datasets-analisis/5/", "PATCH"],
      ["/api/v1/admin/datasets-analisis/5/", "DELETE"],
    ]);
    expect(requests()[7].init?.body).toBe(JSON.stringify({ punto_monitoreo: "Carumas" }));
    expect(new Headers(requests()[7].init?.headers).get("Authorization")).toBe("Bearer JWT-sintetico-para-pruebas");
  });

  it("usa POST/PATCH correctos para usuarios y administración YOLO sin activar por accidente", async () => {
    await crearUsuario({
      nombre_completo: "Persona QA", username: "persona", email: "persona@example.invalid",
      password: "ClaveDePrueba", rol: "INVESTIGADOR", activo: true,
    });
    await actualizarUsuario(9, { nombre_completo: "Persona QA", rol: "ADMINISTRADOR", activo: false });
    await actualizarModeloDisponible("importado-3", { version: "v3" });
    await activarModeloDisponible("predeterminado");
    await crearEntrenamiento(2, 10);
    await activarEntrenamiento(7);
    expect(requests().map((r) => [r.url, r.method])).toEqual([
      ["/api/v1/admin/usuarios/", "POST"],
      ["/api/v1/admin/usuarios/9/", "PATCH"],
      ["/api/v1/admin/modelos/importado-3/", "PATCH"],
      ["/api/v1/admin/modelos/predeterminado/activar/", "POST"],
      ["/api/v1/admin/entrenamientos/", "POST"],
      ["/api/v1/admin/entrenamientos/7/activar/", "POST"],
    ]);
    expect(requests()[4].init?.body).toBe(JSON.stringify({ dataset_id: 2, epocas: 10 }));
  });

  it("envía archivos exclusivamente mediante FormData sin agregar Content-Type JSON", async () => {
    const file = new File(["bytes-qa"], "modelo-qa.pt", { type: "application/octet-stream" });
    await importarModelo(" v2.1 ", file, " Modelo QA ");
    await crearDataset({ nombre: "Dataset QA", version: "v1", descripcion: "Pruebas", archivo: file });
    await ejecutarAnalisis(21, new File(["imagen"], "captura.png", { type: "image/png" }), "BLANCO", 721);
    const calls = requests();
    for (const item of calls) {
      expect(item.init?.body).toBeInstanceOf(FormData);
      expect(new Headers(item.init?.headers).has("Content-Type")).toBe(false);
    }
    expect((calls[0].init!.body as FormData).get("version")).toBe("v2.1");
    expect((calls[0].init!.body as FormData).get("nombre")).toBe("Modelo QA");
    expect((calls[2].init!.body as FormData).get("muestra_id")).toBe("21");
    expect((calls[2].init!.body as FormData).get("dataset_id")).toBe("721");
    expect((calls[2].init!.body as FormData).get("canal_led")).toBe("BLANCO");
  });
});

describe("API: permisos, sesión y archivos privados", () => {
  it("rechaza rutas de imagen no privadas y rutas externas sin hacer fetch", async () => {
    for (const url of [
      "https://evil.example/api/v1/private-media/analisis/9/anotada/",
      "/api/v1/private-media/analisis/0/original/",
      "/api/v1/private-media/analisis/9/otra/",
      "/api/v1/private-media/analisis/9/original/otra/",
      "https://evil.example/api/v1/private-media/analisis/9/anotada/thumb/",
      "/api/v1/private-media/analisis/9/original/#fragment",
      "https://user:password@microplasticos.duckdns.org/api/v1/private-media/analisis/9/original/",
    ]) {
      await expect(descargarImagenProtegida(url)).rejects.toMatchObject({ status: 400 });
    }
    expect(fetchMock()).not.toHaveBeenCalled();
  });

  it("rechaza un 403 y el Content-Type inválido en descargas protegidas", async () => {
    const url = "/api/v1/private-media/analisis/5/original/";
    fetchMock().mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(descargarImagenProtegida(url)).rejects.toMatchObject({ status: 403 });
    fetchMock().mockResolvedValueOnce(new Response("<html>forbidden</html>", {
      status: 200, headers: { "Content-Type": "text/html" },
    }));
    await expect(descargarImagenProtegida(url)).rejects.toMatchObject({ status: 502 });
  });

  it("acepta derivados privados y diferencia una miniatura pendiente de un error", async () => {
    const url = "/api/v1/private-media/analisis/5/original/preview/";
    fetchMock().mockResolvedValueOnce(new Response(null, { status: 202 }));
    await expect(descargarImagenProtegida(url)).rejects.toMatchObject({ status: 202 });
    fetchMock().mockResolvedValueOnce(new Response("webp", {
      status: 200, headers: { "Content-Type": "image/webp", "X-Image-Width": "4000", "X-Image-Height": "3000" },
    }));
    const blob = await descargarImagenProtegida(url);
    const { dimensionesFuente } = await import("./variantesImagen");
    expect(dimensionesFuente(blob)).toEqual({ ancho: 4000, alto: 3000 });
  });

  it("recupera únicamente WebP derivados con MIME genérico y conserva dimensiones fuente", async () => {
    // jsdom no implementa Blob.arrayBuffer; usar el Blob nativo de Node
    // como en un navegador moderno para comprobar el contrato binario.
    const { Blob: NodeBlob } = await import("node:buffer");
    vi.stubGlobal("Blob", NodeBlob);
    const url = "/api/v1/private-media/analisis/5/original/thumb/";
    const webp = Uint8Array.from(atob("UklGRh4AAABXRUJQVlA4TBEAAAAvA4AAAAfQ7na3u/+BiOh/AAA="), c => c.charCodeAt(0));
    const respuesta = (bytes: BodyInit) => new Response(bytes, {
      status: 200, headers: { "Content-Type": "application/octet-stream", "X-Image-Width": "4000", "X-Image-Height": "3000" },
    });
    fetchMock().mockResolvedValueOnce(respuesta(webp));
    const blob = await descargarImagenProtegida(url);
    const { dimensionesFuente } = await import("./variantesImagen");
    expect(blob.type).toBe("image/webp");
    expect(dimensionesFuente(blob)).toEqual({ ancho: 4000, alto: 3000 });
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(webp);
    for (const bytes of ["<html>error</html>", '{"error":true}', webp.slice(0, 16)]) {
      fetchMock().mockResolvedValueOnce(respuesta(bytes));
      await expect(descargarImagenProtegida(url)).rejects.toMatchObject({ status: 502 });
    }
    fetchMock().mockResolvedValueOnce(respuesta(webp));
    await expect(descargarImagenProtegida("/api/v1/private-media/analisis/5/original/")).rejects.toMatchObject({ status: 502 });
  });

  it("rechaza enlaces administrativos externos antes de adjuntar un token de acceso", async () => {
    await expect(descargarArchivoAdministrativoSeguro("https://evil.example/api/v1/private-media/datasets/3/archivo/", "archivo.zip"))
      .rejects.toMatchObject({ status: 400 });
    await expect(descargarArchivoAdministrativoSeguro("/api/v1/private-media/datasets/0/archivo/", "archivo.zip"))
      .rejects.toMatchObject({ status: 400 });
    expect(fetchMock()).not.toHaveBeenCalled();
  });

  it("descarga ZIP administrativo con nombre saneado y libera el Object URL", async () => {
    vi.useFakeTimers();
    fetchMock().mockResolvedValueOnce(new Response(new Blob(["zip"], { type: "application/zip" }), { status: 200 }));
    await descargarArchivoAdministrativoSeguro(
      "https://microplasticos.duckdns.org/api/v1/private-media/datasets/4/archivo/", "dataset nombre?.zip",
    );
    expect(requests()[0].url).toBe("/api/v1/private-media/datasets/4/archivo/");
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:descarga-qa");
  });

  it("genera CSV de varios análisis con filtros y no informa éxito si exportar falla", async () => {
    vi.useFakeTimers();
    fetchMock().mockResolvedValueOnce(new Response(new Blob(["csv"], { type: "text/csv" }), { status: 200 }));
    await descargarResultadosCsv({ muestra: "QA-18", analisisIds: [18, 19] });
    expect(requests()[0].url).toContain("muestra=QA-18&analisis_ids=18%2C19");
    expect(anchorClick).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    fetchMock().mockResolvedValueOnce(json({}, { error: "Sin permisos" }, 403));
    await expect(descargarResultadosCsv({ analisis: 18 })).rejects.toMatchObject({ status: 403 });
  });

  it("descarga el CSV laboratorio con muestra, lote, colecta y fecha de exportación de Perú", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T02:30:00.000Z")); // En Perú todavía es 21/11.
    const nombres: string[] = [];
    anchorClick.mockImplementationOnce(function (this: HTMLAnchorElement) { nombres.push(this.download); });
    fetchMock().mockResolvedValueOnce(new Response(new Blob(["csv"], { type: "text/csv" }), { status: 200 }));

    await descargarResultadosCsv({
      analisisIds: [18, 19], formato: "laboratorio",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    });

    expect(requests()[0].url).toContain("analisis_ids=18%2C19&formato=laboratorio");
    expect(requests()[0].url).not.toContain("codigoMuestra");
    expect(nombres).toEqual(["microplastscan_qa-18_lote-87_colecta-2026-11-10_exportado-2026-11-21.csv"]);
  });

  it("crea un nombre seguro cuando faltan la fecha de colecta o el identificador de lote", () => {
    const fecha = new Date("2026-11-21T15:00:00.000Z");
    expect(nombreArchivoResultadosCsv({
      codigoMuestra: "  LD C12 ../\\ ejemplo:á?  ", datasetId: null, fechaColecta: "2026-02-31",
    }, fecha)).toBe("microplastscan_ld-c12-ejemploa_lote-sin-id_colecta-sin-fecha_exportado-2026-11-21.csv");
    expect(nombreArchivoResultadosCsv({}, fecha)).toBe(
      "microplastscan_muestra_lote-sin-id_colecta-sin-fecha_exportado-2026-11-21.csv",
    );
    expect(nombreArchivoResultadosCsv({ codigoMuestra: "Q".repeat(50), datasetId: 99 }, fecha)).toContain(
      `microplastscan_${"q".repeat(40)}_lote-99_`,
    );
  });

  it("prioriza el nombre del backend para una selección de múltiples lotes", async () => {
    const nombres: string[] = [];
    anchorClick.mockImplementationOnce(function (this: HTMLAnchorElement) { nombres.push(this.download); });
    fetchMock().mockResolvedValueOnce(new Response("csv", {
      status: 200,
      headers: { "Content-Disposition": 'attachment; filename="microplastscan_resultados_exportado-2026-11-21.csv"' },
    }));
    await descargarResultadosCsv({
      analisisIds: [18, 19, 18, 19], formato: "laboratorio",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    });
    expect(requests()[0].url).toContain("analisis_ids=18%2C19&formato=laboratorio");
    expect(nombres).toEqual(["microplastscan_resultados_exportado-2026-11-21.csv"]);
  });

  it("solicita formato CSV de casillas solo cuando se pide explícitamente", async () => {
    fetchMock().mockResolvedValueOnce(new Response(new Blob(["csv"], { type: "text/csv" }), { status: 200 }));
    await descargarResultadosCsv({ analisisIds: [18, 19], formato: "casillas" });
    expect(requests()[0].url).toContain("formato=casillas");
    expect(anchorClick).toHaveBeenCalledTimes(1);
  });

  it("envía la selección de partículas por POST autenticado y respeta el nombre CSV seguro del servidor", async () => {
    vi.useFakeTimers();
    const nombres: string[] = [];
    anchorClick.mockImplementationOnce(function (this: HTMLAnchorElement) { nombres.push(this.download); });
    fetchMock().mockResolvedValueOnce(new Response(new Blob(["Linea;Cuadrado\n"], { type: "text/csv" }), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="microplastscan_qa-18_lote-87_colecta-2026-11-10_exportado-2026-11-22_seleccion-2.csv"',
      },
    }));
    await descargarSeleccionDataset({
      datasetId: 87, particulaIds: [101, 104], formato: "csv",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    });
    expect(requests()[0].url).toBe("/api/v1/datasets-analisis/87/exportar/");
    expect(requests()[0].method).toBe("POST");
    expect(requests()[0].init?.body).toBe(JSON.stringify({
      formato: "csv", particula_ids: [101, 104],
    }));
    expect(new Headers(requests()[0].init?.headers).get("Authorization")).toBe("Bearer JWT-sintetico-para-pruebas");
    expect(new Headers(requests()[0].init?.headers).get("Content-Type")).toBe("application/json");
    expect(nombres).toEqual([
      "microplastscan_qa-18_lote-87_colecta-2026-11-10_exportado-2026-11-22_seleccion-2.csv",
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:descarga-qa");
  });

  it("descarga PDF parcial validando Content-Type y sin aceptar nombres de archivo inseguros", async () => {
    const nombres: string[] = [];
    anchorClick.mockImplementationOnce(function (this: HTMLAnchorElement) { nombres.push(this.download); });
    fetchMock().mockResolvedValueOnce(new Response(new Blob(["%PDF-"], { type: "application/pdf" }), {
      status: 200, headers: { "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="../../otro.pdf"' },
    }));
    await descargarSeleccionDataset({
      datasetId: 87, particulaIds: [5], formato: "pdf",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    });
    expect(nombres).toEqual(["microplastscan-dataset-87-seleccion-1.pdf"]);
    expect(requests()[0].init?.body).toBe(JSON.stringify({ formato: "pdf", particula_ids: [5] }));
    anchorClick.mockImplementationOnce(function (this: HTMLAnchorElement) { nombres.push(this.download); });
    fetchMock().mockResolvedValueOnce(new Response(new Blob(["%PDF-selected"], { type: "application/pdf" }), {
      status: 200, headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="microplastscan_qa-18_lote-87_colecta-2026-11-10_exportado-2026-11-22_seleccion-1.pdf"',
      },
    }));
    await descargarSeleccionDataset({
      datasetId: 87, particulaIds: [5], formato: "pdf",
      archivo: { codigoMuestra: "QA-18", datasetId: 87, fechaColecta: "2026-11-10" },
    });
    expect(nombres[1]).toBe(
      "microplastscan_qa-18_lote-87_colecta-2026-11-10_exportado-2026-11-22_seleccion-1.pdf",
    );
    fetchMock().mockResolvedValueOnce(new Response("<html>proxy</html>", {
      status: 200, headers: { "Content-Type": "text/html" },
    }));
    await expect(descargarSeleccionDataset({
      datasetId: 87, particulaIds: [5], formato: "pdf",
      archivo: {},
    })).rejects.toMatchObject({ status: 502 });
    expect(anchorClick).toHaveBeenCalledTimes(2);
  });

  it("no permite exportar selección vacía, duplicada o fuera de rango y propaga errores de acceso", async () => {
    const archivo = { codigoMuestra: "QA-18", datasetId: 87 };
    for (const particulaIds of [[], [3, 3], [0], [-2], [1.5], [Number.MAX_SAFE_INTEGER + 1]]) {
      await expect(descargarSeleccionDataset({
        datasetId: 87, particulaIds, formato: "csv", archivo,
      })).rejects.toMatchObject({ status: 400 });
    }
    expect(fetchMock()).not.toHaveBeenCalled();
    fetchMock().mockResolvedValueOnce(json({}, { error: "No autorizado para esta selección." }, 404));
    await expect(descargarSeleccionDataset({
      datasetId: 87, particulaIds: [3], formato: "csv", archivo,
    })).rejects.toMatchObject({ status: 404 });
    expect(anchorClick).not.toHaveBeenCalled();
  });

  it("no toma tokens ajenos al renovar: un refresh rechazado invalida la sesión local", async () => {
    const expired = vi.fn();
    window.addEventListener("microplasticos:session-expired", expired);
    try {
      fetchMock().mockImplementation(async (path: string) => {
        if (String(path).includes("/auth/csrf/")) return json({ csrfToken: "csrf-sintetico" });
        if (String(path).includes("/auth/token/refresh/")) return json({}, { error: "Sin sesión" }, 401);
        return json({});
      });
      const restored = await restaurarSesion();
      expect(restored).toBeNull();
      expect(expired).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("microplasticos:session-expired", expired);
    }
  });

  it("si CSRF falla, impide enviar login/logout o registro", async () => {
    fetchMock().mockImplementation(async () => json({}, { error: "CSRF inválido" }, 403));
    await expect(iniciarSesion("qa@example.invalid", "ClaveDePrueba")).rejects.toMatchObject({ status: 403 });
    await expect(registrar("QA Investigador", "qa@example.invalid", "ClaveDePrueba")).rejects.toMatchObject({ status: 403 });
    await expect(cerrarSesion()).rejects.toMatchObject({ status: 403 });
    expect(requests().every((r) => r.url.includes("/auth/csrf/"))).toBe(true);
  });

  it("rechaza IDs de seguimiento no válidos sin enviar GET a la API", async () => {
    await expect(seguirAnalisis(0, { intervaloMs: 0 })).rejects.toMatchObject({ name: "ApiError" });
    expect(fetchMock()).not.toHaveBeenCalled();
  });
});
