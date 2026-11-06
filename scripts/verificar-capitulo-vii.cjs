const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { chromium } = require("@playwright/test");
const output = path.resolve(__dirname, "../artifacts/capitulo-vii-actualizado-2026-11-05");
const source = path.join(output, "Capitulo_VII_Actualizado.html");
const pdf = path.join(output, "Capitulo_VII_Actualizado.pdf");
(async () => {
  const buffer = fs.readFileSync(pdf);
  const pageCount = (buffer.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    await page.goto(pathToFileURL(source).href);
    await page.waitForFunction(() => [...document.images].every(im => im.complete && im.naturalWidth>0));
    const samples = [0,2,7,12,15,18,19,22,26,41];
    for (const n of samples) {
      const element = page.locator(".paper").nth(n);
      if (await element.count()) await element.screenshot({path:path.join(output,"_revision-pagina-"+String(n+1).padStart(2,"0")+".png")});
    }
    const problems = await page.locator(".paper").evaluateAll(nodes=>nodes.flatMap((node,i)=>
      node.scrollHeight>node.clientHeight+4?[{pagina:i+1,desbordamiento:node.scrollHeight-node.clientHeight}]:[]));
    console.log(JSON.stringify({paginasPDF:pageCount,paginasHTML:await page.locator(".paper").count(),imagenes:await page.locator("img").count(),problemas:problems},null,2));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
