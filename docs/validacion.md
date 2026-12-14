# Informe de revisión local · 12/12/2026

Nexus está operativo para revisión local. El login, el editor, la ejecución mediante un worker independiente y la sincronización principal han funcionado realmente. Este informe no declara completa la preparación para producción ni todas las integraciones propuestas.

## Arquitectura ejecutada

Monorepositorio con React 19/TypeScript/Vite, React Router, React Flow y TanStack Query; NestJS 11; Prisma 7 con adaptador pg; PostgreSQL 17 y Redis 7/BullMQ; worker independiente con concurrencia 1. Los cinco servicios se han arrancado con Docker Compose, proyecto `nexus`, con healthchecks saludables. También se ha comprobado el modo de procesos Node locales con base y cola en Compose.

Se utilizan sesiones en PostgreSQL, cookies HttpOnly/SameSite, Argon2id, comprobación de origen y CSRF, cuatro roles, aislamiento de espacios y configuraciones de adaptadores cifradas con AES-GCM. No se han publicado servicios en interfaces de red públicas.

## Funciones operativas

- Catálogo y editor con creación mediante arrastre o pulsación, conexión de pasos, selección, configuración, eliminación, duplicación, zoom, desplazamiento, vista estructurada, deshacer/rehacer y posiciones persistentes.
- Guardado de borradores con comprobación de edición concurrente; publicación inmutable; consulta y restauración de versiones.
- Lectura real de XLSX/CSV importados; validación y normalización; condiciones, filtros, ramas y unión; inserción, actualización y upsert por lotes; exportación y avisos internos.
- Historial persistente, diagnóstico por nodo, incidencias por fila, reintentos, cancelación cooperativa y recuperación por puntos de control.
- Programación por intervalo, diaria y semanal; alta, pausa y reactivación comprobadas, sin duplicar el scheduler.
- Explorador de datos, mapeo validado contra el origen, perfiles, contraseña, roles, creación de espacios independientes, auditoría y preferencias.

## Evidencia de la demostración

La ejecución `d46241eb-5305-419b-a465-b3e45d10a1d2` utiliza el Excel sintético del flujo principal, una versión publicada y el worker de Compose. Su resultado persistido es:

| Resultado | Cantidad |
|---|---:|
| Filas de entrada | 26 |
| Clientes insertados | 19 |
| Clientes actualizados | 5 |
| Filas rechazadas | 2 |
| Clientes finales en destino | 24 |
| Pasos registrados | 8 |

Los rechazos corresponden a un duplicado y un registro inválido preparados intencionadamente. La ejecución figura como **Con incidencias**, no como éxito sin errores. Se generaron notificaciones dentro de Nexus, sin envío a Teams u otro servicio externo.

Los ficheros `examples/resumen-ejecucion.json` y `examples/informe-sincronizacion.csv` se exportaron de esta ejecución. La prueba E2E comprobó de forma independiente el mismo resultado sobre una base temporal.

## Verificaciones ejecutadas

| Verificación | Resultado observado |
|---|---|
| `npm ci` | Correcto, instalación reproducible con lockfile |
| `npm run build` | Correcto: Prisma, servidor y frontend de producción |
| `npm run typecheck` | Correcto en servidor e interfaz, modo estricto |
| `npm run lint` | Correcto, sin errores ni avisos |
| `npm run format:check` | Correcto |
| Vitest aislado con PostgreSQL | **19 pruebas aprobadas**, 2 archivos |
| Playwright con API y worker separados | **7 escenarios aprobados**, un worker de pruebas |
| `npm audit` | **0 vulnerabilidades** de cualquier severidad en el lockfile instalado |
| Compose completo | API, frontend, worker, PostgreSQL y Redis saludables |
| Limpieza de pruebas | No quedan esquemas `nexus_test_*` al finalizar |
| Acceso privado | `.local` 0700; acceso, clave y `.env` 0600 |

Las pruebas cubren orden, ciclos, configuración incompleta, límites declarativos, transformaciones, protección de CSV, archivos y destinos HTTP no autorizados; inserción/actualización, duplicados, rollback, reintentos, cancelación, incremental, cursor, ramas y recuperación de puntos de control. En navegador se comprueban autenticación, permisos, CSRF, origen, aislamiento real de espacios y sus contadores de cola, mapeo, importación de Excel, datos resultantes, creación/conexión/ejecución de un flujo, publicación, temas, rutas y responsive.

La auditoría inicial detectó dependencias vulnerables. Se sustituyó ExcelJS, se actualizó Prisma y se conservó una corrección compatible de Effect dentro de su versión mayor. No se utilizó `npm audit fix --force` ni un override incompatible para ocultar el informe.

## Revisión visual y accesibilidad

Se generaron **56 capturas reales** en `docs/captures/`: login, inicio, catálogo, editor, configuración de nodo, mapeo, conexiones, sincronización, datos, historial, detalle de ejecución, versiones, configuración y perfil; en claro/oscuro y en escritorio 1920 × 1200/móvil 390 × 844. Son capturas de viewport, no de página completa.

El navegador comprobó también el editor en 1440 × 900, 1280 × 800, 1024 px y 768 px. No se detectaron desbordamientos generales en las comprobaciones realizadas. La revisión final de capturas no registró errores de JavaScript, desbordamientos generales ni infracciones detectadas por axe-core. Se analizaron el login y las once pantallas principales, en ambas resoluciones y temas (48 análisis). El registro está en `.local/visual-validation.json`. Se corrigió el acceso por teclado a las tablas desplazables y el ancho del login móvil.

Se conserva la navegación superior y la composición biblioteca/lienzo/inspector/resumen; se reconstruyó el pez como SVG transparente; se centralizaron colores y temas y se utilizaron sombras moderadas. Se revisaron las capturas del editor en escritorio y móvil y las variantes de tema.

Quedan pendientes la revisión experta con lector de pantalla, reflow manual exhaustivo a 200/400 % y una auditoría completa de todas las interacciones por teclado. **No se declara conformidad completa WCAG 2.2 AA** a partir de axe-core.

## Diferencias respecto a la referencia

1. Las marcas de Outlook, Jira y Teams se sustituyen en la biblioteca por los pasos locales realmente disponibles; esas integraciones externas se presentan como opcionales, sin controles que aparenten funcionar.
2. La notificación de cada rama es interna y persistente, con su icono propio. No se afirma un envío a Microsoft Teams.
3. La normalización se integra en el nodo de validación del caso principal para conservar las tres tarjetas superiores del diseño. El paso independiente de transformación sigue disponible.
4. Los adaptadores usan iconos de Lucide con colores semánticos; no se reutilizan iconos rasterizados de la captura.
5. Se añade una barra compacta de herramientas para deshacer, vista estructurada y contracción de paneles.
6. El resumen inferior muestra 26/5/19/2 y «Con incidencias», porque son los resultados reales de la demostración.
7. Los paneles se convierten en vistas superpuestas en móvil, con un lienzo interno ampliable; no se comprimen tres columnas de escritorio.

## Servicios, acceso y rutas

Interfaz: `http://127.0.0.1:5195`. API: `http://127.0.0.1:8095/api`. PostgreSQL: `127.0.0.1:5465`. Redis: `127.0.0.1:6395`. La API y la web temporales de pruebas utilizan 8096/5196. Los puertos de los otros proyectos no se han modificado.

Cuenta inicial `admin@nexus.local`; contraseña sólo en `.local/access.json`. Arranque inicial: `npm ci` y `npm run setup`. Perfil Docker completo: `npm run docker`. Detención conservando datos: `npm run stop`. Restablecimiento controlado: `npm run access -- --reset`.

Rutas de interfaz: `/login`, `/`, `/automatizaciones`, `/automatizaciones/nueva`, `/automatizaciones/:id`, `/automatizaciones/:id/editor`, `/automatizaciones/:id/versiones`, `/conexiones`, `/sincronizacion`, `/sincronizacion/:id`, `/datos`, `/historial`, `/historial/:id`, `/configuracion`, `/perfil`. La API documenta sus rutas en `/api/openapi.json`, disponible con sesión iniciada, y en `docs/openapi.json`.

## Limitaciones y pendiente

- Adaptadores externos, webhook y vigilancia automática de archivos no implementados. Hay alternativas locales: importación manual, programación y notificaciones internas.
- Dos tablas lógicas autorizadas sobre registros JSONB; sin SQL libre ni administración de esquemas PostgreSQL arbitrarios.
- Las ramas se ejecutan secuencialmente con límite de concurrencia 1. No hay promesa de exactamente una vez o rollback global; se documentan límites de recuperación y de cancelación.
- El incremental requiere una referencia textual de orden compatible. No se implementa CDC ni eliminación automática del destino.
- La zona horaria soportada por la interfaz es Europe/Madrid. Revisar requisitos específicos de cambios horarios para producción.
- Las actualizaciones de historial usan sondeo, sin SSE. Listados de hasta 500 ejecuciones y exportación de hasta 5000 registros.
- Los espacios son independientes y se accede con otra cuenta; no hay membresías de varios espacios ni selector de espacio para una misma cuenta.
- No se han hecho benchmarks de rendimiento, auditoría externa de seguridad ni certificación de accesibilidad.
- GitHub Actions está preparado, pero no se ha ejecutado remotamente. No se han creado commits, repositorios remotos, pushes ni despliegues externos.
