# Microplásticos Lab — Frontend

Aplicación React + TypeScript + Vite conectada al backend Django del proyecto. Conserva el diseño editorial original y utiliza datos reales para autenticación, muestras, análisis YOLO, historial, reportes, CSV y administración.

## Configuración

```bash
cp .env.example .env
npm ci
npm run dev
```

En desarrollo `VITE_API_URL` puede apuntar a `http://localhost:8000/api/v1` o al proxy local `/api/v1`. En producción Netlify usa siempre `/api/v1` del mismo origen mediante `netlify.toml` (sin cookies de terceros), incluso si el panel de Netlify conserva un valor antiguo de `VITE_API_URL`. No retirar el proxy de `/api/*` sin migrar también las cookies de autenticación. El backend debe estar activo y permitir los orígenes configurados mediante CSRF/CORS.

## Flujo disponible

- Registro e inicio de sesión con JWT, renovación automática y cierre de sesión con blacklist.
- Registro persistente de muestras y carga de hasta 20 imágenes JPEG, PNG o WebP.
- Inferencia real secuencial, estados por archivo, reintento de errores y reporte consolidado del lote.
- Historial con filtros, detalle por partícula, imágenes anotadas, impresión/PDF y exportación CSV autenticada.
- Administración de cuentas, datasets ZIP YOLO y trabajos de reentrenamiento para usuarios con rol `ADMINISTRADOR`.

El modelo actual es de **detección**, no de segmentación. N2 (tipo de polímero) se muestra como no disponible; el color y las medidas morfológicas son estimaciones y dependen de la calibración del backend.

## Verificación

```bash
npm run test
npm run lint
npm run build
```
