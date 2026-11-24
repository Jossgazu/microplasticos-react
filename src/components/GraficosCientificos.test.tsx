// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TamanosPorMorfologia } from "./GraficosCientificos";
import type { GrupoTamano } from "../lib/estadisticasLote";

afterEach(cleanup);

const grupo: GrupoTamano = {
  clase: "FRAGMENTO",
  etiqueta: "Diámetro equivalente 2D (máscara)",
  unidad: "µm",
  valores: [],
  sinMedida: 0,
  motivosSinMedida: {
    escala: 0, sinMascara: 0, mascaraInvalida: 0, cajaInvalida: 0, areaInvalida: 0, dimensionInvalida: 0,
  },
  intervalos: [],
  minimo: null,
  mediana: null,
  maximo: null,
};

describe("diagnóstico dimensional", () => {
  it("distingue ausencia de fragmentos contabilizados de mediciones faltantes", () => {
    render(<TamanosPorMorfologia grupos={[grupo]} />);
    expect(screen.getByRole("status").textContent).toContain("No hay partículas de esta forma contabilizadas");
    expect(screen.queryByText("Motivos de falta de medición")).toBeNull();
  });

  it("muestra razones y orientación cuando faltan máscaras y escala", () => {
    render(<TamanosPorMorfologia grupos={[{
      ...grupo, sinMedida: 2, motivosSinMedida: { ...grupo.motivosSinMedida, sinMascara: 2, escala: 1 },
    }]} />);
    expect(screen.getByRole("status").textContent).toContain("Ninguna partícula contabilizada");
    expect(screen.getByText(/0 de 2 contabilizadas con medida válida/)).toBeTruthy();
    const items = screen.getAllByRole("listitem");
    expect(within(items[0]).getByText("1")).toBeTruthy();
    expect(within(items[1]).getByText("2")).toBeTruthy();
    expect(screen.getByText("Una partícula puede tener más de un motivo.")).toBeTruthy();
    expect(screen.getByText(/modelo de segmentación que genere contornos válidos/)).toBeTruthy();
  });

  it("conserva el rango descriptivo y explica pérdidas en un conjunto parcialmente medido", () => {
    render(<TamanosPorMorfologia grupos={[{
      ...grupo, valores: [10], minimo: 10, mediana: 10, maximo: 10, sinMedida: 1,
      motivosSinMedida: { ...grupo.motivosSinMedida, areaInvalida: 1 },
    }]} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText(/1 de 2 contabilizadas con medida válida/)).toBeTruthy();
    expect(screen.getByText("Mediana")).toBeTruthy();
    expect(screen.getByText("Área de máscara no válida")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
