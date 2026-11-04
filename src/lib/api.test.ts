import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { guardarSesion, iniciarSesion, leerSesion, limpiarSesion, obtenerPerfil, type Usuario } from "./api";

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

beforeEach(() => {
  const storage = new Map<string, string>();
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
  limpiarSesion();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("cliente API", () => {
  it("desenvuelve la autenticación y persiste la sesión", async () => {
    const session = { access: "acceso", refresh: "refresco", user };
    const fetchMock = vi.fn().mockResolvedValue(envelope(session));
    vi.stubGlobal("fetch", fetchMock);

    const result = await iniciarSesion(user.email, "ClaveSegura2026!");
    guardarSesion(result);

    expect(result.user.email).toBe(user.email);
    expect(leerSesion()?.refresh).toBe("refresco");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/auth/token/"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("renueva una sola vez ante varias respuestas 401 simultáneas", async () => {
    guardarSesion({ access: "vencido", refresh: "refresh-1", user });
    let refreshCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/auth/token/refresh/")) {
        refreshCalls += 1;
        return envelope({ access: "nuevo", refresh: "refresh-2" });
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
    expect(leerSesion()?.refresh).toBe("refresh-2");
  });
});
