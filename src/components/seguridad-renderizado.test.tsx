import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PageHeader } from "./app-ui";

describe("XSS — renderizado de metadatos de usuario", () => {
  it("escapa etiquetas y atributos peligrosos en el texto de la interfaz", () => {
    const intento = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    const html = renderToStaticMarkup(
      <PageHeader eyebrow="Muestra" title="Detalles" accent={intento} description={intento} />,
    );
    expect(html).toContain("&lt;img");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<script>alert(2)</script>");
    expect(html).toContain("onerror");
  });
});
