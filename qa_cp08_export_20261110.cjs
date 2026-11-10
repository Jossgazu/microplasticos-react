const { chromium } = require('@playwright/test');
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const base='https://microplasticosveee.netlify.app';
const src='../code/predicciones/prueba/LC C4.jpg';
const out=path.resolve(__dirname,'../qa/practica9/funcional/cp08_export_20261110'); fs.mkdirSync(out,{recursive:true});
const stamp=new Date().toISOString(); const uid=crypto.randomBytes(4).toString('hex');
const testEmail=`qa-pfc-${uid}@example.test`; const testPassword=`QApfc!9${crypto.randomBytes(13).toString('hex')}`;
const results={generated_utc:stamp,source:'Browser Chrome headless via Playwright against Netlify production',environment:'produccion, datos QA reales de prueba',email:testEmail, password_exported:false,image:{filename:path.basename(src),bytes:fs.statSync(src).size},steps:[],responses:[],screenshots:[],limitations:[]};
let phase='start'; let accountCreated=false; let sampleId=null; let analysisIds=[];
function write(){fs.writeFileSync(path.join(out,'resultados_saneados.json'),JSON.stringify(results,null,2),'utf8');}
function log(name,status,detail){results.steps.push({name,status,detail});console.log(`${name}: ${status} - ${JSON.stringify(detail).slice(0,200)}`);write()}
async function snap(page,name){const f=path.join(out,`${name}.png`);await page.screenshot({path:f,fullPage:true});results.screenshots.push(path.basename(f));write()}
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const ctx=await b.newContext({viewport:{width:1366,height:920},acceptDownloads:true});const page=await ctx.newPage();
page.on('response',async r=>{try{const u=new URL(r.url());if(u.pathname.startsWith('/api/v1/')){const meta={path:u.pathname,method:r.request().method(),status:r.status()};results.responses.push(meta);}}catch{}});
page.on('pageerror',e=>{results.limitations.push('Error JavaScript navegador: '+e.message.slice(0,160));write()});
try{
 phase='registro'; await page.goto(base+'/registro',{waitUntil:'networkidle',timeout:45000}); await page.getByRole('heading',{name:'Crear cuenta'}).waitFor({timeout:30000});
 log('LIVE-REG-UI','APROBADO',{url:page.url(),nameField:await page.locator('input[name="name"]').count()});
 await snap(page,'01_registro_formulario');
 await page.locator('input[name="name"]').fill('Investigador QA PFC');await page.locator('input[name="email"]').fill(testEmail);await page.locator('input[name="password"]').fill(testPassword);
 let regR=page.waitForResponse(r=>r.url().includes('/auth/registro/')&&r.request().method()==='POST',{timeout:35000});
 await page.getByRole('button',{name:'Registrar investigador'}).click();let reg=await regR;let regStatus=reg.status();
 log('LIVE-REG-POST',regStatus===201?'APROBADO':'FALLIDO',{http:regStatus,apiPath:new URL(reg.url()).pathname});
 if(regStatus!==201){const msg=(await page.locator('[role="alert"]').allTextContents()).join(' ').slice(0,250);log('LIVE-REG-ERROR','FALLIDO',{uiError:msg}); await snap(page,'02_registro_error');throw new Error('Registro bloqueado por API '+regStatus)}
 accountCreated=true; await page.waitForURL(/\/panel/, {timeout:35000}); log('LIVE-AUTH-PANEL','APROBADO',{url:page.url()});await snap(page,'02_panel_autenticado');
 const ck=await ctx.cookies();log('LIVE-COOKIE-FLAGS','OBSERVADO',{refresh:ck.filter(c=>c.name.toLowerCase().includes('refresh')).map(c=>({name:c.name,secure:c.secure,httpOnly:c.httpOnly,sameSite:c.sameSite})),csrf:ck.filter(c=>c.name==='csrftoken').map(c=>({secure:c.secure,httpOnly:c.httpOnly,sameSite:c.sameSite}))});
 phase='crear_muestra'; await page.goto(base+'/nueva-muestra',{waitUntil:'networkidle',timeout:40000});await page.locator('input[placeholder*=Carumas]').waitFor({timeout:25000});
 await page.getByRole('button',{name:'Continuar a carga'}).click();await page.getByRole('alert').waitFor({timeout:7000});log('LIVE-MUESTRA-VALIDACION','APROBADO',{errorMessages:(await page.getByRole('alert').innerText()).slice(0,250)});
 await page.getByRole('button',{name:/Usar fecha de hoy/}).click();log('LIVE-FECHA-HOY','APROBADO',{populated:!!await page.locator('input[type="date"]').inputValue()});
 await page.locator('input[placeholder="MOQ-2026-019"]').fill('QA-'+uid.toUpperCase());await page.locator('input[placeholder="Ej.: Carumas"]').fill('PFC QA Arequipa - muestra sintética');await page.locator('input[placeholder="-16.72"]').fill('-16.4');await page.locator('input[placeholder="-70.69"]').fill('-71.5');
 await page.getByRole('button',{name:/Seleccionar ubicación en Google Maps/}).click();await page.waitForTimeout(1800);log('LIVE-MAPA-UI','OBSERVADO',{mapVisible:await page.locator('#selector-mapa-muestra').count(),text:(await page.locator('#selector-mapa-muestra').innerText()).slice(0,200)});await snap(page,'03_muestra_mapa');await page.getByRole('button',{name:/Ocultar Google Maps/}).click();
 let sampleR=page.waitForResponse(r=>r.url().match(/\/api\/v1\/muestras\/$/)&&r.request().method()==='POST',{timeout:30000});await page.getByRole('button',{name:'Continuar a carga'}).click();let sR=await sampleR;let sData=null;try{sData=await sR.json()}catch{}sampleId=sData?.results?.id_muestra||null;log('LIVE-MUESTRA-POST',sR.status()===201?'APROBADO':'FALLIDO',{http:sR.status(),sampleId});await page.waitForURL(/cargar-imagenes/, {timeout:16000});await snap(page,'04_carga_imagenes_vacia');
 phase='edicion';await page.getByRole('button',{name:'Volver a datos'}).click();await page.waitForURL(/nueva-muestra/, {timeout:20000});await page.locator('textarea').fill('Prueba funcional autorizada 10-11-2026; sin uso científico');let editR=page.waitForResponse(r=>r.url().match(/\/api\/v1\/muestras\/\d+\/$/)&&r.request().method()==='PATCH',{timeout:25000});await page.getByRole('button',{name:'Guardar cambios y continuar'}).click();const edit=await editR;log('LIVE-MUESTRA-PATCH',edit.status()===200?'APROBADO':'FALLIDO',{http:edit.status()});await page.waitForURL(/cargar-imagenes/,{timeout:20000});
 phase='upload';const input=page.locator('input[type="file"]');await input.setInputFiles(src);await page.waitForTimeout(600);log('LIVE-IMAGEN-SELECT','APROBADO',{selected:(await page.locator('li').allTextContents()).some(s=>s.includes('LC C4.jpg')),imageBytes:fs.statSync(src).size});await snap(page,'05_imagen_real_seleccionada');
 const anR=page.waitForResponse(r=>r.url().match(/\/api\/v1\/analisis\/$/)&&r.request().method()==='POST',{timeout:90000});await page.getByRole('button',{name:'Iniciar análisis real'}).click();await page.waitForURL(/progreso/, {timeout:20000});const ar=await anR;let ad=null;try{ad=await ar.json()}catch{}if(ad?.results?.id_analisis)analysisIds=[ad.results.id_analisis];log('LIVE-ANALISIS-POST',[201,202].includes(ar.status())?'APROBADO':'FALLIDO',{http:ar.status(),analysisIds,state:ad?.results?.estado||null});await snap(page,'06_progreso_inicio');
 try{await page.getByText('Completada',{exact:true}).first().waitFor({timeout:180000});log('LIVE-ANALISIS-TERMINAL','APROBADO',{status:'COMPLETADO'});}catch(err){log('LIVE-ANALISIS-TERMINAL','PENDIENTE',{reason:'No se observó estado COMPLETADO dentro de ventana de espera'});}
 await snap(page,'07_progreso_final');
 phase='reportes';if(analysisIds.length){const rep=await page.evaluate(async ids=>{const r=await fetch(`/api/v1/analisis/${ids[0]}/reporte/`,{credentials:'include'});return {status:r.status,contentType:r.headers.get('content-type')}},analysisIds);log('LIVE-REPORTE-DIRECTO','OBSERVADO',rep)}
 await page.goto(base+'/historial',{waitUntil:'networkidle',timeout:40000});log('LIVE-HISTORIAL-UI','OBSERVADO',{url:page.url(),heading:(await page.locator('main').innerText()).slice(0,150)});await snap(page,'08_historial');
 phase='export_csv';const downloadPromise=page.waitForEvent('download',{timeout:30000});const exportResponse=page.waitForResponse(r=>r.url().includes('/resultados/exportar/')&&r.request().method()==='GET',{timeout:30000});await page.getByRole('button',{name:'Exportar análisis CSV'}).click();const downloaded=await downloadPromise;const csvResponse=await exportResponse;const csvPath=path.join(out,'cp08_export_produccion.csv');await downloaded.saveAs(csvPath);const csvText=fs.readFileSync(csvPath,'utf8');const csvLines=csvText.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);const columns=csvLines[0].split(';').length;log('CP08-EXPORTACION-CSV',(csvResponse.status()===200&&columns===21)?'APROBADO':'FALLIDO',{http:csvResponse.status(),rows:csvLines.length-1,columns,bytes:Buffer.byteLength(csvText),filename:downloaded.suggestedFilename(),sha256:crypto.createHash('sha256').update(csvText).digest('hex')});await snap(page,'10_csv_exportado');
 if(analysisIds.length){await page.goto(base+'/reporte?ids='+analysisIds.join(','),{waitUntil:'networkidle',timeout:40000});log('CP08-REPORTE-INTERFAZ','OBSERVADO',{id:analysisIds[0],exportButton:await page.getByRole('button',{name:'Exportar CSV'}).count()});await snap(page,'11_reporte_exportable');}
 await page.goto(base+'/panel',{waitUntil:'networkidle',timeout:40000});log('LIVE-RELOAD-SESION','OBSERVADO',{url:page.url(),loginDisplayed:await page.locator('input[name="password"]').count()>0});await snap(page,'09_panel_recarga');
}catch(err){log('LIVE-EXCEPCION','BLOQUEADO',{phase,error:String(err.message).slice(0,300)});try{await snap(page,'zz_excepcion_'+phase)}catch{}}
finally{results.account_created=accountCreated;results.sample_id=sampleId;results.analysis_ids=analysisIds;write();await b.close()}
})().catch(e=>{console.log('FATAL_SAFE='+e.message.slice(0,200));process.exitCode=1});





