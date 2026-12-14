import { z } from 'zod';
export const kinds = [
  'manual',
  'schedule',
  'file',
  'csv',
  'excel',
  'read',
  'validate',
  'transform',
  'condition',
  'filter',
  'parallel',
  'join',
  'delay',
  'insert',
  'update',
  'upsert',
  'export',
  'notify',
  'log',
  'end',
] as const;
export type Kind = (typeof kinds)[number];
export type Row = Record<string, string | number | boolean | null>;
export const fields = ['nif', 'nombre', 'apellidos', 'email', 'telefono', 'fecha_alta'];
export const configSchema = z.object({
  sourceId: z.string().max(100).optional(),
  table: z.enum(['clientes', 'inventario']).default('clientes'),
  key: z.string().max(80).default('nif'),
  mapping: z.record(z.string().max(80), z.string().max(80)).default({}),
  required: z.array(z.string().max(80)).max(30).default(['nif', 'nombre', 'email']),
  field: z.string().max(80).default('nif'),
  operator: z.enum(['exists', 'equals', 'contains', 'gt']).default('exists'),
  value: z.string().max(200).default(''),
  transforms: z
    .array(
      z.object({
        field: z.string().max(80),
        op: z.enum(['trim', 'lower', 'upper', 'number', 'date', 'default']),
        value: z.string().max(200).optional(),
      }),
    )
    .max(30)
    .default([]),
  delayMs: z.number().int().min(0).max(5000).default(100),
  retries: z.number().int().min(0).max(3).default(0),
  message: z.string().max(300).default('Proceso finalizado'),
  incrementalField: z.string().max(80).optional(),
});
export type Config = z.infer<typeof configSchema>;
export const nodeSchema = z.object({
  id: z.string().min(1).max(100),
  type: z.literal('step').default('step'),
  position: z.object({ x: z.number().finite(), y: z.number().finite() }),
  data: z.object({ label: z.string().min(1).max(100), kind: z.enum(kinds), config: configSchema }),
});
export const edgeSchema = z.object({
  id: z.string().min(1).max(200),
  source: z.string(),
  target: z.string(),
  sourceHandle: z.string().nullable().optional(),
  label: z.string().max(50).optional(),
  type: z.string().optional(),
});
export const graphSchema = z.object({
  nodes: z.array(nodeSchema).min(1).max(80),
  edges: z.array(edgeSchema).max(160),
});
export type Graph = z.infer<typeof graphSchema>;
export type Step = Graph['nodes'][number];
export function validateGraph(g: Graph): string[] {
  const errors: string[] = [];
  const ids = new Set(g.nodes.map((n) => n.id));
  if (ids.size !== g.nodes.length) errors.push('Hay identificadores de nodo duplicados.');
  const triggers = g.nodes.filter((n) => ['manual', 'schedule', 'file'].includes(n.data.kind));
  if (triggers.length !== 1) errors.push('El flujo necesita exactamente un disparador.');
  for (const e of g.edges)
    if (!ids.has(e.source) || !ids.has(e.target))
      errors.push('Una conexión apunta a un nodo inexistente.');
  const degree = new Map(g.nodes.map((n) => [n.id, 0]));
  g.edges.forEach((e) => degree.set(e.target, (degree.get(e.target) || 0) + 1));
  const queue = g.nodes.filter((n) => degree.get(n.id) === 0).map((n) => n.id);
  let visited = 0;
  while (queue.length) {
    const id = queue.shift()!;
    visited++;
    for (const e of g.edges.filter((e) => e.source === id)) {
      degree.set(e.target, degree.get(e.target)! - 1);
      if (degree.get(e.target) === 0) queue.push(e.target);
    }
  }
  if (visited !== g.nodes.length) errors.push('El flujo contiene un ciclo no permitido.');
  const reached = new Set<string>();
  const visit = (id: string) => {
    if (reached.has(id)) return;
    reached.add(id);
    g.edges.filter((e) => e.source === id).forEach((e) => visit(e.target));
  };
  if (triggers[0]) visit(triggers[0].id);
  if (reached.size !== g.nodes.length) errors.push('Hay nodos desconectados del disparador.');
  for (const n of g.nodes) {
    const { kind, config: c } = n.data;
    if (['excel', 'csv', 'file'].includes(kind) && !c.sourceId)
      errors.push(`${n.data.label}: selecciona un archivo.`);
    if (['insert', 'update', 'upsert'].includes(kind) && !Object.keys(c.mapping).length)
      errors.push(`${n.data.label}: configura el mapeo.`);
    if (['insert', 'update', 'upsert'].includes(kind) && !Object.values(c.mapping).includes(c.key))
      errors.push(`${n.data.label}: el mapeo debe incluir la clave de coincidencia.`);
    if (
      kind === 'condition' &&
      (!g.edges.some((e) => e.source === n.id && e.sourceHandle === 'yes') ||
        !g.edges.some((e) => e.source === n.id && e.sourceHandle === 'no'))
    )
      errors.push(`${n.data.label}: conecta las ramas Sí y No.`);
    if (
      ['insert', 'update', 'upsert'].includes(kind) &&
      new Set(Object.values(c.mapping)).size !== Object.values(c.mapping).length
    )
      errors.push(`${n.data.label}: hay columnas de destino repetidas.`);
    if (['condition', 'filter'].includes(kind) && !c.field)
      errors.push(`${n.data.label}: selecciona un campo.`);
  }
  return [...new Set(errors)];
}
export function topological(g: Graph): Step[] {
  const pending = [...g.nodes],
    done = new Set<string>(),
    result: Step[] = [];
  while (pending.length) {
    const i = pending.findIndex((n) =>
      g.edges.filter((e) => e.target === n.id).every((e) => done.has(e.source)),
    );
    if (i < 0) throw new Error('Ciclo no permitido');
    const [n] = pending.splice(i, 1);
    done.add(n.id);
    result.push(n);
  }
  return result;
}
export function numeric(value: unknown): number {
  if (typeof value !== 'number' && typeof value !== 'string')
    throw new Error('Tipo numérico inválido');
  const text = String(value).trim();
  const number = Number(text.replace(',', '.'));
  if (!text || !Number.isFinite(number)) throw new Error('Tipo numérico inválido');
  return number;
}
export function isISODate(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function transform(row: Row, c: Config): Row {
  const result = { ...row };
  for (const t of c.transforms) {
    const v = result[t.field];
    switch (t.op) {
      case 'trim':
        result[t.field] = String(v ?? '')
          .trim()
          .replace(/\s+/g, ' ');
        break;
      case 'lower':
        result[t.field] = String(v ?? '').toLowerCase();
        break;
      case 'upper':
        result[t.field] = String(v ?? '').toUpperCase();
        break;
      case 'default':
        if (v === null || v === undefined || v === '') result[t.field] = t.value || '';
        break;
      case 'number': {
        let num: number;
        try {
          num = numeric(v);
        } catch {
          throw new Error(`Tipo numérico inválido: ${t.field}`);
        }
        result[t.field] = num;
        break;
      }
      case 'date': {
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !isISODate(v))
          throw new Error(`Fecha inválida: ${t.field}`);
        const date = new Date(String(v));
        if (!Number.isFinite(date.getTime())) throw new Error(`Fecha inválida: ${t.field}`);
        result[t.field] = date.toISOString().slice(0, 10);
        break;
      }
    }
  }
  return result;
}
export function match(row: Row, c: Config): boolean {
  const v = row[c.field];
  switch (c.operator) {
    case 'equals':
      return String(v ?? '') === c.value;
    case 'contains':
      return String(v ?? '').includes(c.value);
    case 'gt':
      return Number(v) > Number(c.value);
    default:
      return v !== null && v !== undefined && v !== '';
  }
}
export function safeCell(v: unknown): string {
  const s = String(v ?? '');
  return /^[\s]*[=+@\-\t\r]/.test(s) ? `'${s}` : s;
}
export function toCSV(rows: Row[]): string {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const q = (v: unknown) => '"' + safeCell(v).replace(/"/g, '""') + '"';
  return (
    '\uFEFF' +
    [keys.map(q).join(','), ...rows.map((r) => keys.map((k) => q(r[k])).join(','))].join('\r\n')
  );
}
export const labels: Record<Kind, string> = {
  manual: 'Manual',
  schedule: 'Programado',
  file: 'Importación de archivo',
  csv: 'Lectura CSV',
  excel: 'Excel',
  read: 'Consulta PostgreSQL',
  validate: 'Validación de datos',
  transform: 'Transformación',
  condition: '¿El cliente ya existe?',
  filter: 'Filtro',
  parallel: 'Rama paralela',
  join: 'Unión de ramas',
  delay: 'Retraso',
  insert: 'Crear registro',
  update: 'Actualizar registro',
  upsert: 'Insertar o actualizar',
  export: 'Exportación CSV',
  notify: 'Notificación interna',
  log: 'Registro de ejecución',
  end: 'Fin del flujo',
};
export function mainGraph(sourceId: string): Graph {
  const make = (
    id: string,
    kind: Kind,
    x: number,
    y: number,
    extra: Partial<Config> = {},
    label?: string,
  ): Step => ({
    id,
    type: 'step',
    position: { x, y },
    data: { kind, label: label || labels[kind], config: configSchema.parse(extra) },
  });
  const mapping = {
    NIF: 'nif',
    Nombre: 'nombre',
    Apellidos: 'apellidos',
    Email: 'email',
    Telefono: 'telefono',
    Fecha_Alta: 'fecha_alta',
  };
  const nodes = [
    make('start', 'file', 330, 20, { sourceId }, 'Excel · Clientes'),
    make('validate', 'validate', 330, 135, {
      required: ['NIF', 'Nombre', 'Email'],
      transforms: [
        { field: 'Email', op: 'lower' },
        { field: 'Nombre', op: 'trim' },
      ],
    }),
    make('exists', 'condition', 330, 250, { field: 'NIF', operator: 'exists', key: 'nif' }),
    make('update', 'update', 80, 405, { mapping }),
    make('insert', 'insert', 580, 405, { mapping }),
    make('notify-update', 'notify', 80, 520, { message: 'Clientes existentes actualizados' }),
    make('notify-insert', 'notify', 580, 520, { message: 'Nuevos clientes incorporados' }),
    make('end', 'end', 330, 655),
  ];
  const edge = (s: string, t: string, h?: string) => ({
    id: s + '-' + t,
    source: s,
    target: t,
    type: 'smoothstep',
    ...(h ? { sourceHandle: h, label: h === 'yes' ? 'Sí (Existe)' : 'No (Nuevo)' } : {}),
  });
  return {
    nodes,
    edges: [
      edge('start', 'validate'),
      edge('validate', 'exists'),
      edge('exists', 'update', 'yes'),
      edge('exists', 'insert', 'no'),
      edge('update', 'notify-update'),
      edge('insert', 'notify-insert'),
      edge('notify-update', 'end'),
      edge('notify-insert', 'end'),
    ],
  };
}
