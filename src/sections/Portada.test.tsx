import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Hero from "./Hero";
import Pipeline from "./Pipeline";
import Manifesto from "./Manifesto";
import Authors from "./Authors";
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
    expect(html).toContain("100 imágenes");
    expect(html).toContain("10 MB por archivo");
    expect(html).toContain("Google Maps");
    expect(html).toContain("CSV · PDF");
    expect(html).toContain("partículas seleccionadas");
  });

  it("la portada enlaza al paper y póster sin mostrar acciones de historial o reporte", () => {
    const html = renderToStaticMarkup(
      <><Navbar onOpenAuth={() => undefined} /><Hero onOpenAuth={() => undefined} /><Footer onOpenAuth={() => undefined} /></>,
    );
    expect(html).toContain("microplastscan");
    expect(html).toContain("Iniciar sesión");
    expect(html).toContain("Registrarse");
    expect(html).toContain("Paper y póster");
    expect(html).toContain("https://drive.google.com/drive/folders/1ay_jZZkixCH15xjAzI2iixyhb6B89F3c?usp=sharing");
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
    expect(html).not.toContain("Historial de Análisis");
    expect(html).not.toContain("Reporte de Análisis");
  });

  it("presenta a Rodrigo y Josse sin los antiguos avatares de iniciales ni descripciones", () => {
    const html = renderToStaticMarkup(<Authors />);
    expect(html).toContain("Rodrigo Ayaque");
    expect(html).toContain("Josse Gallegos");
    expect(html).not.toContain("Coautor del modelo");
    expect(html).not.toContain(">JG<");
    expect(html).not.toContain(">RA<");
  });
});
