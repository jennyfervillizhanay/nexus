import { describe, it, expect } from 'vitest';
import {
  configSchema,
  mainGraph,
  validateGraph,
  topological,
  transform,
  match,
  safeCell,
  toCSV,
  graphSchema,
} from '../packages/shared/src/graph';
import { allowedHttp } from '../backend/src/security';
import { parseFile } from '../backend/src/files';
describe('Validación y orden del motor', () => {
  it('acepta el flujo principal y respeta dependencias', () => {
    const g = mainGraph('file');
    expect(validateGraph(g)).toEqual([]);
    const order = topological(g).map((n) => n.id);
    for (const edge of g.edges)
      expect(order.indexOf(edge.source)).toBeLessThan(order.indexOf(edge.target));
  });
  it('rechaza ciclos', () => {
    const g = mainGraph('file');
    g.edges.push({ id: 'loop', source: 'end', target: 'start' });
    expect(validateGraph(g).some((s) => s.includes('ciclo'))).toBe(true);
    expect(() => topological(g)).toThrow();
  });
  it('rechaza disparadores múltiples y nodos inaccesibles', () => {
    const g = mainGraph('file');
    g.nodes.push({ ...g.nodes[0], id: 'orphan' });
    expect(validateGraph(g)).toContain('El flujo necesita exactamente un disparador.');
    expect(validateGraph(g)).toContain('Hay nodos desconectados del disparador.');
  });
  it('rechaza configuraciones incompletas', () => {
    const g = mainGraph('');
    g.nodes.find((n) => n.id === 'update')!.data.config.mapping = {};
    expect(validateGraph(g).length).toBeGreaterThan(1);
  });
  it('exige las dos ramas de una condición', () => {
    const g = mainGraph('file');
    g.edges = g.edges.filter((e) => e.sourceHandle !== 'no');
    expect(validateGraph(g).some((s) => s.includes('ramas Sí y No'))).toBe(true);
  });
  it('impone límites de nodos, esperas y reintentos', () => {
    expect(() => configSchema.parse({ delayMs: 6000 })).toThrow();
    expect(() => configSchema.parse({ retries: 4 })).toThrow();
    const g = mainGraph('file');
    g.nodes = Array.from({ length: 81 }, (_, i) => ({ ...g.nodes[0], id: String(i) }));
    expect(() => graphSchema.parse(g)).toThrow();
  });
});
describe('Transformaciones declarativas', () => {
  it('normaliza espacios y mayúsculas sin modificar entrada', () => {
    const source = { nombre: '  Nombre   Ficticio ', email: 'DEMO@EXAMPLE.INVALID' };
    const out = transform(
      source,
      configSchema.parse({
        transforms: [
          { field: 'nombre', op: 'trim' },
          { field: 'email', op: 'lower' },
        ],
      }),
    );
    expect(out).toEqual({ nombre: 'Nombre Ficticio', email: 'demo@example.invalid' });
    expect(source.nombre).toContain('  ');
  });
  it('convierte números, fechas y valores predeterminados', () => {
    expect(
      transform(
        { precio: '12,5', fecha: '2026-12-01', nombre: '' },
        configSchema.parse({
          transforms: [
            { field: 'precio', op: 'number' },
            { field: 'fecha', op: 'date' },
            { field: 'nombre', op: 'default', value: 'Sin nombre' },
          ],
        }),
      ),
    ).toEqual({ precio: 12.5, fecha: '2026-12-01', nombre: 'Sin nombre' });
  });
  it('rechaza números y fechas incompatibles', () => {
    for (const op of ['number', 'date'])
      expect(() =>
        transform({ x: 'incompatible' }, configSchema.parse({ transforms: [{ field: 'x', op }] })),
      ).toThrow();
  });
  it('filtra registros por condiciones explícitas', () => {
    expect(match({ x: 4 }, configSchema.parse({ field: 'x', operator: 'gt', value: '3' }))).toBe(
      true,
    );
    expect(
      match({ x: 'abc' }, configSchema.parse({ field: 'x', operator: 'contains', value: 'z' })),
    ).toBe(false);
  });
});
describe('Archivos y seguridad', () => {
  it('protege fórmulas en exportaciones', () => {
    for (const s of ['=SUM(A1)', '+test', '-10', '@cmd', '  =HYPERLINK()'])
      expect(safeCell(s)).toMatch(/^'/);
    expect(toCSV([{ x: 'a"b', y: '=1' }])).toContain('"a""b"');
  });
  it('bloquea HTTP fuera de la lista explícita', () => {
    for (const s of [
      'http://169.254.169.254/',
      'http://localhost:9000',
      'file:///etc/passwd',
      'https://user:pass@example.com',
    ])
      expect(() => allowedHttp(s, ['https://example.com'])).toThrow();
    expect(allowedHttp('https://example.com/api', ['https://example.com']).origin).toBe(
      'https://example.com',
    );
  });
  it('lee CSV y rechaza formatos, tamaños y columnas peligrosas', async () => {
    expect(await parseFile('demo.csv', Buffer.from('NIF,Nombre\nDEMO-1,Cliente'))).toEqual([
      { NIF: 'DEMO-1', Nombre: 'Cliente' },
    ]);
    await expect(parseFile('mal.exe', Buffer.from('x'))).rejects.toThrow();
    await expect(parseFile('grande.csv', Buffer.alloc(5 * 1024 * 1024 + 1))).rejects.toThrow();
    await expect(parseFile('mal.csv', Buffer.from('__proto__,x\npeligro,1'))).rejects.toThrow();
  });
});

describe('Regresiones de tipos y validación', () => {
  it('rechaza números vacíos, infinitos y booleanos', () => {
    for (const value of ['   ', '', false, true, null, 'Infinity'])
      expect(() =>
        transform({ x: value }, configSchema.parse({ transforms: [{ field: 'x', op: 'number' }] })),
      ).toThrow();
  });
  it('rechaza fechas ISO que no existen en el calendario', () => {
    expect(() =>
      transform(
        { x: '2026-02-31' },
        configSchema.parse({ transforms: [{ field: 'x', op: 'date' }] }),
      ),
    ).toThrow();
    expect(
      transform(
        { x: '2024-02-29' },
        configSchema.parse({ transforms: [{ field: 'x', op: 'date' }] }),
      ).x,
    ).toBe('2024-02-29');
  });
  it('rechaza columnas de destino repetidas antes de ejecutar', () => {
    const graph = mainGraph('file');
    graph.nodes.find((n) => n.id === 'update')!.data.config.mapping = {
      NIF: 'nif',
      Documento: 'nif',
    };
    expect(validateGraph(graph).some((e) => e.includes('repetidas'))).toBe(true);
  });
});
