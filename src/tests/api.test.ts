import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { descargarImagenProtegida, ejecutarAnalisis, guardarSesion, iniciarSesion, leerSesion, limpiarSesion, obtenerPerfil, restaurarSesion, seguirAnalisis, type Analisis, type Usuario } from "../lib/api";
import {API_URL} from "../lib/api";

const user: Usuario = {
  id_usuario: 1,
  username: "investigador",
  email: "investigador@example.com",
  nombres: "Investigador",
  apellidos: "Prueba",
  nombre_completo: "Investigador Prueba",
  rol: "INVESTIGADOR",
  activo: true,
  fecha_registro: "2026-10-31T12:00:00Z",
};

function envelope(results: unknown, status = 200) {
  return new Response(JSON.stringify({ success: status < 400, status, results }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => storage.get(key) || null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
    dispatchEvent: vi.fn(),
  });
});

afterEach(() => {
  vi.useRealTimers();
  limpiarSesion();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("cliente API", () => {
  it("desenvuelve autenticación con CSRF y mantiene tokens únicamente en Zustand RAM", async () => {
    const session = { access: "acceso", user };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/auth/csrf/")) return envelope({ csrfToken: "csrf-valido" });
      expect(init?.credentials).toBe("include");
      return envelope(session);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await iniciarSesion(user.email, "ClaveSegura2026!");
    guardarSesion(result);

    expect(result.user.email).toBe(user.email);
    expect(leerSesion()?.access).toBe("acceso");
    expect(storage.size).toBe(0);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/auth/token/"),
      expect.objectContaining({ method: "POST", credentials: "include", headers: expect.any(Headers) }),
    );
    const [, init] = fetchMock.mock.calls.find(([url]) => String(url).includes("/auth/token/"))!;
    expect(new Headers(init?.headers).get("X-CSRFToken")).toBe("csrf-valido");
  });

  it("renueva una sola vez usando cookie HttpOnly ante varias respuestas 401 simultáneas", async () => {
    guardarSesion({ access: "vencido", user });
    let refreshCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/auth/csrf/")) return envelope({ csrfToken: "csrf-123" });
      if (url.includes("/auth/token/refresh/")) {
        refreshCalls += 1;
        expect(init?.credentials).toBe("include");
        expect(new Headers(init?.headers).get("X-CSRFToken")).toBe("csrf-123");
        expect(init?.body).toBe("{}");
        return envelope({ access: "nuevo", user });
      }
      const headers = new Headers(init?.headers);
      if (headers.get("Authorization") === "Bearer vencido") {
        return new Response(JSON.stringify({ success: false, status: 401, error: "expirado" }), { status: 401 });
      }
      return envelope(user);
    });
    vi.stubGlobal("fetch", fetchMock);

    const profiles = await Promise.all([obtenerPerfil(), obtenerPerfil()]);

    expect(profiles[0].username).toBe("investigador");
    expect(refreshCalls).toBe(1);
    expect(leerSesion()?.access).toBe("nuevo");
    expect(storage.size).toBe(0);
  });

  it("recupera sesión al recargar usando solo cookie de servidor", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path.includes("/auth/csrf/")) return envelope({ csrfToken: "csrf-123" });
      if (path.includes("/auth/token/refresh/")) return envelope({ access: "nuevo-acceso", user });
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(leerSesion()).toBeNull();
    const session = await restaurarSesion();
    expect(session?.access).toBe("nuevo-acceso");
    expect(leerSesion()?.user.id_usuario).toBe(1);
    expect(storage.size).toBe(0);
  });

  it("rechaza imagen privada desde un host no autorizado sin exponer JWT", async () => {
    guardarSesion({ access: "muy-secreto", user });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(descargarImagenProtegida("https://evil.example/api/v1/private-media/analisis/76/original/"))
      .rejects.toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(storage.size).toBe(0);
  });

  it("descarga imagen anotada por proxy en ruta canónica sin duplicar api/v1", async () => {
    guardarSesion({ access: "acceso-test", user });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe("/api/v1/private-media/analisis/68/anotada/");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer acceso-test");
      // Evita la negociación DRF que devolvía 406 por Accept: image/*.
      expect(new Headers(init?.headers).get("Accept")).toBe("*/*");
      return new Response(new Blob(["imagen-test"], { type: "image/jpeg" }), {
        status: 200,
        headers: { "Content-Type": "image/jpeg" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const blob = await descargarImagenProtegida(
      `${API_URL}/private-media/analisis/68/anotada/`,
    );
    expect(blob.type).toBe("image/jpeg");
    const [url, config] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/private-media/analisis/68/anotada/");
    expect(String(url)).not.toContain("/api/v1/api/v1/");
    expect(new Headers(config?.headers).get("Authorization")).toBe("Bearer acceso-test");
  });

  it("acepta una URL privada absoluta de Django DuckDNS pero descarga solamente por el proxy", async () => {
    guardarSesion({ access: "acceso-privado", user });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe("/api/v1/private-media/analisis/74/original/");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer acceso-privado");
      expect(init?.cache).toBe("no-store");
      return new Response(new Blob(["imagen"], { type: "image/png" }), {
        status: 200,
        headers: { "Content-Type": "image/png" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const archivo = await descargarImagenProtegida(
      "https://microplasticos.duckdns.org/api/v1/private-media/analisis/74/original/",
    );
    expect(archivo.type).toBe("image/png");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("no acepta hosts similares a DuckDNS ni rutas no privadas", async () => {
    guardarSesion({ access: "acceso-privado", user });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const url of [
      "https://microplasticos.duckdns.org.evil.example/api/v1/private-media/analisis/74/original/",
      "https://microplasticos.duckdns.org/media/analisis/originales/imagen.jpg",
      "https://microplasticos.duckdns.org/api/v1/private-media/analisis/74/original/?x=1",
      "http://microplasticos.duckdns.org/api/v1/private-media/analisis/74/original/",
    ]) {
      await expect(descargarImagenProtegida(url)).rejects.toMatchObject({ status: 400 });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("acepta la respuesta HTTP 202 con identificador de tarea pendiente", async () => {
    const pending = { id_analisis: 23, id_tarea: "tarea-23", estado: "EN_COLA" } as Analisis;
    const fetchMock = vi.fn().mockResolvedValue(envelope(pending, 202));
    vi.stubGlobal("fetch", fetchMock);

    const analysis = await ejecutarAnalisis(7, new File(["contenido"], "prueba.png", { type: "image/png" }), "BLANCO", 707);

    expect(analysis.id_analisis).toBe(23);
    expect(analysis.estado).toBe("EN_COLA");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/analisis/"),
      expect.objectContaining({ method: "POST", body: expect.any(FormData) }),
    );
  });

  it("sigue la tarea en cola hasta que el servidor confirma COMPLETADO", async () => {
    vi.useFakeTimers();
    const pending = { id_analisis: 23, estado: "EN_COLA" } as Analisis;
    const processing = { ...pending, estado: "EN_PROCESO" } as Analisis;
    const completed = { ...pending, estado: "COMPLETADO", total_particulas: 4 } as Analisis;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(envelope(pending))
      .mockResolvedValueOnce(envelope(processing))
      .mockResolvedValueOnce(envelope(completed));
    vi.stubGlobal("fetch", fetchMock);
    const onUpdate = vi.fn();

    const watching = seguirAnalisis(23, { intervaloMs: 100, maxConsultas: 4, onUpdate });
    await vi.advanceTimersByTimeAsync(300);

    await expect(watching).resolves.toEqual(completed);
    expect(onUpdate).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("no considera fallido un análisis por un 504 transitorio al consultar su estado", async () => {
    vi.useFakeTimers();
    const pending = { id_analisis: 23, estado: "EN_COLA" } as Analisis;
    const completed = { ...pending, estado: "COMPLETADO" } as Analisis;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("<html>Gateway Timeout</html>", { status: 504 }))
      .mockResolvedValueOnce(envelope(pending))
      .mockResolvedValueOnce(envelope(completed));
    vi.stubGlobal("fetch", fetchMock);
    const onUpdate = vi.fn();

    const watching = seguirAnalisis(23, { intervaloMs: 100, maxConsultas: 4, onUpdate });
    await vi.advanceTimersByTimeAsync(300);

    await expect(watching).resolves.toEqual(completed);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onUpdate).toHaveBeenCalledTimes(2);
  });

  it("detiene el sondeo al cancelar sin consultar de nuevo", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const watching = seguirAnalisis(23, { intervaloMs: 100, signal: controller.signal });
    controller.abort();

    await expect(watching).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
