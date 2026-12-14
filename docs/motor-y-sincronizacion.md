# Motor, adaptadores y sincronización

## Contrato de un flujo

Cada flujo contiene nodos con identificador, posición, nombre, tipo y configuración declarativa, y conexiones con origen/destino. Las salidas `yes` y `no` de una condición distribuyen subconjuntos de registros. Antes de publicar o ejecutar se valida: un disparador, conectividad, ausencia de ciclos, claves, mapeos y ambas ramas condicionales. Zod impone hasta 80 nodos y 160 conexiones.

El worker ejecuta en orden topológico y respeta dependencias. Los nodos de bifurcación distribuyen filas; las uniones reúnen y deduplican resultados. Las ramas se procesan con concurrencia máxima 1: la estructura permite varias ramas, pero no promete paralelismo de CPU. Cada paso registra recuento, duración e intento. Un error final registra también el nodo que ha fallado.

Se admiten disparadores manuales, por programación e importación; lectura CSV/XLSX; consulta de datos autorizados; inserción, actualización y upsert; validación y transformación; condición, filtro, distribución, unión, retraso; CSV, registro, notificación y finalización. `log` registra el diagnóstico del paso en el historial. No hay un intérprete de JavaScript o comandos.

## Archivos

Los XLSX se leen con `read-excel-file`. La entrada conserva el binario original en PostgreSQL y el worker vuelve a leerlo en cada ejecución. Los CSV se interpretan con `csv-parse`. El máximo es 5 MB, 5000 filas y 50 columnas; los XLSX también tienen límites de expansión (20 MB total y 10 MB por entrada). Se rechazan fórmulas XLSX, macros por extensión, rutas internas peligrosas y nombres de columnas de prototipo. Las fórmulas CSV se tratan como texto; las exportaciones las neutralizan ante Excel.

El generador de Excel de los ejemplos crea un paquete OOXML mínimo con celdas de texto mediante `fflate`; no incorpora fórmulas, enlaces ni macros. No utiliza una captura visual como recurso del producto.

## Escritura y recuperación

Las escrituras se realizan mediante Prisma y PostgreSQL, en transacciones de hasta 100 registros. Un fallo revierte el lote actual; los lotes anteriores ya confirmados permanecen. Cada lote crea un comprobante dentro de la misma transacción; cada nodo finalizado conserva salida, contadores y diagnóstico. Una recuperación del mismo trabajo utiliza estos puntos de control y no repite los lotes ya confirmados.

BullMQ utiliza hasta tres intentos de trabajo con espera exponencial. Cada nodo permite de cero a tres reintentos configurables. El worker recupera hasta 100 ejecuciones pendientes al iniciar, con identificador estable de trabajo. BullMQ recupera los trabajos cuyo bloqueo expira. PostgreSQL es la fuente persistente del estado y Redis usa AOF en un volumen propio.

La entrega es **al menos una vez**. La deduplicación se aplica por ejecución y lote; iniciar voluntariamente otra ejecución constituye una operación nueva. No se garantiza exactamente una vez ante cambios externos ni una transacción global de todo el flujo. Un trabajo cancelado no deshace los lotes anteriores. La cancelación se revisa antes de nodos y lotes y después de las esperas.

El tiempo máximo cooperativo es 120 segundos; las esperas de nodo se limitan a 5 segundos. Una consulta PostgreSQL en curso no se interrumpe por fuerza; las transacciones tienen un límite de 20 segundos. Los trabajos incompatibles no corren a la vez porque sólo hay un worker con concurrencia 1.

## Mapeo y transformación

El inspector permite autocompletar por nombre normalizado, editar y eliminar correspondencias, elegir una clave y comprobar columnas/tipos con las filas del origen. El estado «Mapeo válido» aparece después de consultar esa validación. La ejecución comprueba de nuevo claves, columnas y tipos antes de escribir.

Las transformaciones admitidas son: espacios, mayúsculas, minúsculas, número, fecha ISO y valor predeterminado. El mapeo realiza el cambio de nombre de columnas. La validación comprueba obligatorios, correo y duplicados. Los errores registran nodo, fila y campo; no incluyen la fila completa en los logs.

El flujo principal combina validación y normalización en un paso para conservar la composición de tres nodos superiores de la referencia. Los nodos de transformación independientes siguen disponibles.

## Incremental y programación

La importación completa procesa todas las filas; el incremental compara una columna elegida con un cursor persistido. Se requiere una referencia textual ISO o numérica de ancho fijo con orden lexicográfico compatible. No se ofrece detección CDC. El cursor sólo avanza al terminar sin registros rechazados. El ejemplo de inventario usa fechas ISO.

Los modos de escritura son inserción, actualización y upsert por clave única. No se eliminan registros automáticamente. Un nuevo intento manual con un archivo corregido puede volver a procesar todo el origen; el upsert es el modo recomendado cuando se espera repetición.

Las frecuencias por intervalo, diaria y semanal se guardan en PostgreSQL y en los Job Schedulers persistentes de BullMQ. La zona horaria es `Europe/Madrid`. Diario y semanal siguen cron en esa zona; los intervalos siguen milisegundos. Una programación con el mismo identificador se sustituye, no se duplica. Al pausar se retira el scheduler. Durante una parada no se reconstruye cada intervalo perdido: BullMQ continúa la próxima entrega pendiente. El comportamiento de horas inexistentes/repetidas sigue el parser cron de BullMQ; revisar requisitos concretos antes de un uso de producción.

## Integraciones

Reales: archivos locales, tablas lógicas de PostgreSQL y notificaciones internas. Los adaptadores de conexiones pueden probar disponibilidad del almacenamiento y de la tabla de notificaciones. No representan conexiones a servidores PostgreSQL externos.

Teams, Outlook, Jira, MySQL y HTTP externo están identificados como opcionales y no implementados. No se envían mensajes externos. No hay webhook ni vigilancia automática de archivos en esta versión. Los destinos HTTP arbitrarios no están expuestos por el motor; la utilidad de validación exige una lista exacta de orígenes, pero no constituye un conector HTTP disponible.
