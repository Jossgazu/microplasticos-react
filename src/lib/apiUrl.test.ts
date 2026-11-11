import { describe, expect, it } from "vitest";
import { baseApiParaEntorno, construirUrlApi } from "./apiUrl";

describe("selección del origen de API para autenticación", () => {
  it("usa el proxy del mismo origen en producción aunque Netlify conserve DuckDNS", () => {
    const api = baseApiParaEntorno("https://microplasticos.duckdns.org/api/v1", true);
    expect(api).toBe("/api/v1");
    expect(construirUrlApi("/auth/csrf/", api)).toBe("/api/v1/auth/csrf/");
    expect(construirUrlApi("/auth/token/", api)).toBe("/api/v1/auth/token/");
    expect(construirUrlApi("/auth/token/refresh/", api)).toBe("/api/v1/auth/token/refresh/");
  });

  it("respeta el backend configurado en desarrollo", () => {
    expect(baseApiParaEntorno("http://localhost:8000/api/v1", false)).toBe(
      "http://localhost:8000/api/v1",
    );
  });

  it("mantiene las rutas de medios privados bajo el proxy", () => {
    const api = baseApiParaEntorno("https://microplasticos.duckdns.org", true);
    expect(construirUrlApi("https://microplasticos.duckdns.org/api/v1/private-media/analisis/1/anotada/", api)).toBe(
      "/api/v1/private-media/analisis/1/anotada/",
    );
  });
});
