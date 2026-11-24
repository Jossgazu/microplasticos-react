# Plan de revisión rápida de lotes de hasta 100 imágenes

Estado: propuesta técnica, no implementada. La selección inicial completa es un cambio independiente.

## Diagnóstico

- El reporte solicita los detalles de cada análisis completado mediante Promise.all; hasta 100 solicitudes de detalle además de la consulta del lote.
- La caché privada volátil mantiene hasta 64 MiB y 24 blobs. Precarga las dos imágenes vecinas, pero elige la anotada si hay detecciones, incluso cuando el visor abrirá la original. Navegar rápidamente puede acumular descargas pendientes.
- Los archivos de resolución completa requieren descarga autenticada, creación de una URL temporal y decodificación. Una decisión de exportación no debe depender de que termine esa descarga.

## Propuesta recomendada

1. Reutilizar una sola función para elegir variante original/anotada en el visor y la precarga. Priorizar la imagen visible, precargar las próximas 3–5 según dirección, limitar a 2–3 descargas especulativas y cancelar las que dejan de ser relevantes. Conservar límites por bytes y entradas, y vaciar caché al cambiar lote o cerrar sesión.
2. Generar miniaturas de 320–480 px y vistas previas de 1200–1600 px (valores iniciales para evaluar) sin modificar originales ni checkpoints. Usar WebP de calidad ajustada a las micrografías y fallback cuando corresponda. Generar derivados fuera de la petición interactiva y recuperar los históricos bajo demanda con límites, sin reanalizarlos. Mantener relación de aspecto, orientación y dimensiones originales para proyectar cajas y máscaras correctamente.
3. Ofrecer galería paginada o virtualizada de 12–20 imágenes, con nombre original, conteo de partículas, estado de revisión y control de inclusión total/parcial. Marcar o excluir todas las detecciones de una imagen sin abrir el visor. Una imagen sin detecciones no agrega IDs al contrato actual de exportación. La galería y la tabla usan el mismo estado de selección. La vista de mayor resolución queda reservada para inspección y zoom; la miniatura no sustituye una medición científica.
4. Exponer un manifiesto autenticado por lote con IDs, nombres, estado, conteos, dimensiones y URLs privadas de vistas previas. Cargar geometrías detalladas de forma progresiva, o usar un endpoint agrupado cuando se necesiten todos los datos para estadísticas. No presentar conteos parciales como definitivos ni permitir una exportación de selección incompleta. Mantener la regla del 50 %, los permisos y el esquema CSV/PDF.

## Privacidad y costes

Los derivados se guardarán en media privada y requerirán autorización por análisis. No usar CDN público, localStorage, IndexedDB ni caché compartida para micrografías privadas. El proceso de generación debe ser idempotente, acotado y contemplar limpieza al eliminar análisis o lote. No guardar una segunda copia del original por cada visita.

Ejemplo hipotético: 100 originales de 6 MB equivalen a 600 MB, frente a 10 MB para 100 miniaturas de 100 KB. Es una reducción teórica del tráfico, no una medición real de producción.

## Validación propuesta

- Lotes de 1, 20 y 100 imágenes; red rápida, red limitada y caché fría/caliente.
- Medir p50/p95 de tiempo a primera vista, cambio de imagen, bytes transferidos, descargas pendientes, memoria y latencia del VPS. Objetivo provisional: respuesta visual de controles inferior a 100 ms y cambio a una vista ya precargada inferior a 300 ms (validar con medición real).
- Navegación secuencial, saltos aleatorios, cambios de original/anotada, reintentos y cierre de reporte. No mostrar una imagen o detección correspondiente a otro análisis.
- Selección inicial completa, selección parcial de imagen, inclusión/exclusión masiva, filtros, cambio de lote, imágenes con cero detecciones; verificar IDs exportados y coherencia CSV/PDF.
- Pruebas de acceso ajeno, liberación de blobs, errores de precarga, y comparación visual de contornos y cajas a distintas resoluciones.

Implementar por etapas en ramas de desarrollo. No desplegar ni alterar YOLO o los originales sin autorización.
