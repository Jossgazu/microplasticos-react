import { describe, expect, it } from "vitest";
import { nombreArchivoAnalisis } from "../lib/format";
import { API_URL } from "@/lib/api";

describe("título de análisis en el panel", () => {
  it("distingue imágenes de una misma muestra mediante su archivo", () => {
    expect(nombreArchivoAnalisis("https://example.org/media/analisis/originales/LC%20C4.jpg", 14)).toBe("LC C4.jpg");
    expect(nombreArchivoAnalisis("https://example.org/media/analisis/originales/LB_C6.png?token=123", 15)).toBe("LB_C6.png");
  });
  it("incluye el ID si no existe imagen o la ruta es inválida", () => {
    expect(nombreArchivoAnalisis(null, 21)).toBe("Imagen del análisis #21");
    expect(nombreArchivoAnalisis("https://servidor/%ZZ", 5)).toBe("Imagen del análisis #5");
  });
  it("no muestra los segmentos técnicos de la API de imágenes privadas", () => {
    expect(nombreArchivoAnalisis(
      `${API_URL}/api/v1/private-media/analisis/76/original/`, 76,
    )).toBe("Imagen del análisis #76");
    expect(nombreArchivoAnalisis("/api/v1/private-media/analisis/76/anotada/", 76))
      .toBe("Imagen del análisis #76");
  });
});
