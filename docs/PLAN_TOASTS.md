# Plan de implementación: notificaciones de MicroplastScan

Estado: propuesta pendiente de implementación. No modifica el flujo actual.

## Diseño

- Reutilizar `sonner` (ya instalada) y `src/components/ui/sonner.tsx`. Un solo Toaster global en `src/main.tsx`, fuera de las vistas lazy para que sobreviva a la navegación.
- Adaptar el componente a la identidad existente: fondo `--paper`, texto `--ink`, borde `--line-strong`, iconos de Lucide, verde `--petrol` para éxito, coral para error, ocre para advertencias y tipografía del sistema. Contraste y reducción de movimiento. Evitar depender de color solamente.
- Posición inferior derecha en escritorio, ancho adaptable y márgenes seguros en móvil. Cerrar manualmente, limitar notificaciones visibles y agrupar mensajes repetidos. Éxito ~4 s, advertencia/error ~7 s o persistente si requiere una acción; respetar accesibilidad.

## Integración

1. Crear adaptador de notificaciones tipado (éxito, error, advertencia, información, pendiente) en `src/lib/notifications.ts`. Traducir errores conocidos de API sin mostrar trazas, tokens ni detalles internos. Identificadores estables para operaciones asíncronas (loading → success/error, no duplicados).
2. LoginPage: éxito solo tras confirmación de autenticación/registro; errores de credenciales, red y validación con mensajes seguros. No enumerar cuentas. Mantener el error inline.
3. NuevaMuestraPage: éxito tras POST/PATCH confirmado; error de validación o servidor, conservar borrador, resaltar campos y mantener el detalle inline. No mostrar éxito en clic o navegación.
4. CargarImagenesPage: resumen de archivos añadidos/rechazados por acción; extensiones, tamaño, duplicados y límite 100. No emitir un toast por imagen.
5. ProgresoPage: un aviso por lote finalizado (completo, parcial o fallido); diferenciar subida aceptada de inferencia terminada. No emitir por polling, ni tras cada imagen, ni repetir al recargar.
6. ReportePage/HistorialPage: éxito solo después de recibir y disparar descarga; distinguir exportación CSV/PDF y errores de red/autorización.
7. Administración: alta, actualización, eliminación y activación de modelos, solo con respuesta confirmada. Mantener confirmaciones destructivas y estados de bloqueo.

## Criterios de aceptación

- Un Toaster, sin dependencias nuevas, sin alterar contratos ni rutas.
- Error inline visible y asociado al campo; toast no reemplaza el detalle ni interrumpe el foco. Mensajes accesibles para lectores de pantalla.
- Pruebas Vitest con respuesta exitosa/fallida, validación local, doble clic, respuestas tardías, navegación, 100 imágenes y polling; comprobar que no hay éxito prematuro ni duplicados.
- Playwright con API simulada: éxito/error y persistencia en navegación, registro manual, exportación, tamaños móvil y escritorio, reduced motion.
- Lint, TypeScript, suite completa y build; preview de rama antes de producción. Sin modificar backend.
