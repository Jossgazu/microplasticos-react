import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Hero from "./Hero";
import Pipeline from "./Pipeline";
import Manifesto from "./Manifesto";

describe("portada de investigación", () => {
  it("muestra micrografías originales y describe el alcance real de YOLO11", () => {
    const html = renderToStaticMarkup(
      <><Hero onExplore={() => undefined} onStart={() => undefined} /><Manifesto /><Pipeline /></>,
    );
    expect(html).toContain("/images/micrografia-lc-c4.webp");
    expect(html).toContain("/images/micrografia-le-c4.webp");
    expect(html).toContain("/images/micrografia-lb-c6.webp");
    expect(html).toContain("fibra");
    expect(html).toContain("polímero");
  });
});
