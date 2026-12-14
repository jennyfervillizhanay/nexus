# Revisión de Nexus — 14/12/2026

Revisión local del producto existente. No constituye una publicación ni una certificación de seguridad. Las referencias aportadas de interfaz y pez abstracto se han utilizado como criterio visual. Se conserva el dashboard operativo y la ilustración transparente de base de datos aprobada.

## Correcciones implementadas

- Identidad: pez reconstruido con trazados SVG, sin imágenes embebidas, base64 ni fondo propio. Variantes claras, oscuras, monocroma, isotipo, favicon y app icon generadas desde `scripts/brand.mjs`. Cabecera y login usan el mismo componente Brand. Eliminada únicamente la etiqueta decorativa «Nexus 1.0»; se mantiene la versión técnica del paquete.
- Editor: nodos de 400 px y altura mínima de 96 px; títulos de 20 px, descripciones de 15 px. Encuadre inicial legible que mantiene el disparador visible; «Ajustar contenido» permite ver el grafo completo. En grafos grandes el foco inicial excluye nodos desconectados. No se recolocan posiciones guardadas al abrir.
- «Organizar verticalmente» calcula niveles a partir de dependencias, separa las ramas y conserva configuraciones y aristas. La agrupación de escritura y notificación se ajusta a sus posiciones reales. Eliminado el reenfoque diferido al añadir pasos que competía con el ajuste manual del lienzo. Los nuevos pasos abren su pestaña de configuración correspondiente.
- Se mantiene la tarjeta contextual y el SVG plateado con franjas verdes y sincronización integrada. Ajustado su margen en escritorio intermedio para evitar el contacto con el nodo inicial. No se añade fondo propio al icono, ondas ni ilustraciones decorativas.
- PostgreSQL utiliza el SVG original de tres colores. Excel se identifica de forma nominativa con un pictograma propio XLSX: el logotipo oficial queda pendiente de acreditar autorización. Véase `recursos-terceros.md`.
- Notificaciones identificadas como internas de Nexus; no se afirman envíos a Teams. Los adaptadores externos no implementados siguen indicados como opcionales.
- Comparación CSRF por longitud de bytes: evita excepciones al recibir cadenas Unicode malformadas.
- Validación numérica coherente entre previsualización y motor: no convierte espacios, booleanos ni valores nulos en cero. Fechas ISO comprobadas contra el calendario real. Mapeos con columnas de destino repetidas rechazados antes de ejecutar.
- Los grafos inválidos quedan como fallidos con causa registrada, en lugar de permanecer pendientes. Si un lote posterior falla o se cancela, los contadores recuperan las escrituras de lotes previamente confirmados mediante recibos persistentes. Se conserva la transacción por lote de 100 y la idempotencia.

## Pruebas y evidencias

| Verificación | Resultado |
| --- | --- |
| Compilación local y construcción Docker del producto | Correctas |
| Typecheck TypeScript y ESLint sin avisos | Correctos |
| Vitest: pruebas unitarias e integración PostgreSQL | 29/29 correctas |
| Playwright: E2E con API, worker y persistencia reales | 10/10 correctas; 45,5 s en la ejecución final |
| Auditoría completa de dependencias, incluidas desarrollo | 0 vulnerabilidades conocidas al revisar |
| Editor: claro/oscuro a 1920, 1440, 1280, 1024, 768 y 390 px | 12 vistas sin desbordamientos ni errores JavaScript; sin infracciones Axe en las reglas WCAG 2 A/AA, 2.1 AA y 2.2 AA analizadas |
| Marca SVG | 7 recursos XML válidos; trazados reales, sin raster ni fondo rectangular |

Los E2E cubren acceso válido e inválido, CSRF/origen, permisos de Administrador/Editor/Operador/Consulta, aislamiento entre espacios, importación XLSX real, navegación por todos los módulos, persistencia de temas claro/oscuro/sistema, creación y conexión de nodos, condiciones, movimiento y guardado, zoom, deshacer/rehacer, publicación y restauración de versiones. Se comprueba cancelación efectiva antes de finalizar, programación persistente, pausa/reactivación y ejecución real de un disparo programado en la cola aislada. Un fallo de lectura controlado agota exactamente 3 intentos y queda fallido con sus causas, sin escrituras. La prueba de programación acelera el intervalo a un segundo únicamente dentro de la cola temporal; la API operativa conserva su mínimo de un minuto. Las pruebas de integración verifican bifurcación, unión, idempotencia, reanudación, rechazo de tipos, transacciones y contabilización de un lote ya confirmado antes de fallar el siguiente. El test criptográfico comprueba IV aleatorio, descifrado y rechazo de una etiqueta GCM alterada.

La prueba de preferencias espera la confirmación del guardado en servidor antes de recargar. La prueba de posiciones espera la respuesta de guardado y la finalización de la animación de zoom antes de contrastar PostgreSQL: un cambio visible en pantalla no se considera prueba de persistencia. Los registros privados de esta revisión se guardan en `.local/revision-2026-12-14/`; no contienen credenciales en el informe. No se han generado ni sustituido las capturas definitivas de `docs/captures`.

Las pruebas utilizan un esquema PostgreSQL nuevo `nexus_test_*`, cola independiente y credenciales efímeras; se limpian exclusivamente esos recursos temporales. No se borran bases de datos ni volúmenes existentes. Vitest y Playwright usan un trabajador; el worker operativo tiene concurrencia 1. El motor limita cada ejecución a 120 segundos, las transacciones a 20 segundos y los reintentos de cola a 3 intentos con espera progresiva.

La comprobación final sobre el frontend servido por Docker en el puerto 5195 también pasa en claro y oscuro: sin errores JavaScript, desbordamientos ni infracciones Axe detectadas. El disparador queda completamente visible; títulos de 20 px en el DOM del nodo y zoom inicial de 0,85 en escritorio de 1440 px. Se han inspeccionado visualmente ambas vistas. El login muestra la marca y el favicon responde con SVG vectorial transparente. El servidor temporal de previsualización 5197 queda detenido.

## Interpretación de «Con incidencias»

El archivo sintético de clientes contiene 26 registros, 24 válidos y 2 rechazos deliberados: una clave NIF duplicada y un nombre obligatorio vacío con correo inválido. La validación detiene esa última fila por su primer incumplimiento, por lo que no se cuentan dos rechazos para la misma fila. El estado «Con incidencias» distingue este procesamiento parcial de una ejecución sin rechazos. Los errores se conservan en historial y exportación; no se silencian.

Los contadores de inserción y actualización dependen de las claves ya persistidas. La prueba aislada parte de 5 clientes y espera 19 inserciones y 5 actualizaciones. Una repetición sobre los 24 clientes ya sincronizados debe producir 0 inserciones y 24 actualizaciones. No deben presentarse los resultados históricos como si fueran una nueva ejecución.

## Alcance de seguridad y limitaciones

Sesiones servidor con identificador resumido, cookie HttpOnly/SameSite Strict, Argon2id, comprobación de origen y CSRF; autorización por roles y filtros de espacio en recursos. Configuración de conexiones cifrada con AES-256-GCM y clave privada local; respuestas sin configuración secreta. Destinos restringidos a las tablas lógicas autorizadas `clientes` e `inventario` dentro de PostgreSQL, sin SQL arbitrario. Importaciones CSV/XLSX locales con límites y defensa frente a fórmulas exportadas. Las conexiones no son una integración externa con Microsoft 365 ni un conector genérico hacia servidores remotos.

El servicio está ligado a loopback y usa HTTP local. Para una implantación remota son necesarios HTTPS, COOKIE_SECURE, gestión de claves y respaldo, monitorización y pruebas operativas del entorno de destino. La limitación de intentos de acceso está en memoria del proceso; no se ha validado una arquitectura distribuida. El control de tiempo se comprueba entre operaciones: no equivale a aislamiento de código arbitrario ni a una interrupción dura de cualquier llamada bloqueada. El motor sólo ejecuta operaciones declarativas.

La auditoría automática de accesibilidad y la revisión visual no sustituyen una auditoría manual completa con lector de pantalla. No se ha simulado un apagado abrupto del Mac o de Redis/PostgreSQL. Se prueban reanudación, idempotencia y persistencia sin eliminar los datos existentes. El logotipo oficial de Excel permanece pendiente del permiso aplicable.

## Ejecución verificada en los servicios locales actualizados

Ejecución `017fe494-ee3e-46d7-af6f-e778964ce780`, versión publicada 2, sin ejecutar ni sobrescribir el borrador.

| Medida | Resultado real |
| --- | ---: |
| Procesados | 26 |
| Insertados | 0 |
| Actualizados | 24 |
| Rechazados | 2 |
| Registros persistidos antes / después | 24 / 24 |

Las claves del resultado coinciden con las claves persistidas en PostgreSQL. El mapeo devuelve cero errores para 26 registros y la clave de coincidencia es `nif`. Fila 26 del archivo: «Clave duplicada: nif»; fila 27: «Campo obligatorio: Nombre». La numeración incluye la cabecera. Estado final: `incidencias`, previsto por esos dos rechazos. La huella SHA-256 del grafo guardado permanece idéntica (9 nodos) y las preferencias siguen iguales tras reiniciar API, worker y frontend. Cola final: 0 pendientes y 0 activos.

## Estado de servicios

```text
api running healthy 127.0.0.1:8095->8095/tcp
db running healthy 127.0.0.1:5465->5432/tcp
frontend running healthy 127.0.0.1:5195->5195/tcp
redis running healthy 127.0.0.1:6395->6379/tcp
worker running healthy
```

Aplicación disponible en `http://127.0.0.1:5195`. Se han reconstruido únicamente los contenedores de Nexus API, worker y frontend; PostgreSQL y Redis conservan sus contenedores y volúmenes. Sin cambios en otros proyectos. La construcción Docker emitió un aviso de detección de OpenSSL de Prisma; la generación, la construcción y la ejecución con el adaptador PostgreSQL finalizaron correctamente. No se presenta ese aviso como un fallo de ejecución ni se oculta.

Sin commits, publicación en GitHub ni generación de capturas definitivas.
