# Arquitectura implementada

Nexus es un monolito modular con una API HTTP y un worker independiente. Se ejecuta localmente; no requiere servicios contratados. El frontend está en React 19, TypeScript estricto y Vite 7; utiliza React Router, TanStack Query, React Flow y Lucide. Inter se sirve desde el propio proyecto.

```mermaid
flowchart TD
  UI[React · React Flow · puerto 5195] --> API[NestJS · sesiones · REST · puerto 8095]
  API --> PG[(PostgreSQL 17)]
  API --> Q[Redis 7 · BullMQ]
  Q --> W[Worker independiente · concurrencia 1]
  W --> PG
  W --> N[Notificaciones internas]
```

La API separa autenticación, seguridad, archivos, OpenAPI y acceso a persistencia. El controlador implementa operaciones de producto; las funciones compartidas contienen el contrato validado del grafo y las transformaciones. El worker interpreta ese contrato, no ejecuta código de usuario. La interfaz separa el editor, los nodos y el inspector.

## Modelo persistente

- `Workspace`, `User`, `Session`: espacio, rol, preferencias y acceso temporal.
- `Workflow`, `Version`: borrador editable, versión publicada inmutable, programación y cursor.
- `Execution`, `NodeLog`: resultado agregado, cronología por nodo e incidencias.
- `SourceFile`: archivo XLSX/CSV original cuando se importa y filas normalizadas para previsualización.
- `DataRecord`: registros de las tablas autorizadas, con unicidad `(workspaceId, table, key)`.
- `Receipt`: comprobantes por lote y puntos de control por nodo.
- `Connection`: configuración cifrada del adaptador local.
- `Notification`, `Audit`: avisos internos y auditoría de operaciones sensibles.

Las tablas de datos se implementan como registros JSONB con tabla lógica autorizada (`clientes` o `inventario`), clave única y comprobación de campos. No se ofrece SQL libre ni acceso a tablas arbitrarias de PostgreSQL.

## Infraestructura

El proyecto Compose se llama `nexus`; dispone de PostgreSQL, Redis, API, worker y frontend. Los tres procesos de aplicación están en el perfil `full`. El modo inicial de `npm run setup` utiliza Node local y PostgreSQL/Redis en Compose para reducir el coste del ciclo de desarrollo. `npm run docker` cambia al perfil completo y detiene únicamente los procesos nativos registrados por Nexus.

Los puertos publicados se vinculan exclusivamente a `127.0.0.1`. Los volúmenes `nexus_nexus-db` y `nexus_nexus-redis` son independientes de los otros proyectos. No se detienen ni limpian servicios ajenos.

La UI consulta el historial cada dos segundos y las notificaciones cada cinco. Se ha elegido sondeo acotado en lugar de SSE para mantener sencillo el manejo de sesión y reconexión en el alcance local.
