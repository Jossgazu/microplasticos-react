import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** _redirects has priority over netlify.toml in production Netlify deploys. */
describe("Netlify redirects: conservar MIME de assets al renovar versión", () => {
  it("bloquea assets inexistentes antes del fallback SPA y conserva API proxy", () => {
    const reglas = readFileSync(new URL("../../public/_redirects", import.meta.url), "utf8")
      .split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
    const assets = reglas.indexOf("/assets/* /404.html 404");
    const spa = reglas.indexOf("/* /index.html 200");
    expect(assets).toBeGreaterThanOrEqual(0);
    expect(spa).toBeGreaterThan(assets);
    expect(reglas[0]).toBe("/api/* https://microplasticos.duckdns.org/api/:splat 200");
  });
});
