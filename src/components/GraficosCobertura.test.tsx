// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CoberturaMediciones, DistribucionAcumulada } from "./GraficosCobertura";
import { distribucionAcumulada } from "../lib/distribucionAcumulada";
import type { GrupoTamano } from "../lib/estadisticasLote";

afterEach(cleanup);

const grupo = (clase: GrupoTamano["clase"], valores: number[], sinMedida: number): GrupoTamano => ({
  clase,
  etiqueta: clase === "FIBRA" ? "Longitud aproximada de caja" : "Diámetro equivalente 2D (máscara)",
  unidad: "µm", valores, sinMedida,
  motivosSinMedida: { escala: 0, sinMascara: 0, mascaraInvalida: 0, cajaInvalida: 0, areaInvalida: 0, dimensionInvalida: 0 },
  intervalos: [], minimo: valores[0] ?? null, mediana: valores[0] ?? null, maximo: valores.at(-1) ?? null,
});

describe("gráficos de cobertura y distribución acumulada", () => {
  it("agrupa valores repetidos, excluye inválidos y conserva denominador", () => {
    expect(distribucionAcumulada([40, 20, 20, NaN, -2, 0, Infinity, 100])).toEqual({
      total: 4,
      puntos: [
        { valor: 20, acumulado: 2, proporcion: .5 },
        { valor: 40, acumulado: 3, proporcion: .75 },
        { valor: 100, acumulado: 4, proporcion: 1 },
      ],
    });
    expect(distribucionAcumulada([])).toEqual({ total: 0, puntos: [] });
  });

  it("compara validas y faltantes con denominador por morfología", () => {
    render(<CoberturaMediciones grupos={[grupo("FIBRA", [20, 30, 40], 1), grupo("FRAGMENTO", [], 2)]} />);
    const fibras = screen.getByRole("region", { name: "Cobertura de fibras" });
    const fragmentos = screen.getByRole("region", { name: "Cobertura de fragmentos" });
    expect(within(fibras).getByRole("img").getAttribute("aria-label")).toContain("3 con medida válida y 1 sin medida válida de 4 contabilizadas");
    expect(within(fibras).getByText("75 %")).toBeTruthy();
    expect(within(fragmentos).getByText("0 %")).toBeTruthy();
  });

  it("no presenta ausencia de partículas como 0 % medido", () => {
    render(<CoberturaMediciones grupos={[grupo("FRAGMENTO", [], 0)]} />);
    expect(screen.getByText("No evaluable")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("separa magnitudes, cuenta empates y permite consultar umbrales exactos", () => {
    render(<DistribucionAcumulada grupos={[grupo("FIBRA", [10, 10, 40, 100], 4), grupo("FRAGMENTO", [40, 80], 1)]} />);
    expect(screen.getAllByRole("img")).toHaveLength(2);
    const [fibra, fragmento] = screen.getAllByRole("spinbutton");
    fireEvent.change(fibra, { target: { value: "10" } });
    expect(screen.getByText("2 de 4 (50 %) tienen tamaño ≤ 10 µm.")).toBeTruthy();
    fireEvent.change(fragmento, { target: { value: "100" } });
    expect(screen.getByText("2 de 2 (100 %) tienen tamaño ≤ 100 µm.")).toBeTruthy();
    fireEvent.change(fibra, { target: { value: "0" } });
    expect(screen.getByText("0 de 4 (0 %) tienen tamaño ≤ 0 µm.")).toBeTruthy();
    fireEvent.change(fibra, { target: { value: "-1" } });
    expect(screen.getByText("Introduce un tamaño válido no negativo.")).toBeTruthy();
  });

  it("no inventa curvas sin datos, y admite un único valor", () => {
    render(<DistribucionAcumulada grupos={[grupo("FIBRA", [30], 0), grupo("FRAGMENTO", [], 5)]} />);
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toContain("No hay mediciones válidas");
    expect(screen.getByText("1 de 1 (100 %) tienen tamaño ≤ 30 µm.")).toBeTruthy();
  });
});
