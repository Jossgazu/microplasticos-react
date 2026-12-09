# Microplásticos Lab — Frontend

Aplicación React + TypeScript + Vite conectada al backend Django del proyecto. Conserva el diseño editorial original y utiliza datos reales para autenticación, muestras, análisis YOLO, historial, reportes, CSV y administración.

## Configuración

```bash
cp .env.example .env
npm ci
npm run dev
```

En desarrollo `VITE_API_URL` puede apuntar a `http://localhost:8000/api/v1` o al proxy local `/api/v1`. En producción, la autenticación (incluyendo CSRF y refresh HttpOnly), administración y medios privados utilizan `/api/v1` del mismo origen a través del proxy de Netlify; no retirar ese proxy sin migrar también las cookies de autenticación.

**Subida y seguimiento de análisis:** `POST /analisis/` y `GET /analisis/{id}/` se envían directamente al backend de producción definido en `src/lib/apiUrl.ts`, con el JWT en memoria por `Authorization` y `credentials: omit`. El destino está fijado explícitamente en el código (no procede de enlaces devueltos por el servidor), para evitar el límite de 26 segundos de los proxies de Netlify al subir imágenes de 6 MB. Django debe mantener el dominio público del frontend en CORS y responder al preflight `OPTIONS` con `authorization` permitido. La CSP `connect-src` del sitio debe permitir el backend. En desarrollo se conserva la URL local.

El frontend envía una imagen por vez. Si una subida obtiene 502/504, no la vuelve a enviar automáticamente: puede haberse registrado en Django y debe verificarse primero en Historial para evitar duplicados. Los fallos transitorios de consulta de estado se reintentan mediante GET, sin crear nuevos análisis.

## Flujo disponible

- Registro e inicio de sesión con JWT, renovación automática y cierre de sesión con blacklist.
- Registro persistente de muestras y carga de hasta 100 imágenes JPEG, PNG o WebP por lote.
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

## Integración y entrega continuas

GitHub Actions ejecuta ESLint, Vitest, la compilación TypeScript/Vite y las pruebas de navegador con Chrome en cada push y en los pull requests hacia `main`. Las dos pruebas de integración que requieren Django y YOLO se activan por separado con el entorno local descrito en `e2e/integration.spec.ts`.

Tras un push verificado a `main`, la ejecución publica el contenido de `dist/` como artefacto descargable `microplasticos-react-<SHA>`. Usa el proxy `/api/v1`. Las variables de repositorio opcionales `VITE_GOOGLE_MAPS_API_KEY` y `VITE_GOOGLE_MAPS_MAP_ID` configuran el mapa para ese build.
