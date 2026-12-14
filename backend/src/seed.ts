import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import argon2 from 'argon2';
import { xlsx } from './xlsx';
import { db, json } from './db';
import { encrypt } from './security';
import {
  mainGraph,
  configSchema,
  type Graph,
  type Kind,
  type Row,
  toCSV,
} from '../../packages/shared/src/graph';
async function seed() {
  const access = JSON.parse(
    readFileSync(resolve(process.env.LOCAL_DIR || '.local', 'access.json'), 'utf8'),
  ) as { email: string; password: string };
  const workspace = await db.workspace.upsert({
    where: { id: 'demo' },
    create: { id: 'demo', name: 'Nexus · Laboratorio local' },
    update: {},
  });
  await db.user.upsert({
    where: { email: access.email },
    create: {
      workspaceId: workspace.id,
      name: 'Administración local',
      email: access.email,
      password: await argon2.hash(access.password, { type: argon2.argon2id }),
      role: 'Administrador',
    },
    update: {},
  });
  const rows: Row[] = Array.from({ length: 24 }, (_, i) => ({
    NIF: `DEMO-${String(i + 1).padStart(4, '0')}`,
    Nombre: `Cliente sintético ${String(i + 1).padStart(2, '0')}`,
    Apellidos: `Ejemplo ${i + 1}`,
    Email: `cliente${i + 1}@example.invalid`,
    Telefono: `000${String(i + 1).padStart(6, '0')}`,
    Fecha_Alta: '2026-12-01',
  }));
  rows.push({ ...rows[0], Nombre: 'Duplicado de prueba' });
  rows.push({
    NIF: 'DEMO-ERROR',
    Nombre: '',
    Apellidos: 'Validación',
    Email: 'correo-invalido',
    Telefono: '',
    Fecha_Alta: '2026-12-01',
  });
  const source = await db.sourceFile.upsert({
    where: { id: 'demo-clientes' },
    create: {
      id: 'demo-clientes',
      workspaceId: 'demo',
      name: 'clientes-sinteticos.xlsx',
      content: new Uint8Array(xlsx(rows)),
      columns: Object.keys(rows[0]),
      rows: json(rows),
    },
    update: {},
  });
  for (let i = 0; i < 5; i++) {
    const r = rows[i];
    await db.dataRecord.upsert({
      where: {
        workspaceId_table_key: { workspaceId: 'demo', table: 'clientes', key: String(r.NIF) },
      },
      create: {
        workspaceId: 'demo',
        table: 'clientes',
        key: String(r.NIF),
        data: json({
          nif: r.NIF,
          nombre: `Cliente previo ${i + 1}`,
          apellidos: r.Apellidos,
          email: r.Email,
          telefono: r.Telefono,
          fecha_alta: r.Fecha_Alta,
        }),
      },
      update: {},
    });
  }
  const inventory: Row[] = Array.from({ length: 12 }, (_, i) => ({
    sku: `SKU-DEMO-${i + 1}`,
    nombre: `Artículo sintético ${i + 1}`,
    cantidad: 10 + i,
    precio: 12.5 + i,
    modificado: `2026-12-${String(i + 1).padStart(2, '0')}`,
  }));
  await db.sourceFile.upsert({
    where: { id: 'demo-inventario' },
    create: {
      id: 'demo-inventario',
      workspaceId: 'demo',
      name: 'inventario-sintetico.csv',
      columns: Object.keys(inventory[0]),
      rows: json(inventory),
    },
    update: {},
  });
  await db.sourceFile.updateMany({
    where: { id: source.id, content: null },
    data: { content: new Uint8Array(xlsx(rows)) },
  });
  const graph = mainGraph(source.id);
  const simple = (steps: { kind: Kind; label: string; config?: object }[]): Graph => ({
    nodes: steps.map((s, i) => ({
      id: `step-${i}`,
      type: 'step',
      position: { x: 330, y: 20 + i * 120 },
      data: { kind: s.kind, label: s.label, config: configSchema.parse(s.config || {}) },
    })),
    edges: steps.slice(1).map((_, i) => ({
      id: `edge-${i}`,
      source: `step-${i}`,
      target: `step-${i + 1}`,
      type: 'smoothstep',
    })),
  });
  const examples: [string, string, string, Graph][] = [
    [
      'clientes',
      'Sincronización de clientes',
      'Importa, valida y sincroniza clientes de Excel en PostgreSQL, gestionando duplicados.',
      graph,
    ],
    [
      'validacion',
      'Validación y normalización',
      'Valida campos obligatorios y normaliza nombres y correos.',
      simple([
        { kind: 'file', label: 'Excel de clientes', config: { sourceId: source.id } },
        {
          kind: 'validate',
          label: 'Validar registros',
          config: { required: ['NIF', 'Nombre', 'Email'] },
        },
        {
          kind: 'transform',
          label: 'Normalizar correos',
          config: {
            transforms: [
              { field: 'Email', op: 'lower' },
              { field: 'Nombre', op: 'trim' },
            ],
          },
        },
        { kind: 'export', label: 'Generar informe CSV' },
      ]),
    ],
    [
      'duplicados',
      'Detección de duplicados',
      'Identifica claves repetidas y conserva errores por registro.',
      simple([
        { kind: 'file', label: 'Clientes sintéticos', config: { sourceId: source.id } },
        {
          kind: 'validate',
          label: 'Comprobar claves únicas',
          config: { required: ['NIF'], key: 'NIF' },
        },
        { kind: 'end', label: 'Resultado de validación' },
      ]),
    ],
    [
      'inventario',
      'Actualización incremental de inventario',
      'Sincroniza por fecha de modificación y conserva el cursor.',
      simple([
        {
          kind: 'file',
          label: 'Inventario CSV',
          config: { sourceId: 'demo-inventario', incrementalField: 'modificado' },
        },
        {
          kind: 'upsert',
          label: 'Sincronizar inventario',
          config: {
            table: 'inventario',
            key: 'sku',
            mapping: {
              sku: 'sku',
              nombre: 'nombre',
              cantidad: 'cantidad',
              precio: 'precio',
              modificado: 'modificado',
            },
          },
        },
        { kind: 'end', label: 'Inventario actualizado' },
      ]),
    ],
    [
      'informe',
      'Generación de informe CSV',
      'Exporta los clientes persistidos en un informe descargable.',
      simple([
        { kind: 'manual', label: 'Inicio manual' },
        { kind: 'read', label: 'Leer clientes', config: { table: 'clientes' } },
        { kind: 'export', label: 'Informe CSV' },
      ]),
    ],
    [
      'programada',
      'Importación programada',
      'Flujo listo para programar; no se activa hasta elegir frecuencia.',
      graph,
    ],
    [
      'clasificacion',
      'Clasificación de registros',
      'Filtra nombres coincidentes y genera un informe.',
      simple([
        { kind: 'file', label: 'Importar Excel', config: { sourceId: source.id } },
        {
          kind: 'filter',
          label: 'Seleccionar grupo 01',
          config: { field: 'Nombre', operator: 'contains', value: '01' },
        },
        { kind: 'export', label: 'Resultado de clasificación' },
      ]),
    ],
    [
      'notificacion',
      'Notificación de finalización',
      'Consulta datos y emite una notificación interna real.',
      simple([
        { kind: 'manual', label: 'Inicio manual' },
        { kind: 'read', label: 'Consultar clientes' },
        {
          kind: 'notify',
          label: 'Notificar resultado',
          config: { message: 'Consulta de clientes finalizada' },
        },
        { kind: 'end', label: 'Fin del proceso' },
      ]),
    ],
  ];
  for (const [id, name, description, g] of examples) {
    await db.workflow.upsert({
      where: { id },
      create: {
        id,
        workspaceId: 'demo',
        name,
        description,
        graph: json(g),
        status: id === 'clientes' ? 'activa' : 'publicada',
        activeVersion: 1,
        owner: 'Administración local',
      },
      update: {},
    });
    await db.version.upsert({
      where: { workflowId_number: { workflowId: id, number: 1 } },
      create: {
        workflowId: id,
        number: 1,
        graph: json(g),
        author: 'Instalación local',
        description: 'Ejemplo sintético reproducible',
      },
      update: {},
    });
  }
  for (const id of ['clientes', 'programada']) {
    const current = await db.workflow.findUniqueOrThrow({ where: { id } });
    if (
      (current.graph as unknown as Graph).nodes.some((n) => n.id === 'normalize') &&
      current.owner === 'Administración local'
    ) {
      await db.$transaction(async (tx) => {
        const number = current.activeVersion + 1;
        await tx.version.create({
          data: {
            workflowId: id,
            number,
            graph: json(graph),
            author: 'Instalación local',
            description: 'Agrupación visual y normalización integrada en la validación',
          },
        });
        await tx.workflow.update({
          where: { id },
          data: { graph: json(graph), activeVersion: number },
        });
      });
    }
  }
  for (const [id, name, kind] of [
    ['postgres', 'PostgreSQL · Nexus local', 'postgresql'],
    ['excel', 'Archivos Excel locales', 'excel'],
    ['csv', 'Archivos CSV locales', 'csv'],
    ['internal', 'Notificaciones Nexus', 'internal'],
  ])
    await db.connection.upsert({
      where: { id },
      create: {
        id,
        workspaceId: 'demo',
        name,
        kind,
        config: encrypt({ adapter: 'local', workspace: 'demo' }),
      },
      update: {},
    });
  if (process.env.NEXUS_TEST_MODE === 'true') {
    await db.$disconnect();
    return;
  }
  mkdirSync('examples', { recursive: true });
  writeFileSync('examples/clientes-sinteticos.xlsx', xlsx(rows));
  writeFileSync('examples/clientes-sinteticos.csv', toCSV(rows));
  writeFileSync('examples/inventario-sintetico.csv', toCSV(inventory));
  writeFileSync('examples/flujo-clientes.json', JSON.stringify(graph, null, 2));
  await db.$disconnect();
  console.log('Semilla idempotente preparada: datos sintéticos, sin ejecuciones inventadas.');
}
seed().catch(() => {
  console.error('Error al preparar la semilla. Revisa la configuración local.');
  process.exit(1);
});
