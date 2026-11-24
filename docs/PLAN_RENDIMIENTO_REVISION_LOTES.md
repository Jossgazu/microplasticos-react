# Plan de revisión rápida de lotes de hasta 100 imágenes

Estado: implementado en ramas de desarrollo (frontend feat/mejoras-ux-reportes y backend feat/mediciones-colores-exportacion). Sin despliegue en producción.

## Diagnóstico previo

- El reporte solicita los detalles de cada análisis completado mediante Promise.all; hasta 100 solicitudes de detalle además de la consulta del lote.
- La caché privada volátil mantiene hasta 64 MiB y 24 blobs. Precarga las dos imágenes vecinas, pero elige la anotada si hay detecciones, incluso cuando el visor abrirá la original. Navegar rápidamente puede acumular descargas pendientes.
- Los archivos de resolución completa requieren descarga autenticada, creación de una URL temporal y decodificación. Una decisión de exportación no debe depender de que termine esa descarga.

## Implementación

1. Reutilizar una sola función para elegir variante original/anotada en el visor y la precarga. Priorizar la imagen visible, precargar las próximas 3–5 según dirección, limitar a 2–3 descargas especulativas y cancelar las que dejan de ser relevantes. Conservar límites por bytes y entradas, y vaciar caché al cambiar lote o cerrar sesión.
2. Generar miniaturas de 320–480 px y vistas previas de 1200–1600 px (valores iniciales para evaluar) sin modificar originales ni checkpoints. Usar WebP de calidad ajustada a las micrografías y fallback cuando corresponda. Generar derivados fuera de la petición interactiva y recuperar los históricos bajo demanda con límites, sin reanalizarlos. Mantener relación de aspecto, orientación y dimensiones originales para proyectar cajas y máscaras correctamente.
3. Ofrecer galería paginada o virtualizada de 12–20 imágenes, con nombre original, conteo de partículas, estado de revisión y control de inclusión total/parcial. Marcar o excluir todas las detecciones de una imagen sin abrir el visor. Una imagen sin detecciones no agrega IDs al contrato actual de exportación. La galería y la tabla usan el mismo estado de selección. La vista de mayor resolución queda reservada para inspección y zoom; la miniatura no sustituye una medición científica.
4. Exponer un manifiesto autenticado por lote con IDs, nombres, estado, conteos, dimensiones y URLs privadas de vistas previas. Cargar geometrías detalladas de forma progresiva, o usar un endpoint agrupado cuando se necesiten todos los datos para estadísticas. No presentar conteos parciales como definitivos ni permitir una exportación de selección incompleta. Mantener la regla del 50 %, los permisos y el esquema CSV/PDF.

Concretamente se implementó el GET agrupado `/api/v1/datasets-analisis/<id>/reporte/` y su equivalente admin (envelope results.dataset y results.details), con los detalles completos para estadísticas. El navegador conserva compatibilidad 404/405 con backend previo. Derivados `/api/v1/private-media/analisis/<id>/<original|anotada>/<thumb|preview>/`; 202 mientras se generan, 200 WebP con X-Image-Width/Height del raster fuente. Galería de 12 tarjetas, selección total/parcial, revisión explícita, paginación, y visor de preview con fallback al archivo completo. La ampliación solicita el archivo de resolución completa. Caché de 64 MiB/48 entradas, hasta cuatro descargas simultáneas, dos especulativas y un cupo reservado para visor; cancela precargas obsoletas y consumidores desmontados.

## Preparación de históricos

Antes de activar el frontend nuevo, el backend/worker deben estar actualizados. Los nuevos análisis generan derivados automáticamente. Los históricos se preparan bajo demanda (202 con reintento acotado); también existe el comando acotado e idempotente `python manage.py preparar_media_derivada --dataset-id ID --dry-run` y luego sin dry-run para generar las variantes de un lote antes de abrirlo. Máximo 100 análisis por ejecución, opción --after-id. No ejecutado en producción.

## Benchmark sintético local

Backend: `python scripts/benchmark_media_derivada.py --count 20`. 20 análisis sintéticos de 2400×1600, 40 fuentes (PNG + JPEG anotado), 80 WebP. Total de fuentes 106 434 145 B; miniaturas 136 280 B y previews 14 567 362 B, 14 703 642 B adicionales en almacenamiento. Generación fría 51.037 s para las 40 fuentes; lectura caliente de los 80 derivados 3.316 s con lookup. Para 100 análisis, extrapolación lineal (no medición real): 532.2 MB fuentes, 73.5 MB derivados y 255.2 s de preparación. El ahorro y tiempo varían según ruido, dimensiones, compresión, CPU y red. No equivale a latencia de producción.

## Privacidad y costes

Los derivados se guardarán en media privada y requerirán autorización por análisis. No usar CDN público, localStorage, IndexedDB ni caché compartida para micrografías privadas. El proceso de generación debe ser idempotente, acotado y contemplar limpieza al eliminar análisis o lote. No guardar una segunda copia del original por cada visita.

Ejemplo hipotético: 100 originales de 6 MB equivalen a 600 MB, frente a 10 MB para 100 miniaturas de 100 KB. Es una reducción teórica del tráfico, no una medición real de producción.

## Validación propuesta

Chrome local, API simulada con respuestas de media bloqueadas hasta exportar: pruebas E2E de 1/20/100 imágenes y acceso administrativo 4/4 aprobadas. Cada lote realizó 1 GET agrupado, 0 GET individuales y 1 archivo de resolución completa únicamente tras ampliar. En lote de 100, selección inicial de 200 partículas, exclusión de dos imágenes y CSV de 196 IDs exactos antes de completar cualquier descarga de media. Mediciones locales 100 imágenes: selección inicial 3128 ms (arranque SPA + API simulada), secuencia de 2 exclusiones y paginación 1318 ms (Playwright), preview 1014 ms tras liberar red artificial, zoom 1118 ms. No se interpretan como p50/p95 ni latencias de producción.

- Lotes de 1, 20 y 100 imágenes; red rápida, red limitada y caché fría/caliente.
- Medir p50/p95 de tiempo a primera vista, cambio de imagen, bytes transferidos, descargas pendientes, memoria y latencia del VPS. Objetivo provisional: respuesta visual de controles inferior a 100 ms y cambio a una vista ya precargada inferior a 300 ms (validar con medición real).
- Navegación secuencial, saltos aleatorios, cambios de original/anotada, reintentos y cierre de reporte. No mostrar una imagen o detección correspondiente a otro análisis.
- Selección inicial completa, selección parcial de imagen, inclusión/exclusión masiva, filtros, cambio de lote, imágenes con cero detecciones; verificar IDs exportados y coherencia CSV/PDF.
- Pruebas de acceso ajeno, liberación de blobs, errores de precarga, y comparación visual de contornos y cajas a distintas resoluciones.

Validar integración PostgreSQL/Redis/Nginx y p50/p95 con lotes reales en un entorno autorizado antes de declarar objetivos alcanzados. No desplegar ni alterar YOLO o los originales sin autorización.
