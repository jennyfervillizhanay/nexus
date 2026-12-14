import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { db, json } from '../backend/src/db';
import { execute } from '../worker/src/engine';
import { configSchema, mainGraph, type Graph } from '../packages/shared/src/graph';
const enabled =
  process.env.NEXUS_TEST_MODE === 'true' &&
  new URL(process.env.DATABASE_URL || 'postgresql://localhost/nexus').searchParams
    .get('schema')
    ?.startsWith('nexus_test_');
describe.skipIf(!enabled)('Motor con PostgreSQL aislado', () => {
  let sourceId: string;
  const ws = 'engine-tests';
  beforeAll(async () => {
    await db.workspace.create({ data: { id: ws, name: 'Temporal' } });
    const file = await db.sourceFile.create({
      data: {
        workspaceId: ws,
        name: 'test.xlsx',
        columns: ['NIF', 'Nombre', 'Email'],
        rows: [
          { NIF: 'D-1', Nombre: ' Primero ', Email: 'UNO@EXAMPLE.INVALID' },
          { NIF: 'D-2', Nombre: 'Segundo', Email: 'dos@example.invalid' },
          { NIF: 'D-2', Nombre: 'Duplicado', Email: 'dup@example.invalid' },
          { NIF: 'D-3', Nombre: '', Email: 'incorrecto' },
        ],
      },
    });
    sourceId = file.id;
    await db.dataRecord.create({
      data: {
        workspaceId: ws,
        table: 'clientes',
        key: 'D-1',
        data: { nif: 'D-1', nombre: 'Anterior' },
      },
    });
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  async function create(g: Graph) {
    const w = await db.workflow.create({
      data: {
        workspaceId: ws,
        name: 'Prueba motor',
        description: 'Temporal',
        owner: 'Prueba',
        graph: json(g),
      },
    });
    return db.execution.create({
      data: {
        workspaceId: ws,
        workflowId: w.id,
        name: w.name,
        version: 0,
        graph: json(g),
        actor: 'Prueba',
        trigger: 'test',
      },
    });
  }
  it('bifurca, inserta, actualiza, valida, notifica y conserva idempotencia', async () => {
    const ex = await create(mainGraph(sourceId));
    await execute(ex.id);
    const result = await db.execution.findUniqueOrThrow({ where: { id: ex.id } });
    expect(result.status).toBe('incidencias');
    expect(result.processed).toBe(4);
    expect(result.inserted).toBe(1);
    expect(result.updated).toBe(1);
    expect(result.rejected).toBe(2);
    const records = await db.dataRecord.findMany({ where: { workspaceId: ws } });
    expect(records).toHaveLength(2);
    expect(records.find((r) => r.key === 'D-1')?.data).toMatchObject({
      nombre: 'Primero',
      email: 'uno@example.invalid',
    });
    const notices = await db.notification.count({ where: { workspaceId: ws } });
    expect(notices).toBe(2);
    await execute(ex.id);
    expect(await db.notification.count({ where: { workspaceId: ws } })).toBe(notices);
  });
  it('reanuda puntos de control sin repetir escrituras ni notificaciones', async () => {
    const ex = await create(mainGraph(sourceId));
    await execute(ex.id);
    const before = await db.execution.findUniqueOrThrow({ where: { id: ex.id } });
    const notices = await db.notification.count({ where: { workspaceId: ws } });
    await db.execution.update({ where: { id: ex.id }, data: { status: 'fallida' } });
    await execute(ex.id);
    const after = await db.execution.findUniqueOrThrow({ where: { id: ex.id } });
    expect(after.updated).toBe(before.updated);
    expect(after.inserted).toBe(before.inserted);
    expect(await db.notification.count({ where: { workspaceId: ws } })).toBe(notices);
  });
  it('distribuye y reúne ramas sin duplicar registros en la unión', async () => {
    const make = (
      id: string,
      kind: 'manual' | 'read' | 'parallel' | 'transform' | 'join' | 'end',
    ) => ({
      id,
      type: 'step' as const,
      position: { x: 0, y: 0 },
      data: { kind, label: id, config: configSchema.parse({}) },
    });
    const g: Graph = {
      nodes: [
        make('a', 'manual'),
        make('b', 'read'),
        make('c', 'parallel'),
        make('d', 'transform'),
        make('e', 'transform'),
        make('f', 'join'),
        make('g', 'end'),
      ],
      edges: [
        ['a', 'b'],
        ['b', 'c'],
        ['c', 'd'],
        ['c', 'e'],
        ['d', 'f'],
        ['e', 'f'],
        ['f', 'g'],
      ].map(([source, target]) => ({ id: source + target, source, target })),
    };
    const ex = await create(g);
    await execute(ex.id);
    const result = await db.execution.findUniqueOrThrow({ where: { id: ex.id } });
    expect(result.result).toHaveLength(2);
    const logs = await db.nodeLog.findMany({ where: { executionId: ex.id } });
    expect(logs.find((l) => l.nodeId === 'd')?.count).toBe(2);
    expect(logs.find((l) => l.nodeId === 'e')?.count).toBe(2);
    expect(logs.find((l) => l.nodeId === 'f')?.count).toBe(2);
  });
  it('cancela antes de efectuar escrituras', async () => {
    const ex = await create(mainGraph(sourceId));
    await db.execution.update({ where: { id: ex.id }, data: { cancelRequested: true } });
    await execute(ex.id);
    expect((await db.execution.findUniqueOrThrow({ where: { id: ex.id } })).status).toBe(
      'cancelada',
    );
  });
  it('revierte un lote si hay tipos incompatibles', async () => {
    const file = await db.sourceFile.create({
      data: {
        workspaceId: ws,
        name: 'invalid.csv',
        columns: ['sku', 'cantidad'],
        rows: [
          { sku: 'A', cantidad: '4' },
          { sku: 'B', cantidad: 'no-numero' },
        ],
      },
    });
    const g = mainGraph(file.id);
    g.nodes = [
      {
        ...g.nodes[0],
        data: { ...g.nodes[0].data, config: configSchema.parse({ sourceId: file.id }) },
      },
      {
        id: 'write',
        type: 'step',
        position: { x: 330, y: 140 },
        data: {
          kind: 'upsert',
          label: 'Escritura',
          config: configSchema.parse({
            table: 'inventario',
            key: 'sku',
            mapping: { sku: 'sku', cantidad: 'cantidad' },
            retries: 2,
          }),
        },
      },
    ];
    g.edges = [{ id: 'one', source: 'start', target: 'write' }];
    const ex = await create(g);
    await expect(execute(ex.id)).rejects.toThrow('Tipo incompatible');
    expect(await db.dataRecord.count({ where: { workspaceId: ws, table: 'inventario' } })).toBe(0);
    expect(
      (await db.nodeLog.findFirst({ where: { executionId: ex.id, status: 'fallida' } }))?.attempt,
    ).toBe(3);
  });
  it('registra como fallido un grafo inválido sin dejarlo pendiente', async () => {
    const graph = mainGraph(sourceId);
    graph.edges.push({ id: 'cycle', source: 'end', target: 'start' });
    const ex = await create(graph);
    await expect(execute(ex.id)).rejects.toThrow('ciclo');
    expect((await db.execution.findUniqueOrThrow({ where: { id: ex.id } })).status).toBe('fallida');
  });
  it('cuenta los lotes confirmados aunque falle un lote posterior', async () => {
    const rows = Array.from({ length: 101 }, (_, i) => ({
      sku: 'BATCH-' + i,
      cantidad: i === 100 ? 'incompatible' : '2',
    }));
    const source = await db.sourceFile.create({
      data: { workspaceId: ws, name: 'batches.csv', columns: ['sku', 'cantidad'], rows },
    });
    const graph = mainGraph(source.id);
    graph.nodes = [
      graph.nodes[0],
      {
        id: 'write',
        type: 'step',
        position: { x: 330, y: 140 },
        data: {
          kind: 'upsert',
          label: 'Lotes',
          config: configSchema.parse({
            table: 'inventario',
            key: 'sku',
            mapping: { sku: 'sku', cantidad: 'cantidad' },
          }),
        },
      },
    ];
    graph.edges = [{ id: 'link', source: 'start', target: 'write' }];
    const ex = await create(graph);
    await expect(execute(ex.id)).rejects.toThrow('Tipo incompatible');
    const result = await db.execution.findUniqueOrThrow({ where: { id: ex.id } });
    expect(result.status).toBe('fallida');
    expect(result.inserted).toBe(100);
    expect(
      await db.dataRecord.count({
        where: { workspaceId: ws, table: 'inventario', key: { startsWith: 'BATCH-' } },
      }),
    ).toBe(100);
  });
  it('persiste el cursor incremental y evita repetir registros', async () => {
    const file = await db.sourceFile.create({
      data: {
        workspaceId: ws,
        name: 'incremental.csv',
        columns: ['sku', 'modificado'],
        rows: [
          { sku: 'INC-1', modificado: '2026-12-01' },
          { sku: 'INC-2', modificado: '2026-12-02' },
        ],
      },
    });
    const g: Graph = {
      nodes: [
        {
          id: 'start',
          type: 'step',
          position: { x: 0, y: 0 },
          data: {
            kind: 'file',
            label: 'Origen',
            config: configSchema.parse({ sourceId: file.id, incrementalField: 'modificado' }),
          },
        },
        {
          id: 'write',
          type: 'step',
          position: { x: 0, y: 100 },
          data: {
            kind: 'upsert',
            label: 'Destino',
            config: configSchema.parse({
              table: 'inventario',
              key: 'sku',
              mapping: { sku: 'sku', modificado: 'modificado' },
            }),
          },
        },
      ],
      edges: [{ id: 'e', source: 'start', target: 'write' }],
    };
    const ex = await create(g);
    await execute(ex.id);
    expect((await db.workflow.findUniqueOrThrow({ where: { id: ex.workflowId } })).cursor).toBe(
      '2026-12-02',
    );
    const ex2 = await db.execution.create({
      data: {
        ...(Object.fromEntries(
          ['workspaceId', 'workflowId', 'name', 'version', 'actor', 'trigger'].map((k) => [
            k,
            ex[k as keyof typeof ex],
          ]),
        ) as {
          workspaceId: string;
          workflowId: string;
          name: string;
          version: number;
          actor: string;
          trigger: string;
        }),
        id: randomUUID(),
        graph: json(g),
      },
    });
    await execute(ex2.id);
    expect((await db.execution.findUniqueOrThrow({ where: { id: ex2.id } })).processed).toBe(0);
  });
});
