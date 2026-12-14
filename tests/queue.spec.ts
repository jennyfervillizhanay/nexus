import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { queue } from '../backend/src/queue';
const access = JSON.parse(
  readFileSync((process.env.LOCAL_DIR || '.local') + '/access.json', 'utf8'),
);
test('Programador y reintentos reales en la cola aislada', async ({ request }) => {
  expect(process.env.QUEUE_NAME).toMatch(/^nexus_test_/);
  expect(
    (
      await request.post('/api/auth/login', {
        data: access,
        headers: { Origin: process.env.WEB_ORIGIN! },
      })
    ).ok(),
  ).toBe(true);
  const me = await (await request.get('/api/auth/me')).json();
  const headers = { Origin: process.env.WEB_ORIGIN!, 'X-CSRF-Token': me.csrf };
  const scheduler = 'revision-scheduler';
  try {
    expect(
      (await request.patch('/api/workflows/informe', { headers, data: { status: 'activa' } })).ok(),
    ).toBe(true);
    await queue.upsertJobScheduler(
      scheduler,
      { every: 1000, limit: 1 },
      { name: 'scheduled', data: { workflowId: 'informe' } },
    );
    await expect
      .poll(
        async () => {
          const rows = await (await request.get('/api/executions')).json();
          return rows.find(
            (e: { workflowId: string; trigger: string }) =>
              e.workflowId === 'informe' && e.trigger === 'programado',
          )?.status;
        },
        { timeout: 15000 },
      )
      .toBe('completada');
    const source = await (await request.get('/api/workflows/clientes')).json();
    const created = await (
      await request.post('/api/workflows', {
        headers,
        data: { name: 'Fallo controlado de lectura' },
      })
    ).json();
    const graph = structuredClone(source.graph);
    graph.nodes.find(
      (n: { data: { kind: string } }) => n.data.kind === 'file',
    ).data.config.sourceId = 'archivo-inexistente-para-prueba';
    expect(
      (await request.patch('/api/workflows/' + created.id, { headers, data: { graph } })).ok(),
    ).toBe(true);
    const ex = await (
      await request.post('/api/workflows/' + created.id + '/run', {
        headers,
        data: { draft: true, idempotencyKey: 'retry-review' },
      })
    ).json();
    await expect
      .poll(async () => (await queue.getJob(ex.id))?.attemptsMade, { timeout: 20000 })
      .toBe(3);
    expect(await (await queue.getJob(ex.id))!.getState()).toBe('failed');
    const result = await (await request.get('/api/executions/' + ex.id)).json();
    expect(result.status).toBe('fallida');
    expect(result.inserted).toBe(0);
    expect(result.errors).not.toHaveLength(0);
  } finally {
    await queue.removeJobScheduler(scheduler);
    await queue.close();
  }
});
