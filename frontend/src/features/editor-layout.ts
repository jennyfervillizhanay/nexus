import { validateGraph, type Graph, type Step } from '../../../packages/shared/src/graph';

export const STEP_WIDTH = 400;
export const STEP_HEIGHT = 96;

/** Sólo calcula una distribución solicitada por el usuario; no modifica el grafo ni sus datos. */
export function arrangeSteps(graph: Graph): Step[] {
  const degree = new Map(graph.nodes.map((n) => [n.id, 0]));
  const rank = new Map(graph.nodes.map((n) => [n.id, 0]));
  graph.edges.forEach((e) => degree.set(e.target, (degree.get(e.target) || 0) + 1));
  const queue = graph.nodes.filter((n) => degree.get(n.id) === 0).map((n) => n.id),
    visited = new Set<string>();
  while (queue.length) {
    const id = queue.shift()!;
    visited.add(id);
    for (const e of graph.edges.filter((e) => e.source === id)) {
      rank.set(e.target, Math.max(rank.get(e.target) || 0, (rank.get(id) || 0) + 1));
      degree.set(e.target, degree.get(e.target)! - 1);
      if (degree.get(e.target) === 0) queue.push(e.target);
    }
  }
  let last = Math.max(0, ...rank.values());
  for (const n of graph.nodes) if (!visited.has(n.id)) rank.set(n.id, ++last);
  const rows = new Map<number, Step[]>();
  for (const n of graph.nodes) {
    const level = rank.get(n.id)!;
    rows.set(level, [...(rows.get(level) || []), n]);
  }
  return graph.nodes.map((n) => {
    const level = rank.get(n.id)!,
      row = rows.get(level)!,
      index = row.findIndex((item) => item.id === n.id);
    return {
      ...n,
      position: {
        x: 330 + (index - (row.length - 1) / 2) * (STEP_WIDTH + 100),
        y: 24 + level * 140,
      },
    };
  });
}

/** El arranque se centra en el disparador y sus primeros pasos, no en nodos sueltos del borrador. */
export function initialFocus(graph: Graph): { id: string }[] {
  const start =
    graph.nodes.find((n) => n.id === 'start') ||
    graph.nodes.find((n) => ['file', 'manual', 'schedule'].includes(n.data.kind)) ||
    graph.nodes[0];
  if (!start) return [];
  if (graph.nodes.length <= 10 && validateGraph(graph).length === 0)
    return graph.nodes.map((n) => ({ id: n.id }));
  const queue = [{ id: start.id, depth: 0 }],
    seen = new Set<string>(),
    result: { id: string }[] = [];
  while (queue.length) {
    const next = queue.shift()!;
    if (seen.has(next.id)) continue;
    seen.add(next.id);
    result.push({ id: next.id });
    if (next.depth < 3)
      for (const edge of graph.edges.filter((e) => e.source === next.id))
        queue.push({ id: edge.target, depth: next.depth + 1 });
  }
  return result;
}
