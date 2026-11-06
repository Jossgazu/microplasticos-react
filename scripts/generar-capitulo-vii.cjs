/**
 * Capítulo VII — versión documental actualizada desde evidencia local E2E.
 * Genera HTML editable y PDF autónomo, sin alterar la app productiva.
 * Ejecutar desde frontend: node scripts/generar-capitulo-vii.cjs
 */
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { chromium } = require("@playwright/test");

const ROOT = path.resolve(__dirname, "..");
const SOURCE = path.join(ROOT, "artifacts", "auditoria-produccion-2026-11-05");
const OUTPUT = path.join(ROOT, "artifacts", "capitulo-vii-actualizado-2026-11-05");
fs.mkdirSync(OUTPUT, { recursive: true });
const report = JSON.parse(fs.readFileSync(path.join(SOURCE, "resultados.json"), "utf8"));
const csv = fs.readFileSync(path.join(SOURCE, "resultados-prueba.csv"), "utf8").trim().split(/\r?\n/);
const cols = csv[0].split(";");
const observations = csv.slice(1).map((line) => Object.fromEntries(line.split(";").map((v,i)=>[cols[i],v])));
const evidences = report.results.filter(v=>v.step && v.file);
const esc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const captureSrc = file => "../auditoria-produccion-2026-11-05/" + encodeURIComponent(file);
const artifactSrc = file => "../" + encodeURIComponent(file);
const n = v => Number(v).toLocaleString("es-PE",{maximumFractionDigits:2});
const stats = {
  count: observations.length,
  confidence: observations.map(p=>Number(p.confianza_n4)),
  area: observations.map(p=>Number(p.area_um2)),
  klass: Array.from(new Set(observations.map(p=>p.clase_n4))),
};
const avgConf=stats.confidence.reduce((s,v)=>s+v,0)/Math.max(1,stats.count);

const inventory=[
  ["P-01","Portada","Acceso público","Ingreso, Registro","E2E"],
  ["P-02","Ingreso y registro","Autenticación y cuenta","Correo, clave, nombre; errores","E2E"],
  ["P-03","Panel principal","Actividad y navegación","Contadores, accesos a nueva muestra e historial","E2E"],
  ["P-04","Nueva muestra","RF-10","Código, fecha, punto, latitud, longitud, observaciones","E2E"],
  ["P-05","Carga de microfotografías","RF-10 / validación de archivos","JPEG/PNG/WebP, canal LED, hasta 20 archivos","E2E"],
  ["P-06","Progreso de análisis","RF-02 / retroalimentación","Cola, procesamiento, éxito, error y reintento","E2E parcial"],
  ["P-07","Reporte de detecciones","RF-11, RF-13","Vista anotada, métricas, histogramas, tabla y CSV","E2E"],
  ["P-08","Historial","RF-12","Fechas, estado, fila [Ver], exportación","E2E"],
  ["P-09","Usuarios (administración)","RBAC / Cap. V","Cuentas, roles, estado y acciones","Código; sin E2E"],
  ["P-10","Importación de modelo .pt","RF-09 / observación asesor","Archivo de pesos, versión y guardado","Código; sin E2E"],
  ["P-11","Dataset YOLO ZIP","RF-01","Versiones, archivo .zip, nombre y descripción","Código; sin E2E"],
  ["P-12","Reentrenamiento","RF-09","Dataset, épocas, progreso, métricas y activación","Código; sin E2E"],
];

const rows = a=>a.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('');
const h1 = (section,title,subtitle) => '<div class="sectionhead"><span>'+section+'</span><h2>'+title+'</h2>'+(subtitle?'<p>'+subtitle+'</p>':'')+'</div>';
const chapterPage = (className,body)=>'<section class="paper '+(className||'')+'">'+body+'</section>';
const figure = (title,img,caption,tag="",real=true) => chapterPage('figure-page',
   '<div class="figure-top"><span>CAPÍTULO VII / EVIDENCIA VISUAL</span><span>'+esc(tag)+'</span></div>'+
   '<h3>'+esc(title)+'</h3><div class="shot"><img src="'+img+'" alt="'+esc(title)+'"></div>'+
   '<div class="figcaption">'+esc(caption)+'</div>'+
   '<div class="figmeta">'+(real?'Captura de ejecución en producción · 05/11/2026':'Captura previa / referencia de código · no sustituye E2E actual')+'</div>'
);
const statuses = {
 "01-portada.png":"INICIO",
 "02-registro-vacio.png":"CASO NEGATIVO",
 "03-registro-error-vacio.png":"VALIDACIÓN",
 "04-registro-correo-invalido.png":"VALIDACIÓN",
 "05-registro-clave-corta.png":"VALIDACIÓN",
 "06-registro-listo.png":"PASO POSITIVO",
 "07-panel-inicial.png":"PASO POSITIVO",
 "08-muestra-vacia.png":"ESTADO CARGANDO",
 "09-muestra-validacion.png":"VALIDACIÓN",
 "10-muestra-latitud-invalida.png":"VALIDACIÓN",
 "11-muestra-lista.png":"PASO POSITIVO",
 "12-carga-vacia.png":"PASO POSITIVO",
 "13-carga-sin-imagen.png":"VALIDACIÓN",
 "14-carga-formato-invalido.png":"VALIDACIÓN",
 "15-imagen-cargada.png":"PASO POSITIVO",
 "16-progreso-inicial.png":"PROCESANDO",
 "17-progreso-final.png":"COMPLETADO",
 "18-reporte-general.png":"REPORTE",
 "19-reporte-exportar.png":"EXPORTACIÓN CSV",
 "20-reporte-ir-historial.png":"NAVEGACIÓN",
 "21-historial.png":"HISTORIAL",
 "22-historial-ver.png":"NAVEGACIÓN",
 "23-reporte-desde-historial.png":"REPORTE",
 "24-cerrar-sesion.png":"SALIDA",
 "25-portada-tras-salir.png":"SESIÓN CERRADA",
 "26-login-vacio.png":"VALIDACIÓN",
 "27-login-error.png":"ERROR CONTROLADO",
 "28-login-correcto.png":"PASO POSITIVO",
 "29-panel-reingreso.png":"PASO POSITIVO",
};

const stepText = {
  1:"Abrir 'Registrarse'. Entrada desde la portada a la opción Crear cuenta.",
  2:"Presionar Registrar investigador sin completar campos.",
  3:"El sistema exige nombre completo y lo indica junto al formulario.",
  4:"Rechazar dirección de correo sin formato válido.",
  5:"Rechazar contraseña de menos de 8 caracteres.",
  6:"Completar nombre, correo válido y clave; crear cuenta y entrar al panel.",
  7:"Desde Panel seleccionar '+ Nueva muestra' (también disponible en el menú).",
  8:"Esperar carga de vista. Este estado no equivale a error de validación.",
  9:"Continuar con campos vacíos; aparecen mensajes de obligatoriedad.",
  10:"Ingresar latitud fuera de [-90,90]; la aplicación presenta mensaje de rango.",
  11:"Completar código, fecha y punto; pulsar 'Continuar a carga'.",
  12:"Abrir zona de carga y elegir archivos.",
  13:"Sin una imagen, el sistema impide el inicio del análisis.",
  14:"Archivo ajeno a JPEG/PNG/WebP es descartado con su motivo.",
  15:"Elegir microfotografía válida; seleccionar canal LED; pulsar 'Iniciar análisis real'.",
  16:"Ver estado por imagen mientras el backend ejecuta YOLO11.",
  17:"Completado 1/1 y 100 %; pulsar 'Ver reporte (1)'.",
  18:"Consultar imagen anotada, contadores, gráficas y tabla.",
  19:"Descargar el reporte en CSV desde la vista de resultados.",
  20:"Navegar a Historial desde el menú lateral.",
  21:"Consultar la nueva muestra en el historial actualizado.",
  22:"Pulsar el enlace '[Ver]' del análisis escogido.",
  23:"Abrir nuevamente el reporte persistido (el título automático de la prueba produjo un falso negativo por selector).",
  24:"Seleccionar Cerrar sesión en el menú.",
  25:"Confirmar la vuelta a la portada pública.",
  26:"Acceder al formulario de inicio de sesión.",
  27:"Enviar credenciales incorrectas; respuesta controlada (401 del servidor).",
  28:"Ingresar con las credenciales correctas de la cuenta de prueba.",
  29:"Comprobar el retorno al panel, conservando el análisis en el historial."
};
const actionTable=[
  ["Autenticación","Correo / contraseña","Texto e input password","Correo válido, contraseña ≥8 caracteres","Ingresar o registrar; errores genéricos sin revelar usuario"],
  ["Autenticación","Nombre completo","Texto","Obligatorio al crear cuenta; mínimo 2 caracteres","Crea investigador"],
  ["Muestra","Código de muestra","Texto","Obligatorio; máximo 20 caracteres, unicidad validada por API","Crear muestra"],
  ["Muestra","Fecha de colecta","Fecha","Obligatoria; contrastar regla de fecha con API","Guardar fecha"],
  ["Muestra","Punto de monitoreo","Texto","Obligatorio; máximo 120 caracteres","Guardar procedencia"],
  ["Muestra","Latitud / longitud","Número opcional","Latitud -90..90, longitud -180..180","Asociar georreferencia"],
  ["Muestra","Observaciones","Texto multilínea","Opcional; máximo 300 caracteres","Guardar notas"],
  ["Carga","Microfotografía","Archivo","JPEG/PNG/WebP, ≤10 MB, ≤20 por lote; sin repetidos","Añadir / quitar y mostrar miniatura"],
  ["Carga","Canal LED","Selección","Valor obligatorio; por defecto BLANCO (RGB)","Enviar análisis"],
  ["Progreso","Estado y reintento","Estado / botón","Reintentar solo una imagen fallida después de terminar el lote","Ejecutar análisis individual"],
  ["Reporte","Filtros y tablas","Select / tabla","Clases disponibles FIBRA y FRAGMENTO; 20 filas por página","Filtrar, comparar y revisar resultados"],
  ["Reporte","Exportar CSV","Botón","Análisis disponible","Descargar CSV; no se verificó PDF"],
  ["Historial","Fechas y estado","Fechas / select","Estados registrados: completado, proceso, error","Filtrar análisis"],
  ["Historial","[Ver]","Botón","Análisis visible al usuario","Cargar el reporte persistido"],
  ["Usuarios","Rol, activo y acciones","Select / tabla","Solo administrador; autorización debe comprobarse en servidor","Gestionar usuarios"],
  ["Modelo","Archivo .pt / versión","Archivo / texto","Extensión .pt, ≤150 MB; versión requerida","Importar pesos en vista de reentrenamiento"],
  ["Dataset","Archivo YOLO .zip","Archivo / texto","ZIP ≤250 MB; nombre y versión obligatorios","Registrar dataset YOLO"],
  ["Reentrenamiento","Dataset y épocas","Select / número","Dataset obligatorio; épocas entre 1 y 300","Lanzar ejecución (sin E2E en producción)"],
];

const mainFrames=[
 [1,"P-01 · Portada pública","@01-portada-recorte.png","Entrada pública: botones de acceso/registro y explicación del sistema."],
 [2,"P-02 · Registro de investigador","06-registro-listo.png","Formulario real de registro con nombre completo, correo y contraseña."],
 [3,"P-03 · Panel principal","07-panel-inicial.png","Menú lateral, resumen de actividad y acceso a nueva muestra."],
 [4,"P-04 · Alta de muestra","11-muestra-lista.png","Formulario de procedencia con código, fecha, punto, georreferencia y observaciones."],
 [5,"P-05 · Carga de imágenes","15-imagen-cargada.png","Carga con miniatura, contador del lote, LED y botón de análisis."],
 [6,"P-06 · Progreso","17-progreso-final.png","Procesamiento secuencial, finalización y enlace al reporte."],
 [7,"P-07 · Reporte de detecciones","@18-reporte-resumen.png","Resumen del análisis, métricas principales e imagen anotada."],
 [8,"P-08 · Historial","21-historial.png","Filtros, lista cronológica y acceso [Ver]."],
];

const svgGrid=()=>{
 const w=940,h=320;const hist=stats.confidence.map(v=>Math.round(v*100));
 const bars=hist.map((val,i)=>'<rect x="'+(85+i*180)+'" y="'+(255-val*1.9)+'" width="104" height="'+(val*1.9)+'" rx="2" fill="'+(i===0?'#0a6257':'#bf9156')+'"/><text x="'+(137+i*180)+'" y="'+(247-val*1.9)+'" text-anchor="middle" font-size="16" fill="#17332f">'+val+'%</text><text x="'+(137+i*180)+'" y="288" font-size="14" text-anchor="middle">Fibra '+(i+1)+'</text>').join('');
 return '<svg viewBox="0 0 '+w+' '+h+'" class="data-svg"><line x1="60" y1="255" x2="625" y2="255" stroke="#435955"/><line x1="60" y1="60" x2="60" y2="255" stroke="#435955"/>'+bars+
  '<text x="715" y="112" fill="#0a6257" font-size="60" font-weight="700">3</text><text x="715" y="140" fill="#435955" font-size="16">detecciones</text>'+
  '<text x="715" y="195" fill="#0a6257" font-size="45" font-weight="700">'+(avgConf*100).toFixed(1).replace(".",",")+'%</text><text x="715" y="220" fill="#435955" font-size="16">confianza media del ejemplo</text>'+
  '</svg>';
};
const svgScatter=()=>{
 const points=stats.area.map((v,i)=>({x:70+(v/27000)*750,y:245-stats.confidence[i]*210}));
 return '<svg viewBox="0 0 930 300" class="data-svg"><line x1="70" y1="245" x2="875" y2="245" stroke="#435955" stroke-width="2"/><line x1="70" y1="30" x2="70" y2="245" stroke="#435955" stroke-width="2"/>'+
 [0,.25,.5,.75,1].map(v=>'<line x1="70" y1="'+(245-v*210)+'" x2="875" y2="'+(245-v*210)+'" stroke="#d7d7cf"/><text x="18" y="'+(250-v*210)+'" font-size="12">'+v.toFixed(2)+'</text>').join('')+
 points.map((p,i)=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="9" fill="#0a6257"/><text x="'+(p.x+12)+'" y="'+(p.y-13)+'" font-size="12">#'+(i+1)+'</text>').join('')+
 '<text x="380" y="285" font-size="16">Área estimada de caja (µm²*)</text><text x="82" y="24" font-size="14">Confianza de detección</text></svg>';
};
const svgCurve=()=>'<svg viewBox="0 0 950 330" class="data-svg">'+
 [20,40,60,80].map(v=>'<line x1="75" y1="'+(290-v*2.4)+'" x2="900" y2="'+(290-v*2.4)+'" stroke="#d7d7cf"/><text x="30" y="'+(294-v*2.4)+'" font-size="14">'+v+'%</text>').join('')+
 '<line x1="75" y1="290" x2="900" y2="290" stroke="#435955"/>'+
 '<polyline points="130,170 470,158 820,134" fill="none" stroke="#a87d46" stroke-width="5"/>'+
 '<polyline points="130,175 470,160.4 820,134" fill="none" stroke="#0a6257" stroke-width="5"/>'+
 [['10',130],['11',470],['13',820]].map(([lab,x])=>'<text x="'+x+'" y="319" font-size="16" text-anchor="middle">Semana '+lab+'</text>').join('')+
 '<circle cx="130" cy="170" r="7" fill="#a87d46"/><circle cx="470" cy="158" r="7" fill="#a87d46"/><circle cx="820" cy="134" r="7" fill="#a87d46"/>'+
 '<circle cx="130" cy="175" r="7" fill="#0a6257"/><circle cx="470" cy="160.4" r="7" fill="#0a6257"/><circle cx="820" cy="134" r="7" fill="#0a6257"/>'+
 '<text x="600" y="43" font-size="15" fill="#a87d46">— Planificado</text><text x="730" y="43" font-size="15" fill="#0a6257">— Real</text></svg>';
const flowMap='<div class="flowchart"><div class="fbox">P-01<br>Portada</div><b>→</b><div class="fbox">P-02<br>Acceso / registro</div><b>→</b><div class="fbox">P-03<br>Panel</div><b>→</b><div class="fbox">P-04<br>Nueva muestra</div><b>→</b><div class="fbox">P-05<br>Imágenes + LED</div><b>→</b><div class="fbox">P-06<br>Progreso</div><b>→</b><div class="fbox">P-07<br>Reporte / CSV</div></div><div class="flowchart secondary"><div class="fbox">P-03<br>Panel</div><b>→</b><div class="fbox">P-08<br>Historial</div><b>→</b><div class="fbox">P-07<br>Reporte</div><span>·</span><div class="fbox admin">Solo admin:<br>P-09 Usuarios</div><b>→</b><div class="fbox admin">P-10 Modelo .pt<br>P-11 Dataset</div><b>→</b><div class="fbox admin">P-12 Entrenar</div></div>';

const css = `
@page{size:A4 landscape;margin:12mm 14mm}
:root{--ink:#172926;--petrol:#0b6155;--paper:#f8f7f2;--line:#bbbcb4;--muted:#566b65;--orange:#c48e4b;--red:#bb483e;}
*{box-sizing:border-box}body{margin:0;background:#e8e6df;color:var(--ink);font-family:"Segoe UI",Arial,sans-serif}
.paper{break-after:page;page-break-after:always;page-break-inside:avoid;min-height:176mm;background:var(--paper);padding:8mm 8mm 6mm;position:relative;overflow:hidden}
.paper:last-child{break-after:auto}.kicker,.figure-top,.small-title{font:700 11px/1.5 Consolas,monospace;letter-spacing:2.2px;text-transform:uppercase;color:var(--petrol)}
.cover{display:flex;flex-direction:column;justify-content:space-between;background:var(--ink);color:var(--paper);padding:18mm}
.cover .kicker{color:#b4e0d4}.cover h1{font:normal 55px/1.04 Georgia,serif;max-width:800px;margin:18px 0}
.cover h1 em{color:#92c8b8;font-style:normal}.cover .intro{font-size:17px;line-height:1.5;max-width:820px;color:#c5d2ce}
.cover .meta{display:flex;justify-content:space-between;border-top:1px solid #58716d;padding-top:15px;font-size:13px;color:#d1ddd8}
.sectionhead{border-bottom:2px solid var(--ink);padding-bottom:12px;margin-bottom:17px}.sectionhead span{font:700 11px Consolas,monospace;letter-spacing:2px;color:var(--petrol)}.sectionhead h2{font:normal 34px Georgia,serif;margin:6px 0}.sectionhead p{font-size:14px;line-height:1.35;max-width:880px;margin:6px 0 0;color:var(--muted)}
.paper h3{font:normal 25px Georgia,serif;margin:10px 0}.paper h4{font:600 17px Georgia,serif;margin:15px 0 7px}
p,li{font-size:13px;line-height:1.45}p{margin:9px 0}ul{padding-left:20px}.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.three{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.panel{border:1px solid var(--line);padding:14px;background:#fffefb}.panel strong{color:var(--petrol)}
.data-table{border-collapse:collapse;width:100%;font-size:11.4px;background:#fffefb;margin:8px 0}.data-table th{background:var(--ink);color:white;text-align:left;font-weight:600;line-height:1.4}.data-table th,.data-table td{border:1px solid #aeb4ac;padding:6px 8px;vertical-align:top}.data-table tr:nth-child(even) td{background:#f0f1ec}
.muted{color:var(--muted)}.note{border-left:4px solid var(--orange);padding:10px 13px;background:#f2eee5;font-size:12px}.note-red{border-left-color:var(--red)}
.number{display:inline-grid;place-items:center;width:23px;height:23px;border-radius:50%;background:var(--red);color:white;font:bold 12px Consolas;margin-right:6px;vertical-align:middle}
.figure-page{display:flex;flex-direction:column}.figure-top{display:flex;justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:9px;color:var(--muted)}
.figure-page h3{font-size:23px;margin:10px 0}.shot{display:flex;align-items:center;justify-content:center;flex:1;min-height:0;overflow:hidden;background:white;border:1px solid #c9cec7}.shot img{object-fit:contain;width:100%;height:135mm;display:block}.figcaption{font-size:13px;line-height:1.35;margin-top:9px}.figmeta{font:10px Consolas,monospace;color:var(--muted);margin-top:5px}
.contact{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.evidence{border:1px solid #b6beb7;padding:7px;min-height:75mm}.evidence h4{font:600 12px Consolas,monospace;letter-spacing:.2px;margin:0 0 5px}.evidence img{width:100%;height:57mm;object-fit:contain;background:white}.evidence p{font-size:10.2px;margin:3px 0 0;line-height:1.25}
.state{font:700 9px Consolas;color:var(--petrol);letter-spacing:1px}
.data-svg{width:100%;max-height:70mm;border:1px solid #d3d8d0;background:#fff}
.metric{border:1px solid var(--line);padding:14px}.metric strong{display:block;font:normal 37px Georgia,serif;color:var(--petrol)}.metric small{font-size:11px;color:var(--muted)}
.flowchart{display:flex;align-items:center;gap:7px;justify-content:center;margin:21px 0;flex-wrap:nowrap}.flowchart b{font-size:20px;color:var(--petrol)}.flowchart span{color:var(--line)}.fbox{background:white;border:1px solid #aeb5ad;min-height:58px;padding:10px 7px;text-align:center;font-size:11px;line-height:1.4;flex:1}.fbox.admin{background:#edf2ef;border-color:#85a99e}.flowchart.secondary{margin-top:20px}
.smallchart{height:65mm}.mock{display:grid;grid-template-columns:165px 1fr;border:2px solid #a9b4aa;background:white;height:93mm}.mock aside{padding:20px 14px;border-right:1px solid #a9b4aa}.mock aside span{display:block;height:18px;border-bottom:1px solid #e1e4df;margin-bottom:11px;font:12px Consolas}.mock section{padding:18px 23px}.sketch-row{display:flex;gap:13px;margin-top:13px}.sketch-card{border:1px dashed #879a94;padding:15px;flex:1}.sketch-bar{height:14px;background:#dce2dd;border:1px solid #c8d4cd;margin:8px 0}.sketch-title{font:normal 27px Georgia,serif}.sketch-btn{display:inline-block;padding:8px 13px;background:#e5eee8;border:1px solid #85a99e;font-size:11px}
.admin-grid{display:grid;grid-template-columns:1fr 1fr;gap:13px}.admin-wire{border:1px solid #9dafaa;background:#fff;padding:14px;min-height:59mm}.admin-wire h4{font:normal 19px Georgia,serif;margin:0 0 8px}.admin-wire .tiny{font:11px Consolas,monospace;line-height:1.55;color:#425d55}.admin-wire .field-row{display:flex;gap:6px;margin:9px 0}.admin-wire .field-row span{display:inline-block;flex:1;padding:9px;border:1px solid #aeb9b1;background:#f3f5f0;color:#43635c;font:10px Consolas,monospace}.admin-wire .full{height:40px;border:1px dashed #8ca49b;text-align:center;padding:12px;font:11px Consolas,monospace}.admin-wire .tinytable{height:29px;background:repeating-linear-gradient(0deg,#f0f3ef,#f0f3ef 8px,white 8px,white 14px);border:1px solid #bec8c0}.evidence.solo{grid-column:1/-1}.evidence.solo img{height:115mm}.evidence.solo{min-height:125mm}
@media screen{.paper{width:297mm;min-height:210mm;margin:14px auto;box-shadow:0 12px 35px #0002}.shot img{height:137mm}}
@media print{body{background:white}.paper{width:auto;height:186mm;min-height:186mm;box-shadow:none;margin:0}.shot img{height:129mm}.contact .evidence{height:76mm}.contact .evidence img{height:55mm}}
`;

let pages=[];
pages.push(chapterPage('cover', '<div><div class="kicker">UCSM / Proyecto de Fin de Carrera / Práctica 7</div><h1>CAPÍTULO VII<br><em>Diseño de interfaces</em><br>del sistema</h1><p class="intro">Wireframes de estructura, pantallas reales y recorridos numerados para el sistema web de análisis de microplásticos aerotransportados. Revisión contrastada con la guía, el libro y la auditoría E2E de producción.</p></div><div class="meta"><span>Ayaque Calla, Rodrigo Percy · Gallegos Zúñiga, Josse Manuel</span><span>Moquegua / Proyecto académico · 05.11.2026</span></div>'));
pages.push(chapterPage('',h1('1 · Diseño de interfaces','Objeto, alcance y evidencia','Aplicación React/Vite integrada con Django REST y detector YOLO11; comparación entre diseño previsto y comportamiento observado en producción.')+
 '<div class="two"><div class="panel"><h4>Base documental</h4><p>Se tomó como estructura la Unidad 4 del Capítulo 2 del libro (pp. 69–71) y la Práctica 7 de la guía (pp. 23–24). Ambas requieren inventario, wireframes, tabla de elemento/tipo/validación/acción y mapa de navegación, además del seguimiento del proyecto.</p><p>La edición sustituye la distribución histórica atribuida al Cañón del Colca por los rótulos efectivos de <strong>Moquegua</strong> y los campos implementados, sin confundir prototipos con comprobaciones E2E.</p></div><div class="panel"><h4>Fuentes verificadas</h4><p><strong>29 capturas</strong> E2E del 05/11/2026, registro de resultados, CSV exportado y archivos React en el repositorio. Las capturas muestran eventos de éxito y de validación, marcados con círculos numerados por la auditoría.</p><p>La prueba completó una muestra de QA con <strong>3 detecciones de fibra</strong>. Esto prueba una interacción funcional, no precisión científica, detección de polímeros, segmentación o aprobación de roles administrativos.</p></div></div>'+
 '<div class="note"><strong>Convención visual:</strong> E2E = paso observado en producción; Código = interfaz disponible en repositorio, sin recorrido E2E verificado; Propuesta = modificación de diseño planteada para aprobación. No se presentan datos ilustrativos como resultados medidos.</div>'));
pages.push(chapterPage('',h1('1.1 · Inventario','Pantallas y trazabilidad','Pantallas actuales + vistas administrativas contempladas en el código. Se diferencia lo observado del diseño no ensayado.')+
 '<table class="data-table"><thead><tr><th>Clave</th><th>Pantalla</th><th>Origen</th><th>Contenido / acción</th><th>Evidencia</th></tr></thead><tbody>'+rows(inventory.map(r=>r.map(esc)))+'</tbody></table>'+
 '<p class="note">Los trece requerimientos funcionales previos deben confrontarse con la implementación. No se infiere que una pantalla existente demuestre todos los RF originalmente previstos: la versión activa detecta FIBRA/FRAGMENTO y no determina el polímero PET/PE/PP.</p>'));
pages.push(chapterPage('',h1('1.2 · Wireframes','Estructura reutilizable de la interfaz','Composición fiel al diseño observado: encabezado superior, navegación lateral y espacio central amplio, sobre una paleta sobria.')+
 '<div class="mock"><aside><span>● Panel</span><span>● Nueva muestra</span><span>● Historial</span><span style="color:#b56e5f">● Cerrar sesión</span></aside><section><div class="sketch-title">Título de la pantalla</div><div class="sketch-bar" style="width:65%"></div><div class="sketch-row"><div class="sketch-card">KPI / Formulario / imagen</div><div class="sketch-card">KPIs / Controles / gráfica</div></div><div class="sketch-row"><div class="sketch-card">Tabla / estado por imagen</div><div class="sketch-card"><span class="sketch-btn">Acción principal →</span></div></div></section></div>'+
 '<p>Este wireframe representa el patrón transversal real. En la portada y autenticación se usa una composición centrada distinta, y las opciones de administración solo aparecen para el rol correspondiente. Las siguientes figuras muestran las pantallas de alta fidelidad empleadas como referencia y sus clics numerados.</p>'+
 '<div class="note">Se mantiene el propósito del wireframe de baja fidelidad exigido en la Unidad 4: revisar jerarquía, ubicación de controles y flujo, sin considerar las capturas como sustituto de la etapa conceptual.</div>'));

for(const [id,name,file,cap] of mainFrames){
 const src=file.startsWith("@")?encodeURIComponent(file.slice(1)):captureSrc(file);
 pages.push(figure(name,src,'Figura '+id+'. '+cap+' La indicación circular identifica el clic o elemento evaluado en la auditoría.',id===1?'P-01':('P-0'+id)));
}
pages.push(figure('P-07 · Gráficas y tabla del reporte real','18-reporte-graficas.png','Figura 8A. Ampliación de la zona de histogramas, dispersión y resultados tabulares efectivamente mostrados en producción.','P-07'));

pages.push(chapterPage('',h1('1.2 · Administración','Pantallas que requieren control de permisos','Las vistas existen en el código React, pero la auditoría del 05/11 no recorrió sus operaciones con una cuenta administradora.')+
 '<div class="two"><div class="panel"><h4>P-09 · Usuarios</h4><p>Tabla de cuentas, roles y estados; acciones de crear, modificar o activar. Acceso condicionado a usuario <strong>ADMINISTRADOR</strong>.</p><h4>P-10 · Importación de modelo</h4><p>El modelo se importa actualmente desde <em>Reentrenar</em> con archivo <code>.pt</code> y versión. Para atender la observación del asesor, se propone una vista específica cuya única acción principal sea <strong>Subir modelo</strong>.</p></div><div class="panel"><h4>P-11 · Dataset YOLO</h4><p>Formulario independiente para subir archivo ZIP con data.yaml, imágenes y etiquetas, y listado de versiones. No debe confundirse con importar pesos entrenados.</p><h4>P-12 · Reentrenar</h4><p>Selección de dataset, épocas, estado y activación del modelo. Su existencia en el código no acredita que un reentrenamiento completo se haya ejecutado en producción.</p></div></div>'+
 '<div class="note">Cambio de diseño pendiente de validación con el asesor: separar “subir modelo entrenado (.pt)” de “subir dataset (.zip)”. La aplicación actual muestra ambos procesos en módulos distintos, aunque importar .pt está dentro de Reentrenar.</div>'));
pages.push(chapterPage('',h1('1.2 · Administración','Wireframes estructurales de pantallas administrativas','Esquemas diseñados con los campos presentes en React y la observación documentada del asesor; sin afirmar pruebas E2E de estas operaciones.')+
 '<div class="admin-grid">'+
 '<div class="admin-wire"><h4>P-09 · Gestión de usuarios</h4><p class="tiny">Solo ADMINISTRADOR · tabla con filtros y acciones</p><div class="field-row"><span>Buscar usuario</span><span>Rol [Todos ▾]</span><span>Estado [Todos ▾]</span></div><div class="tinytable"></div><p class="tiny">[ + Nuevo usuario ]　[Editar]　[Activar / desactivar]</p></div>'+
 '<div class="admin-wire"><h4>P-10 · Subir modelo entrenado</h4><p class="tiny">Versión propuesta simplificada según el asesor</p><div class="full">Arrastrar archivo best.pt / seleccionar modelo</div><div class="field-row"><span>Versión del modelo *</span><span>Guardar modelo .pt</span></div><p class="tiny">Validación: .pt y versión; sin acciones de etiquetado</p></div>'+
 '<div class="admin-wire"><h4>P-11 · Dataset YOLO</h4><p class="tiny">Administración de archivos de entrenamiento</p><div class="field-row"><span>Nombre *</span><span>Versión *</span></div><div class="full">Archivo ZIP: data.yaml + imágenes + etiquetas</div><p class="tiny">[ Guardar dataset ]　[ Ver versiones ]</p></div>'+
 '<div class="admin-wire"><h4>P-12 · Reentrenamiento</h4><p class="tiny">Configurar / observar entrenamiento YOLO</p><div class="field-row"><span>Dataset [ ▾ ]</span><span>Épocas 1–300</span></div><div class="sketch-bar"></div><div class="field-row"><span>Ver métricas</span><span>Lanzar entrenamiento</span></div><p class="tiny">Activación del checkpoint condicionada al estado y permisos</p></div>'+
 '</div><p class="note">Estos dibujos son <strong>wireframes</strong>, no capturas del rol administrador. Las pantallas finales están condicionadas por validación con el asesor y ensayos de permisos.</p>'));
pages.push(figure('Vista administrativa de referencia: modelo YOLO',artifactSrc('04-admin-modelo.png'),'Figura 9. Pantalla administrativa disponible como evidencia previa: versión activa y configuración del reentrenamiento. No se afirma una ejecución administrativa E2E del 05/11.','P-10 / P-12',false));

pages.push(chapterPage('',h1('1.3 · Elementos de interfaz','Especificación de tipos y validaciones','Formato adaptado de la Tabla 42 del libro. Se incluyen reglas identificadas en React y se evita atribuir validaciones no comprobadas al backend.')+
 '<table class="data-table"><thead><tr><th>Pantalla</th><th>Elemento</th><th>Tipo</th><th>Validación</th><th>Acción asociada</th></tr></thead><tbody>'+rows(actionTable.slice(0,10).map(r=>r.map(esc)))+'</tbody></table>'));
pages.push(chapterPage('',h1('1.3 · Elementos de interfaz','Especificación complementaria','Acciones de consulta, administración y reportes, sujetas a control de acceso, datos disponibles y estado del análisis.')+
 '<table class="data-table"><thead><tr><th>Pantalla</th><th>Elemento</th><th>Tipo</th><th>Validación</th><th>Acción asociada</th></tr></thead><tbody>'+rows(actionTable.slice(10).map(r=>r.map(esc)))+'</tbody></table>'+
 '<p class="note">No se marcó “PDF descargable” ni “recuperación automática de contraseña” como funciones implementadas. El formulario informa expresamente que la recuperación por correo no está habilitada.</p>'));

pages.push(chapterPage('',h1('1.4 · Navegación','Mapa y secuencia de acciones','Los caminos reproducen la navegación implementada; los pasos de error retornan al mismo formulario para corregir la entrada.')+
 flowMap+
 '<div class="two"><div class="panel"><h4>Flujo principal (números de captura)</h4><p><strong>1 → 6 → 7 → 11 → 15 → 16 → 17 → 18 → 19 → 20 → 21 → 22 → 23 → 24 → 25 → 28 → 29.</strong></p><p>Registro, panel, muestra, microfotografía, análisis, reporte, CSV, historial, cierre de sesión y reingreso.</p></div><div class="panel"><h4>Ramas de error</h4><p>Registro: 2–5 (datos vacíos, correo inválido y contraseña corta). Muestra: 9–10 (obligatorios y latitud). Carga: 13–14 (sin imagen / tipo no admitido). Inicio: 27 (contraseña incorrecta).</p></div></div>'));

pages.push(chapterPage('',h1('1.5 · Visualizaciones','Resultados reales de la prueba de producción','Se utilizan únicamente las tres detecciones de la muestra QA-883872643 exportadas a CSV el 05/11/2026, análisis 27, modelo yolo11m-mp-v1.')+
 '<div class="three"><div class="metric"><strong>'+stats.count+'</strong><small>partículas detectadas</small></div><div class="metric"><strong>3 / 0</strong><small>fibras / fragmentos</small></div><div class="metric"><strong>'+(avgConf*100).toFixed(1).replace(".",",")+' %</strong><small>confianza media (detecciones de este análisis)</small></div></div>'+
 '<h4>Gráfico 1 · Confianza por detección</h4>'+svgGrid()+
 '<p class="muted">La confianza no es exactitud de clasificación de polímeros. Las tres detecciones del CSV tienen clase FIBRA. El origen de estos valores es un único análisis de QA.</p>'));
pages.push(chapterPage('',h1('1.5 · Visualizaciones','Distribución geométrica de detecciones','Gráfico complementario al reporte web; las áreas son estimaciones a partir de las cajas de detección de YOLO, no medidas morfológicas calibradas con segmentación.')+
 '<h4>Gráfico 2 · Área estimada de caja frente a confianza</h4>'+svgScatter()+
 '<div class="two"><div class="panel"><h4>Valores de soporte</h4><table class="data-table"><thead><tr><th>Detección</th><th>Clase</th><th>Área estimada (µm²*)</th><th>Confianza</th></tr></thead><tbody>'+rows(observations.map((o,i)=>[String(i+1),o.clase_n4,n(Number(o.area_um2)),(Number(o.confianza_n4)*100).toFixed(2)+' %']))+'</tbody></table></div><div class="panel"><h4>Lectura adecuada</h4><p>La muestra contiene fibras; los porcentajes y áreas describen la salida de este análisis. El diseño del reporte puede incluir histograma de confianza, histograma de área y dispersión, como se observa en el código React/Recharts.</p><p>El asterisco en µm²* recuerda que la conversión depende del factor de calibración.</p></div></div>'));

pages.push(chapterPage('',h1('1.6 · Usabilidad','Errores corregidos y decisiones de diseño','La interfaz y el informe se revisan desde los criterios de Nielsen: visibilidad, consistencia, prevención de errores, feedback y control del usuario.')+
 '<table class="data-table"><thead><tr><th>Hallazgo en el capítulo anterior</th><th>Corrección aplicada</th><th>Fundamento</th></tr></thead><tbody>'+rows([
 ["Escenario “Cañón del Colca”","Sustituido por zona Moquegua y ejemplo Carumas; coherente con la web.","Coincidencia sistema/mundo real"],
 ["Clasificación PET/PE/PP y niveles N1–N4","Diferenciar requerimiento previsto y detector real de fibra/fragmento.","No inventar resultados"],
 ["Falsa promesa de PDF / restablecimiento por correo","Documentar CSV sí comprobado; recuperación por correo no habilitada.","Correspondencia con acciones reales"],
 ["Redis y procesamiento persistente en segundo plano","Documentar procesamiento secuencial disparado en frontend y necesidad de mantener vista abierta.","Visibilidad y limitación"],
 ["Únicamente JPG/PNG; LED inicialmente vacío","Añadir WebP, 20 × 10MB y canal predeterminado BLANCO.","Validación fiel al código"],
 ["P-09 mezcla subir dataset y modelo","Separar importación de .pt y dataset ZIP en el diseño propuesto.","Observación del asesor"],
 ["Cifras de ejemplo sin fuente","Usar únicamente análisis QA-883872643 y 3 partículas verificadas.","Trazabilidad"],
 ["Fallas E2E asumidas como defectos","Aislar dos falsos negativos de selector y verificar carga de imagen.","Interpretación de pruebas"]
 ].map(r=>r.map(esc)))+'</tbody></table>'));

pages.push(chapterPage('',h1('1.7 · Pruebas','Resultados positivos, negativos y limitaciones','Clasificación basada en la auditoría del 05/11/2026; no se extrapolan los casos comprobados a todos los escenarios posibles.')+
 '<div class="three"><div class="panel"><h4>Acciones completadas</h4><p>Registro e inicio de sesión, nueva muestra, validación del lote, análisis YOLO completado, descarga CSV, consulta de historial y salida/reingreso.</p></div><div class="panel"><h4>Errores controlados</h4><p>Correo inválido, clave corta, formulario incompleto, latitud fuera de rango, ausencia de imagen, formato ajeno y login incorrecto.</p></div><div class="panel"><h4>No acreditado en E2E</h4><p>Administración, reentrenamiento, subida de pesos/dataset, recuperación por correo, archivos máximos 20/20 y exportación PDF.</p></div></div>'+
 '<div class="note note-red"><strong>Resultados de la auditoría:</strong> “Reporte visible” y “Reporte desde historial” fallaron por búsqueda de texto exacto; los controles del reporte sí estaban visibles, por lo que parecen falsos negativos del selector. La imagen anotada no estaba cargada en el instante de captura, aunque su URL respondió HTTP 200 en consulta posterior. No se declara defecto persistente sin una nueva prueba explícita de <code>load</code>.</div>'));

pages.push(chapterPage('',h1('2 · Seguimiento y control','Tercer punto de control / curva S','Corte de Práctica 7 (semana 13) conservado del informe y contrastado con el seguimiento del repositorio.')+
 '<h4>Gráfico 3 · Avance acumulado: planificado frente a real</h4>'+svgCurve()+
 '<table class="data-table"><thead><tr><th>Control</th><th>Semana</th><th>Planificado acumulado</th><th>Real acumulado</th><th>Desviación</th></tr></thead><tbody>'+rows([["PC1","10","50 %","48 %","−2 pp"],["PC2","11","55 %","54 %","−1 pp"],["PC3","13","65 %","65 %","0 pp"]])+'</tbody></table>'+
 '<p>La diferencia documentada se reduce de −2 pp a 0 pp al tercer control. Esta gráfica <strong>no</strong> representa una medición nueva, sino los puntos de la línea base ya consignados.</p>'));
pages.push(chapterPage('',h1('2 · Seguimiento y control','Riesgos, cambios y observaciones','Conservar los riesgos históricos sin afirmar que han sido mitigados automáticamente por el prototipo actual.')+
 '<table class="data-table"><thead><tr><th>Riesgo / cambio</th><th>Estado del capítulo previo</th><th>Actualización de la redacción</th></tr></thead><tbody>'+rows([
 ["R2: distinguir polímeros","Vigente","El detector web no identifica polímeros: declarar brecha y cambio de alcance pendiente de aprobación."],
 ["R5: segmentación de partículas","Vigente","El modelo muestra cajas delimitadoras; no confundirlas con máscaras de segmentación."],
 ["R6: variabilidad LED","Vigente","El canal LED se registra, pero no acredita una normalización científica validada."],
 ["R11: límite de resolución óptica","Vigente","Se conserva como limitación científica."],
 ["RN1: indisponibilidad servidor","En mitigación","Seguimiento mediante verificaciones de conectividad y respuesta; sin SLA acreditado."],
 ["RN2: cola Redis","En mitigación","El flujo actual procesado por frontend no acredita Redis/Celery; revisar la formulación del riesgo."],
 ["Observación del asesor sobre P-09","Ajuste pendiente","Separar archivo .pt de dataset ZIP; nueva propuesta de navegación por validar."]
 ].map(r=>r.map(esc)))+'</tbody></table>'+
 '<p class="note">No se afirma presentación o nueva aprobación del asesor. Se conserva la observación descrita en el documento original y se deja su cierre sujeto a revisión humana.</p>'));
pages.push(chapterPage('',h1('3 · Reflexión','Respuestas de la práctica','Redacción ajustada a la realidad observada en el despliegue.')+
 '<h4>¿Qué principio fue más difícil?</h4><p>La prevención de errores en la carga de imágenes: se validan el formato, tamaño, duplicados y cantidad por lote, y se informa sin bloquear las imágenes aceptadas. En el registro de muestra, los campos vacíos y latitudes fuera de rango también requieren avisos claros.</p>'+
 '<h4>¿Hay pantallas no derivadas de un RF?</h4><p>La pantalla de progreso P-06 es apoyo transversal a la inferencia: ofrece estado por imagen y reintento. No debe confundirse con prueba de cola asíncrona persistente, ya que el frontend actual ejecuta los archivos de manera secuencial.</p>'+
 '<h4>¿El avance mejora o empeora?</h4><p>Según los tres puntos de control existentes, mejora: desviaciones −2, −1 y 0 puntos porcentuales en las semanas 10, 11 y 13. Esta conclusión se restringe al cronograma documentado.</p>'+
 '<div class="note">La Guía de Prácticas incluye el seguimiento y las preguntas de reflexión como parte del producto de la Práctica 7, además de los wireframes y su mapa.</div>'));
pages.push(chapterPage('',h1('4 · Verificación','Lista de cumplimiento de la guía y el libro','Lista comprobable basada en la Unidad 4 (Tabla 43) y en la rúbrica de la Práctica 7 (Tabla 14).')+
 '<table class="data-table"><thead><tr><th>Criterio</th><th>Estado</th><th>Evidencia</th></tr></thead><tbody>'+rows([
 ["Inventario ligado a casos de uso / RF","Documentado","Tabla P-01–P-12; distinción entre alcance y comprobación"],
 ["Wireframes de estructura previos al diseño final","Documentado / por validar con asesor","Esquema genérico y capturas usadas como referencia de fidelidad visual"],
 ["Elementos, tipos y validaciones","Documentado","Tablas de campos, reglas y acciones asociadas"],
 ["Mapa de navegación","Documentado","Flujo normal, errores y menú de administrador"],
 ["Consistencia y usabilidad","Revisado","Matriz de errores y correcciones"],
 ["Control acumulado de curva S","Documentado","PC1 semana 10, PC2 semana 11 y PC3 semana 13"],
 ["Cambios de alcance y riesgos","Documentado; aprobación pendiente","RF polímeros, segmentación, reentrenamiento y observación P-09"],
 ["Retroalimentación nueva del asesor","Pendiente","No se inventa fecha, firma ni conformidad"]
 ].map(r=>r.map(esc)))+'</tbody></table>'+
 '<h4>Fuentes</h4><p>Torres Gamarra, N. (2026). <em>Proyecto de fin de carrera</em>, cap. 2, Unidad 4 (pp. 69–71). Torres Gamarra, N. (2026). <em>Guía de prácticas</em>, Práctica 7 (pp. 23–24). Nielsen, J. (1994). <em>Usability engineering</em>. Morgan Kaufmann. Auditoría funcional propia del despliegue, 05/11/2026, capturas y CSV de evidencia.</p>'));

// Evidence annex uses every screenshot produced by the real E2E audit, including failed validation states.
pages.push(chapterPage('',h1('Anexo · Secuencia E2E','Ruta numerada y resultados alternativos','Los círculos numerados ya forman parte de las capturas originales; cada imagen tiene una explicación y se conserva a tamaño completo en el directorio fuente.')+
 '<p>La secuencia documenta 29 puntos. Se destacan de forma explícita errores controlados, estados de carga, pasos positivos y persistencia. Las referencias [1]–[29] son identificadores de la auditoría, no nuevos ensayos.</p>'+
 '<div class="note">Para ampliar cualquier pantalla puede abrirse este documento HTML en el navegador y hacer clic en la imagen, o consultar las 29 PNG originales del directorio hermano.</div>'));
for(let i=0;i<evidences.length;i+=4){
 const subset=evidences.slice(i,i+4);
 const groups=[];
 for(let j=0;j<subset.length;j+=2){
  const part=subset.slice(j,j+2);
  groups.push(chapterPage('',
   '<div class="figure-top"><span>ANEXO / EVIDENCIA E2E</span><span>PASOS '+part.map(x=>x.step).join('–')+'</span></div><h3>Secuencia '+part.map(x=>x.step).join(' y ')+'</h3>'+
   '<div class="contact">'+part.map(e=>'<div class="evidence '+(part.length===1?'solo':'')+'"><h4><span class="number">'+e.step+'</span>'+esc(e.caption)+'</h4><a href="'+captureSrc(e.file)+'" target="_blank"><img src="'+captureSrc(e.file)+'" alt="Paso '+e.step+'"></a><span class="state">'+statuses[e.file]+'</span><p>'+esc(stepText[e.step]||e.caption)+'</p></div>').join('')+'</div>'
  ));
 }
 pages.push(...groups);
}

const html = '<!doctype html><html lang="es"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Capítulo VII · Interfaces del sistema</title><style>'+css+'</style></head><body>'+pages.join("")+'</body></html>';
const index=path.join(OUTPUT,"Capitulo_VII_Actualizado.html");
fs.writeFileSync(index,html,"utf8");
const manifest= {
 fecha:"2026-11-05",
 screenshotSource:path.relative(OUTPUT,SOURCE),
 mainScreens:mainFrames.length,
 screenshots:evidences.length,
 rowsCSV:observations.length,
 note:"PDF autónomo con figuras incrustadas; HTML editable utiliza rutas relativas al directorio de evidencias E2E."
};
fs.writeFileSync(path.join(OUTPUT,"MANIFIESTO.json"),JSON.stringify(manifest,null,2),"utf8");

(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
  await page.goto(pathToFileURL(index).href,{waitUntil:"load"});
  await page.waitForFunction(()=>Array.from(document.images).every(im=>im.complete && im.naturalWidth>0),null,{timeout:30000});
  const count=await page.locator(".paper").count();
  await page.emulateMedia({media:"print"});
  const overflow=await page.locator(".paper").evaluateAll(nodes=>nodes.flatMap((node,i)=>node.scrollHeight>node.clientHeight+4 ? [{page:i+1, extra:node.scrollHeight-node.clientHeight,title:node.querySelector('h2,h3')?.textContent,children:[...node.children].map(el=>({tag:el.tagName,h:Math.round(el.getBoundingClientRect().height)}))}]:[]));
  const images=await page.locator("img").count();
  const pdf=path.join(OUTPUT,"Capitulo_VII_Actualizado.pdf");
  await page.pdf({path:pdf,format:"A4",landscape:true,printBackground:true,preferCSSPageSize:true});
  console.log(JSON.stringify({pdf,html:index,pagesHTML:count,images,overflow,evidences:evidences.length,charts:3,observations:observations.length},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
