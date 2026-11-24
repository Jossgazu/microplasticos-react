# Plan de validación metrológica contra mediciones del instituto

Estado: diagnóstico preliminar y plan de comparación. No altera mediciones ni inferencia en producción.

## Referencia y hallazgos preliminares

Tabla de laboratorio adjunta por el investigador: 180 registros (163 fibras y 17 fragmentos). Los campos altura y diámetro en micrómetros, sus equivalentes en milímetros y el volumen registrado se conservan como referencia, sin sobrescribir el original.

- Las 180 filas cumplen altura_mm = altura_um / 1000 y diametro_mm = diametro_um / 1000, a la precisión de la tabla.
- Los valores de la columna rotulada Volumen cm3 se reproducen, salvo redondeo, con 3.1415 * (D_um / 2)^2 * H_um * 10^-4, para ambas morfologías. Error absoluto máximo de reconstrucción < 0.000001 en las unidades registradas. Esto indica una fórmula compatible con un cilindro y un factor de escala; no demuestra el protocolo real ni que la unidad sea cm³.
- Para un cilindro con dimensiones en µm, convertir µm³ a cm³ exige 10^-12. Ejemplo LB/C6: H=475.825, D=15.625, volumen registrado 9.12356102; estimación cilíndrica con pi y conversión SI = 9.1238301e-8 cm³. La unidad/escala debe confirmarse con el instituto antes de interpretar la diferencia. No corregir ni sustituir los valores originales.
- CSV y PDF actuales: H y D son respectivamente lado mayor y menor de bbox calibrado, no longitud de eje curvo ni diámetro transversal real; conversión a mm por /1000. Volumen vacío por falta de medición 3D validada. El helper backend estimar_volumen_particula permite hipótesis explícitas (cilindro en fibra, esfera en fragmento redondeado) bajo requisitos de máscara, calibración y verificación morfológica. La tabla manual parece usar otra hipótesis para fragmentos: requiere confirmación.
- Encontradas imágenes de ejemplo locales micrografia-lb-c6.webp, micrografia-lc-c4.webp, micrografia-le-c4.webp y un original QA LD C12--01.png. Son candidatos de identificación, no parejas comprobadas (nombre o posición no garantiza misma muestra ni misma partícula). Pruebas backend usan 475.825/15.625 como fixture sintético de conversión, no prueba de exactitud de inferencia.

## Fase 1: identificar registros existentes

1. Solicitar o recuperar la planilla original con identificador de muestra, fecha/punto de colecta, lote, nombres originales de micrografías, imágenes originales sin pérdidas, escala por imagen (µm/píxel, objetivo/calibración) y protocolo de medición del laboratorio (altura, diámetro, geometría, unidad y factor del volumen). Documentar si el diámetro es transversal, Feret mínimo, equivalente, etc. Conservar copia inmutable y hash de archivos.
2. Consultar por usuario administrador autorizado la base de datos/API en modo lectura, preferentemente réplica o restauración aislada: MUESTRA → DATASETM → ANALISIS → MEDIA ORIGINAL → PARTICULA; identificar por nombre original verificado, hash y muestra/lote, no por UUID ni solo por LB/C6. Extraer clase, color, bbox, máscara, área, escala, modelo, versión e ID de partícula. No exponer imágenes privadas ni credenciales, no reanalizar producción.
3. Cruce uno a uno manual con visor y anotaciones del instituto: línea, cuadrado y clase son filtros, no claves únicas (hay varias partículas en una misma celda, incluso 12 en LN/C5). Registrar ID de referencia y de detección, imagen, trazabilidad, coordenadas/contornos de ambas, decisión de analista. Detecciones faltantes/sobrantes y parejas ambiguas deben quedar explícitas, no emparejar por cercanía de medición, fila u orden. Separar conteo bruto de detecciones y criterio ≥50 % en casillas.

## Fase 2: validar magnitudes y cálculo

- Altura: comprobar definición de referencia. Comparar bbox actual con longitud de eje/skeleton en fibras curvas y Feret máximo en fragmentos solo si el protocolo los define. Evitar mezclar distintas métricas.
- Diámetro: contrastar lado menor bbox con diámetro transversal de fibra obtenido de anchuras perpendiculares a su eje, o Feret mínimo/diámetro equivalente de máscara en fragmentos según protocolo. No intercambiar estas magnitudes.
- mm: verificar cada pareja contra micrómetros /1000; precisión de presentación 3 decimales en µm y 6 en mm, sin redondeos intermedios.
- Volumen: validar unidades y supuestos con instituto. Si es estimado geométrico, documentar fórmula, unidades, verificación y distinguirlo de volumen 3D medido. Si el instituto confirma otra escala, conservar campo de referencia original y normalización derivada explícita. No calcular volumen 3D a partir de bbox sin evidencia.
- Para pares válidos, calcular error firmado, absoluto, relativo, MAE, RMSE y sesgo por magnitud y morfología; informar mediana, percentiles, intervalos de acuerdo (Bland–Altman cuando corresponda) y tamaño de muestra. Para detección, precisión/recall y tasa de medidas disponibles, sin sustituir faltantes por cero. Correlación no basta para afirmar concordancia. Umbrales y tolerancias deben acordarse con el laboratorio antes de evaluar, no ajustarse retrospectivamente.

## Fase 3: evaluación reproducible y mejoras

1. Congelar dataset y checkpoint; separar validación independiente de imágenes de entrenamiento y registrar escala por imagen. Reanalizar solamente en entorno aislado si faltan registros existentes, con los mismos originales y calibración.
2. Entregar tabla por partícula: referencia, predicción, unidad, error, método, estado de concordancia, ID y motivo de no evaluabilidad; resumen global y por fibra/fragmento, gráficas de paridad y Bland–Altman. Guardar hashes, parámetros, versión y evidencias.
3. Si se confirma una discrepancia metodológica, proponer cambios backend separados (mediciones sobre máscaras, trazabilidad de método/escala, volumen estimado explícito), pruebas con formas conocidas y partículas de referencia; usar criterio científico acordado.
4. Verificar coherencia exacta entre datos API, visor, CSV GET completo, CSV POST selección y PDF completo/parcial, conservando diez columnas de laboratorio. Comparar el mismo subconjunto de IDs y la misma magnitud. Celdas no determinadas deben permanecer vacías/—.
5. Validar con el instituto y autorizar despliegue solo tras resultados reproducibles; no modificar los registros históricos ni la tabla original.

## Condiciones de cierre

- 180 filas trazadas como pareja verificada, no encontrada o ambigua (sin inventar correspondencias).
- Conversiones aritméticas correctas y unidades del volumen aclaradas por el instituto.
- Métricas de exactitud con denominadores y tolerancias acordadas; no afirmar exactitud solo por coincidencia de formato de exportación.
- La validación de registros de producción queda pendiente de acceso autorizado y de identificación de la muestra/lote y originales.
