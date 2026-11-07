import { describe, expect, it } from "vitest";
import { construirUrlApi, normalizarBaseApi } from "./apiUrl";

describe("contrato único de rutas API", () => {
  it("admite /api/v1, origen backend y bases con prefijo explícito", () => {
    expect(normalizarBaseApi("/api/v1")).toBe("/api/v1");
    expect(normalizarBaseApi("/api/v1/")).toBe("/api/v1");
    expect(normalizarBaseApi("https://microplasticos.duckdns.org/api/v1")).toBe(
      "https://microplasticos.duckdns.org/api/v1",
    );
    expect(normalizarBaseApi("http://localhost:8000")).toBe("http://localhost:8000/api/v1");
  });

  it("normaliza tokens, datos e imágenes con un solo /api/v1", () => {
    const base = normalizarBaseApi("/api/v1");
    expect(construirUrlApi("/auth/token/", base)).toBe("/api/v1/auth/token/");
    expect(construirUrlApi("/api/v1/auth/token/", base)).toBe("/api/v1/auth/token/");
    expect(construirUrlApi("/api/v1/private-media/analisis/68/anotada/", base)).toBe(
      "/api/v1/private-media/analisis/68/anotada/",
    );
    expect(construirUrlApi("/api/v1/private-media/analisis/74/original/", base)).toBe(
      "/api/v1/private-media/analisis/74/original/",
    );
  });

  it("convierte URLs absolutas Django al mismo proxy Netlify sin duplicar prefijos", () => {
    const url = "https://microplasticos.duckdns.org/api/v1/private-media/analisis/68/anotada/";
    expect(construirUrlApi(url, "/api/v1")).toBe(
      "/api/v1/private-media/analisis/68/anotada/",
    );
    expect(construirUrlApi(
      "https://microplasticos.duckdns.org/api/v1/private-media/datasets/5/archivo/",
      "/api/v1",
    )).toBe("/api/v1/private-media/datasets/5/archivo/");
    expect(construirUrlApi(url, "http://localhost:8000/api/v1")).toBe(
      "http://localhost:8000/api/v1/private-media/analisis/68/anotada/",
    );
  });

  it("mantiene querystrings en paginación y rechaza esquemas no HTTP", () => {
    expect(construirUrlApi("https://microplasticos.duckdns.org/api/v1/muestras/?page=2", "/api/v1"))
      .toBe("/api/v1/muestras/?page=2");
    expect(() => construirUrlApi("javascript:alert(1)", "/api/v1")).toThrow();
    expect(() => construirUrlApi("//evil.example/api/v1/admin/usuarios/", "/api/v1")).toThrow();
    expect(() => construirUrlApi("https://evil.example/a/otro-recurso", "/api/v1")).toThrow();
    expect(() => normalizarBaseApi("/api/v1/api/v1")).toThrow();
    expect(() => construirUrlApi("/api/v1/api/v1/private-media/analisis/68/anotada/", "/api/v1"))
      .toThrow("duplicado");
  });
});
