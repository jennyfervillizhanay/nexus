# Instalación y operación local

Requisitos: Node.js 24 LTS (24.15 o posterior), npm y Docker con Compose. Se ha comprobado el entorno macOS/Apple Silicon de esta entrega. Ejecutar los comandos desde la carpeta Nexus.

## Primera instalación

```sh
npm ci
npm run setup
```

La inicialización comprueba Docker, crea `.env` y los secretos privados si faltan, conserva la configuración existente, prepara PostgreSQL/Redis, genera Prisma, compila, aplica migraciones y carga la semilla idempotente. Después inicia API, worker y el servidor estático de producción en procesos independientes. Antes de abrir sus puertos comprueba que estén libres; si están ocupados no detiene otros servicios.

Abrir **http://127.0.0.1:5195**. Usar `127.0.0.1`, ya que la protección de origen es exacta. La cuenta inicial es `admin@nexus.local`. Consultar su contraseña en `.local/access.json`; no copiarla a documentación pública.

La contraseña de esa cuenta se genera una sola vez. Los binarios Excel se conservan en PostgreSQL y el worker los lee en cada ejecución. El flujo «Sincronización de clientes» contiene un Excel con 26 filas: 24 clientes distintos y dos incidencias deliberadas.

## Docker Compose completo

```sh
npm run docker
```

Este comando utiliza el perfil `full`: construye la imagen local, detiene solamente los procesos nativos registrados por Nexus e inicia frontend, API, worker, PostgreSQL y Redis con healthchecks. Primero debe ejecutarse la instalación para preparar migraciones y credenciales; el comando la realiza si faltan los archivos privados.

En Linux, añadir a `.env` `LOCAL_UID` y `LOCAL_GID` con el usuario propietario de `.local` para que API y worker puedan leer la clave privada. `setup` los añade automáticamente; los valores predeterminados del Compose corresponden al entorno macOS de esta entrega. El directorio privado se monta en sólo lectura. No se publica la imagen en ningún registro.

## Arranque posterior y detención

- Modo completo: `npm run docker`.
- Detener Nexus y conservar sus datos: `npm run stop`. No elimina volúmenes.
- Modo Node local: `npm run setup` después de detener el perfil completo. El build se sirve desde `dist/frontend`.
- Después de modificar código en modo Node: `npm run build && npm run restart`.
- Desarrollo con recarga: detener sólo el servidor web de producción y utilizar `npm run dev`, manteniendo API/worker en funcionamiento. No iniciar dos servidores en 5195.

No se debe usar `restart` mientras el perfil completo tenga los mismos puertos abiertos. Para aplicar cambios en Docker: `npm run docker`, que recompila la imagen.

## Servicios

| Servicio | Dirección / puerto del host |
|---|---|
| Interfaz | `http://127.0.0.1:5195` |
| API | `http://127.0.0.1:8095/api` |
| Health API | `http://127.0.0.1:8095/api/health` |
| PostgreSQL | `127.0.0.1:5465` |
| Redis | `127.0.0.1:6395` |
| API / web de pruebas | `8096` / `5196`, sólo durante las pruebas |

Los puertos internos de PostgreSQL y Redis son 5432 y 6379. Todos los puertos publicados se vinculan a loopback. `docker compose --profile full ps` muestra los healthchecks del perfil completo.

## Acceso local

```sh
npm run access
npm run access -- --reset
```

El primer comando indica dónde consultar el archivo privado sin imprimir su contraseña. El segundo cambia la contraseña de instalación e invalida las sesiones. Para usarlo con el perfil completo, PostgreSQL debe estar iniciado y el build local debe existir. Si se ha cambiado el correo del administrador desde el perfil, actualizar primero el correo de `.local/access.json` para que el restablecimiento apunte a esa cuenta.

## Demostración

1. Abrir la automatización «Sincronización de clientes».
2. Pulsar «Validar mapeo y tipos»; la validación consulta columnas y filas reales.
3. Pulsar «Probar» para ejecutar el borrador guardado; o elegir «Ejecutar versión publicada» en el menú de acciones.
4. Abrir «Ver detalles» y revisar insertados, actualizados y rechazados.
5. Consultar «Datos → clientes» y descargar el CSV.
6. Importar otro CSV/XLSX desde Datos y elegirlo en el disparador del editor.
7. Crear un flujo, añadir pasos desde la biblioteca, conectar sus puntos, configurar, guardar y publicar.

La primera ejecución sobre la semilla inserta 19 registros y actualiza 5. Las siguientes actualizan los 24 clientes existentes; no deben seguir mostrando 19 inserciones ficticias. Los dos registros problemáticos son intencionados y se mantienen en el historial.

## Pruebas y capturas

```sh
npm run typecheck
npm run lint
npm run test:e2e
npm audit
npm run captures
```

Las capturas usan la demostración real, generan la primera ejecución si no existe, comprueban las conexiones y conservan informes en `examples/`. Modifican temporalmente el tema del administrador y lo restauran. Requieren que Nexus esté iniciado y que la contraseña de `.local/access.json` coincida con la cuenta actual. Los ficheros están en `docs/captures/`; las incidencias de la revisión se guardan en `.local/visual-validation.json`.

## Conservación de datos

La semilla no vacía tablas ni reinicializa la base al arrancar. Las migraciones están versionadas. El respaldo local debe incluir el volumen PostgreSQL, el de Redis y `.local/key`; sin la clave no se pueden descifrar las configuraciones de adaptadores. No se ha implementado una interfaz de copias de seguridad.
