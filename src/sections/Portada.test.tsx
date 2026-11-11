import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Hero from "./Hero";
import Pipeline from "./Pipeline";
import Manifesto from "./Manifesto";
import Navbar from "../components/Navbar";
import Footer from "./Footer";

describe("portada de investigación", () => {
  it("muestra ejemplos recientes y comunica el alcance real de la detección y segmentación", () => {
    const html = renderToStaticMarkup(
      <><Hero onOpenAuth={() => undefined} /><Manifesto /><Pipeline /></>,
    );
    expect(html).toContain("/images/analisis-fibra-2026.jpg");
    expect(html).toContain("/images/campo-micrografico-2026.jpg");
    expect(html).not.toContain("/images/micrografia-lc-c4.webp");
    expect(html).toContain("fibra");
    expect(html).toContain("polímero");
    expect(html).toContain("cuando el modelo");
  });

  it("la página pública muestra solo acceso y registro como acciones de navegación", () => {
    const html = renderToStaticMarkup(
      <><Navbar onOpenAuth={() => undefined} /><Hero onOpenAuth={() => undefined} /><Footer onOpenAuth={() => undefined} /></>,
    );
    expect(html).toContain("microplastscan");
    expect(html).toContain("Iniciar sesión");
    expect(html).toContain("Registrarse");
    expect(html).not.toContain("Historial de Análisis");
    expect(html).not.toContain("Reporte de Análisis");
  });
});
