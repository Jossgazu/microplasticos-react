import { describe, expect, it } from "vitest";
import { normalizarDatasetSearch } from "./router";

describe("normalización del enlace al reporte de un dataset", () => {
  it("acepta el ID normal y una coma final accidental al compartir el enlace", () => {
    expect(normalizarDatasetSearch("818")).toBe("818");
    expect(normalizarDatasetSearch("818,")).toBe("818");
    expect(normalizarDatasetSearch(818)).toBe("818");
  });

  it("no interpreta listas, valores negativos, entradas vacías ni números inseguros", () => {
    for (const valor of ["818,819", "818,,", "-1", "0", "", "1.5", "Infinity", "9007199254740992", null]) {
      expect(normalizarDatasetSearch(valor)).toBeUndefined();
    }
  });
});
