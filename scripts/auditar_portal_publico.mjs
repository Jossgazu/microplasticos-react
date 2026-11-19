// Comprobación visual pasiva del portal productivo. No inicia sesión ni
// realiza escrituras; captura como máximo dos pantallas y metadatos públicos.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = "https://microplastscan.online";
const OUT = path.resolve(
  process.cwd(),
  "evidencias_practica9_2026-11-13/CP-23/portal_publico_2026-11-15"
);
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const reports = [];
const apiResponses = [];
const pageErrors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.pathname.startsWith("/api/v1/auth/")) {
      apiResponses.push({ ruta: url.pathname, status: response.status(), origen: url.origin });
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message.slice(0, 200)));
  for (const [name, url] of [["inicio", ROOT + "/"], ["login", ROOT + "/login"]]) {
    let status = null, error = null;
    try {
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
      status = response?.status() ?? null;
      try {
        await page.waitForFunction(
          () => !document.body?.innerText.includes("VALIDANDO SESIÓN"),
          { timeout: 15000 }
        );
      } catch { /* Registrar bloqueo de sesión sin forzar navegación. */ }
      await page.waitForTimeout(400);
      const title = await page.title();
      const headings = (await page.locator("h1, h2").allTextContents()).slice(0, 12);
      const buttons = (await page.getByRole("button").allTextContents()).slice(0, 12);
      const filename = path.join(OUT, `portal_${name}.png`);
      await page.screenshot({ path: filename, fullPage: false });
      const body = (await page.locator("body").innerText()).slice(0, 240);
      reports.push({
        name, url, status, title, headings, buttons, body,
        validandoSesion: body.includes("VALIDANDO SESIÓN"),
        screenshot: path.basename(filename),
      });
    } catch (e) {
      error = e?.name ?? "NavegacionFallida";
      reports.push({ name, url, status, error });
    }
  }
} finally {
  await browser.close();
}
const report = {
  utc: new Date().toISOString(), tipo: "navegador Chrome público sin autenticación",
  resultados: reports, apiResponses, pageErrors,
  limite: "No se visitaron rutas privadas ni se eludió Cloudflare."
};
await writeFile(path.join(OUT, "resultado.json"), JSON.stringify(report, null, 2), "utf-8");
console.log(JSON.stringify(report));
