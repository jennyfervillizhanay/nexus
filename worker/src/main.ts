import 'reflect-metadata';
import { Worker } from 'bullmq';
import { db, json } from '../../backend/src/db';
import { queue, queueName, redis } from '../../backend/src/queue';
import { execute } from './engine';
const worker = new Worker(
  queueName,
  async (job) => {
    let executionId = job.data.executionId as string | undefined;
    if (!executionId) {
      const workflow = await db.workflow.findUnique({ where: { id: job.data.workflowId } });
      if (!workflow || workflow.status !== 'activa') return;
      const version = await db.version.findUnique({
        where: { workflowId_number: { workflowId: workflow.id, number: workflow.activeVersion } },
      });
      if (!version) return;
      const jobKey = `schedule:${job.id}`;
      const ex = await db.execution.upsert({
        where: { jobKey },
        create: {
          workspaceId: workflow.workspaceId,
          workflowId: workflow.id,
          name: workflow.name,
          graph: json(version.graph),
          version: version.number,
          trigger: 'programado',
          actor: 'Programador',
          jobKey,
        },
        update: {},
      });
      executionId = ex.id;
    }
    await execute(executionId);
  },
  { connection: redis, concurrency: 1, lockDuration: 30000 },
);
worker.on('failed', (job) => console.error('Trabajo fallido', job?.id));
worker.on('error', () => console.error('El worker no puede conectar con la cola.'));
async function recover() {
  const pending = await db.execution.findMany({
    where: { status: 'pendiente' },
    take: 100,
    orderBy: { createdAt: 'asc' },
  });
  for (const ex of pending) await queue.add('execute', { executionId: ex.id }, { jobId: ex.id });
}
recover().catch(() => console.error('No se pudieron recuperar los trabajos pendientes.'));
const heartbeat = setInterval(() => {
  void queue.client
    .then((client) => client.set(queue.toKey('worker-heartbeat'), Date.now(), { EX: 30 }))
    .catch(() => {});
}, 10000);
console.log('Nexus worker preparado · concurrencia 1');
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, async () => {
    clearInterval(heartbeat);
    await worker.close();
    await queue.close();
    await db.$disconnect();
    process.exit(0);
  });
