<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/logo-horizontal-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="frontend/public/brand/logo-horizontal.svg">
    <img src="frontend/public/brand/logo-horizontal.svg" width="190" alt="Nexus">
  </picture>
</p>

# Nexus

**Integración, automatización y sincronización de datos**

![CI](https://github.com/jennyfervillizhanay/nexus/actions/workflows/ci.yml/badge.svg?branch=main&event=push)
![Version](https://img.shields.io/badge/version-1.0.0-08765A)
![Frontend](https://img.shields.io/badge/React-19-149ECA)
![Backend](https://img.shields.io/badge/NestJS-11-E0234E)
![Database](https://img.shields.io/badge/PostgreSQL-17-336791)


Aplicación web local para construir automatizaciones, sincronizar archivos CSV/Excel con PostgreSQL y revisar cada ejecución. Los resultados se generan por un worker independiente y quedan persistidos: la interfaz no simula procesos ni envíos externos.

![Editor de Nexus, captura real](docs/captures/desktop-light-editor.png)

## Qué permite hacer

- Acceder con sesiones de servidor, cuatro roles e información aislada por espacio de trabajo.
- Crear, duplicar, buscar, pausar, activar y archivar automatizaciones.
- Construir un grafo en React Flow, conectar nodos, configurar reglas, guardar posiciones, deshacer/rehacer y consultar su secuencia estructurada.
- Guardar borradores, publicar versiones inmutables, exportarlas y restaurarlas como borrador.
- Importar CSV/XLSX, validar campos y duplicados, normalizar y transformar registros, configurar mapeos y ejecutar inserciones, actualizaciones o upserts.
- Consultar el historial, el recorrido de cada nodo, incidencias por fila, resultados y notificaciones internas.
- Explorar clientes e inventario con búsqueda, paginación, ordenación y exportación CSV protegida frente a fórmulas.
- Programar intervalos, ejecuciones diarias y semanales en Europe/Madrid.
- Gestionar perfil, contraseña, temas claro/oscuro/sistema, preferencias, usuarios, roles y espacios independientes.

## Arranque

Node.js 24 LTS y Docker/Compose son necesarios.

```sh
npm ci
npm run setup
```

Abrir **http://127.0.0.1:5195**. Cuenta inicial: `admin@nexus.local`. La contraseña aleatoria se encuentra exclusivamente en **`.local/access.json`**, con permisos restrictivos. No está en el código ni en esta documentación.

Para ejecutar los cinco servicios dentro de Docker después de la instalación:

```sh
npm run docker
```

Para detener sólo Nexus conservando sus volúmenes:

```sh
npm run stop
```

[Procedimiento completo de instalación, acceso y recuperación](docs/instalacion.md).

## Tecnologías y arquitectura

React 19 · TypeScript estricto · Vite 7 · React Router · React Flow · TanStack Query · Lucide · Inter local. NestJS 11 · Prisma 7 con adaptador pg · PostgreSQL 17 · Redis 7 · BullMQ · Argon2id · Zod. Playwright · Vitest · axe-core · ESLint.

La API HTTP y el worker son procesos independientes. PostgreSQL conserva usuarios, sesiones, grafos, versiones, archivos, datos, ejecuciones y auditoría. Redis/BullMQ gestiona la entrega de trabajos y las programaciones. El motor ejecuta un grafo acíclico con pasos declarativos y procesamiento transaccional por lotes. La interfaz sondea el historial para actualizar sus estados.

[Arquitectura y modelo](docs/arquitectura.md) · [Motor, adaptadores y sincronización](docs/motor-y-sincronizacion.md) · [Seguridad y roles](docs/seguridad.md).

## Demostración reproducible

Los datos son completamente ficticios. `examples/` contiene un Excel de clientes, CSV de clientes e inventario, el flujo exportable, un resumen y un informe producidos por la aplicación. La semilla crea ocho automatizaciones; no fabrica ejecuciones históricas.

El caso principal lee un Excel con 26 filas, valida y normaliza los campos, consulta la existencia por clave, actualiza clientes existentes, inserta nuevos y genera notificaciones internas. Incluye deliberadamente un duplicado y un registro inválido para demostrar la revisión de incidencias.

| Adaptador | Disponibilidad |
|---|---|
| CSV / Excel locales | Implementado y verificable |
| PostgreSQL de Nexus | Lectura y escritura en `clientes` e `inventario` |
| Notificaciones Nexus | Persistidas y visibles en la aplicación |
| Teams, Outlook, Jira, MySQL y HTTP externo | Opcionales, sin adaptador operativo en esta versión |

## Verificación

```sh
npm run build
npm run typecheck
npm run lint
npm run test:e2e
npm audit
node scripts/e2e.mjs --captures
```

La batería completa utiliza un esquema PostgreSQL, una cola Redis y procesos temporales aislados. Los informes de navegador están en `playwright-report/` y `test-results/`. [Estrategia de pruebas](docs/pruebas.md) · [Resultados de esta entrega](docs/validacion.md).

El workflow de GitHub Actions está preparado en `.github/workflows/ci.yml`. El indicador de integración continua muestra el estado de las verificaciones remotas. La aplicación está diseñada para ejecución local.

## Resultados de la versión 1.0.0

| Comprobación | Resultado |
|---|---|
| Pruebas unitarias e integración | 29 aprobadas |
| Pruebas E2E | 10 aprobadas |
| Total de pruebas | 39 aprobadas |
| Compilación de producción | Correcta |
| TypeScript y ESLint | Correctos |
| Auditoría npm | 0 vulnerabilidades conocidas |
| Capturas reales | 56 |
| Errores JavaScript durante las capturas | 0 |
| Desbordamientos detectados | 0 |
| Infracciones automáticas Axe detectadas | 0 |

Validación local realizada el 14 de diciembre de 2026
mediante un entorno de pruebas aislado.

La auditoría automatizada no sustituye una revisión
manual completa de accesibilidad y seguridad.

## Rutas

`/login`, `/`, `/automatizaciones`, `/automatizaciones/nueva`, `/automatizaciones/:id`, `/automatizaciones/:id/editor`, `/automatizaciones/:id/versiones`, `/conexiones`, `/sincronizacion`, `/sincronizacion/:id`, `/datos`, `/historial`, `/historial/:id`, `/configuracion`, `/perfil`.

La especificación OpenAPI está disponible, con sesión iniciada, en `/api/openapi.json` y como [archivo exportado](docs/openapi.json).

## Galería real

| Claro | Oscuro |
|---|---|
| ![Login claro](docs/captures/desktop-light-login.png) | ![Login oscuro](docs/captures/desktop-dark-login.png) |
| ![Inicio claro](docs/captures/desktop-light-inicio.png) | ![Inicio oscuro](docs/captures/desktop-dark-inicio.png) |
| ![Editor claro](docs/captures/desktop-light-editor.png) | ![Editor oscuro](docs/captures/desktop-dark-editor.png) |
| ![Datos claros](docs/captures/desktop-light-datos.png) | ![Datos oscuros](docs/captures/desktop-dark-datos.png) |

[Galería completa: 56 capturas de escritorio y móvil](docs/captures/). Las imágenes muestran el viewport real; no son los diseños conceptuales adjuntos.

## Límites del alcance

El producto es local y no se presenta como listo para producción. No hay webhook, vigilancia automática de archivos, correo, integraciones externas, consola SQL ni código arbitrario. Sólo están autorizadas dos tablas lógicas. Las ramas se ejecutan con concurrencia máxima 1. La recuperación deduplica por ejecución y lote, sin prometer exactamente una vez ni atomicidad del flujo completo. El incremental requiere una referencia ordenable compatible. La API ofrece hasta 500 ejecuciones en sus listados y hasta 5000 filas en exportaciones.

Las comprobaciones de accesibilidad automatizadas no equivalen a conformidad completa WCAG: se documentan revisiones manuales pendientes. Las precauciones necesarias para producción están descritas en [Seguridad](docs/seguridad.md).

## Identidad y atribuciones

La identidad visual de Nexus utiliza un isotipo geométrico en forma de N, con cintas superpuestas, degradados verdes, fondo transparente y variantes de tema en `frontend/public/brand/`. La marca se distribuye mediante siete archivos SVG reproducibles con scripts/brand.mjs. Inter se distribuye bajo SIL Open Font License; Lucide bajo ISC; React Flow bajo MIT. Sus licencias se conservan en los paquetes instalados.
