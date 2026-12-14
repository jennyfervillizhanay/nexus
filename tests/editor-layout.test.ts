import { describe, it, expect } from 'vitest';
import { arrangeSteps, initialFocus, STEP_WIDTH } from '../frontend/src/features/editor-layout';
import { mainGraph } from '../packages/shared/src/graph';
import { equal } from '../backend/src/security';
describe('Disposición legible del editor', () => {
  it('conserva nodos, conexiones y configuración al distribuir las filas', () => {
    const graph = mainGraph('file'),
      before = structuredClone(graph);
    const nodes = arrangeSteps(graph);
    expect(graph).toEqual(before);
    expect(nodes.map((n) => n.data)).toEqual(graph.nodes.map((n) => n.data));
    for (const edge of graph.edges)
      expect(nodes.find((n) => n.id === edge.source)!.position.y).toBeLessThan(
        nodes.find((n) => n.id === edge.target)!.position.y,
      );
  });
  it('separa las ramas para que sus tarjetas no se solapen', () => {
    const nodes = arrangeSteps(mainGraph('file'));
    const update = nodes.find((n) => n.id === 'update')!,
      insert = nodes.find((n) => n.id === 'insert')!;
    expect(insert.position.y).toBe(update.position.y);
    expect(insert.position.x - update.position.x).toBeGreaterThan(STEP_WIDTH);
  });
  it('no centra la vista inicial en nodos aislados de un borrador grande', () => {
    const graph = mainGraph('file');
    for (let i = 0; i < 12; i++)
      graph.nodes.push({
        ...structuredClone(graph.nodes[1]),
        id: 'orphan-' + i,
        position: { x: 8000, y: 8000 + i * 120 },
      });
    const focus = initialFocus(graph);
    expect(focus.some((n) => n.id === 'start')).toBe(true);
    expect(focus.some((n) => n.id.startsWith('orphan'))).toBe(false);
  });
  it('compara tokens malformados sin lanzar errores por longitudes UTF-8', () => {
    expect(equal('a'.repeat(64), 'é'.repeat(64))).toBe(false);
    expect(equal('abc', 'abc')).toBe(true);
    expect(equal('abc', 'abd')).toBe(false);
  });
});
