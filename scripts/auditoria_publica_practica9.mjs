// Smoke E2E de produccion sin credenciales ni operaciones de escritura.
// Ejecutar desde frontend/: node scripts/auditoria_publica_practica9.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const frontend = 'https://microplasticosveee.netlify.app';
const backend = 'https://microplasticos.duckdns.org';
const outputDir = path.resolve(process.cwd(), '..', 'qa', 'practica9', 'funcional');
await fs.mkdir(outputDir, { recursive: true });
const resultados = [];

async function ejecutar(id, esperado, funcion) {
  const inicio = Date.now();
  try {
    const obtenido = await funcion();
    resultados.push({ id, estado: 'APROBADO', esperado, obtenido, duracion_ms: Date.now() - inicio });
  } catch (error) {
    resultados.push({ id, estado: 'FALLIDO', esperado, obtenido: String(error.message || error), duracion_ms: Date.now() - inicio });
  }
}

async function verificarGet(id, ruta, statusEsperado) {
  await ejecutar(id, `GET ${ruta} devuelve HTTP ${statusEsperado}`, async () => {
    const respuesta = await fetch(ruta, { signal: AbortSignal.timeout(20000), redirect: 'follow' });
    if (respuesta.status !== statusEsperado) throw new Error(`HTTP ${respuesta.status}`);
    return `HTTP ${respuesta.status}, content-type: ${respuesta.headers.get('content-type')}`;
  });
}

await verificarGet('HTTP-01', `${frontend}/`, 200);
await verificarGet('HTTP-02', `${backend}/healthz/`, 200);
await verificarGet('AUTH-01', `${backend}/api/v1/auth/perfil/`, 401);
await verificarGet('AUTH-02', `${backend}/api/v1/admin/usuarios/`, 401);

let browser;
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'es-PE' });
  const page = await context.newPage();
  const erroresRed = [];
  page.on('requestfailed', (request) => erroresRed.push({ url: request.url(), error: request.failure()?.errorText }));
  page.on('response', (response) => {
    if (response.status() >= 500) erroresRed.push({ url: response.url(), http_status: response.status() });
  });

  await ejecutar('E2E-01', 'La pagina publica presenta titulo y contenido principal', async () => {
    await page.goto(`${frontend}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.getByRole('heading', { name: /Detectar.*Cuantificar.*Investigar/s }).waitFor({ timeout: 20000 });
    await page.screenshot({ path: path.join(outputDir, '01_portada.png'), fullPage: true });
    return `Titulo visible en ${page.url()}`;
  });

  await ejecutar('E2E-02', 'Como funciona lleva a la seccion de metodologia', async () => {
    await page.getByRole('button', { name: /Cómo funciona/i }).click({ timeout: 10000 });
    await page.getByText('Metodología', { exact: true }).waitFor({ timeout: 10000 });
    await page.screenshot({ path: path.join(outputDir, '02_metodologia.png') });
    return 'Metodologia visible';
  });

  await ejecutar('E2E-03', 'Iniciar un analisis redirige a login cuando no hay sesion', async () => {
    await page.getByRole('button', { name: /Iniciar un análisis/i }).click({ timeout: 10000 });
    await page.getByLabel('Correo', { exact: false }).waitFor({ timeout: 10000 });
    await page.screenshot({ path: path.join(outputDir, '03_login.png') });
    return `Formulario de login visible en ${page.url()}`;
  });

  await ejecutar('E2E-04', 'Ruta /registro accesible con formulario de registro', async () => {
    await page.goto(`${frontend}/registro`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.getByLabel('Correo', { exact: false }).waitFor({ timeout: 15000 });
    await page.screenshot({ path: path.join(outputDir, '04_registro.png') });
    return `Formulario de registro visible en ${page.url()}`;
  });

  for (const [id, ruta] of [['E2E-05', '/panel'], ['E2E-06', '/admin/usuarios'], ['E2E-07', '/reporte?ids=123']]) {
    await ejecutar(id, `${ruta} exige login sin sesion`, async () => {
      await page.goto(`${frontend}${ruta}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.getByLabel('Correo', { exact: false }).waitFor({ timeout: 15000 });
      if (!page.url().includes('/login')) throw new Error(`No redirigio a /login: ${page.url()}`);
      await page.screenshot({ path: path.join(outputDir, `${id}_proteccion.png`) });
      return `Redirigido a ${page.url()}`;
    });
  }
  await fs.writeFile(path.join(outputDir, 'errores_red.json'), JSON.stringify(erroresRed, null, 2));
  await context.close();
} catch (error) {
  resultados.push({ id: 'E2E-ENTORNO', estado: 'BLOQUEADO', esperado: 'Chromium Playwright disponible', obtenido: String(error.message || error) });
} finally {
  await browser?.close();
}

const resumen = {
  fecha_utc: new Date().toISOString(),
  entorno: 'Produccion HTTPS, publico, sin credenciales',
  frontend,
  backend,
  casos: resultados,
  totales: {
    aprobados: resultados.filter((r) => r.estado === 'APROBADO').length,
    fallidos: resultados.filter((r) => r.estado === 'FALLIDO').length,
    bloqueados: resultados.filter((r) => r.estado === 'BLOQUEADO').length,
  },
};
await fs.writeFile(path.join(outputDir, 'resultados_20261106.json'), JSON.stringify(resumen, null, 2) + '\n');
console.log(JSON.stringify(resumen, null, 2));
if (resumen.totales.fallidos || resumen.totales.bloqueados) process.exitCode = 1;
