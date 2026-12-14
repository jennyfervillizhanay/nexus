import { parseFile } from '../../backend/src/files';
import { db, json, databaseSchema } from '../../backend/src/db';
import { Prisma } from '@prisma/client';
import {
  graphSchema,
  numeric,
  isISODate,
  validateGraph,
  topological,
  transform,
  match,
  type Row,
  type Config,
  type Step,
} from '../../packages/shared/src/graph';
type Output = { rows: Row[]; yes?: Row[]; no?: Row[] };
export class Cancelled extends Error {}
export async function execute(id: string) {
  const execution = await db.execution.findUniqueOrThrow({ where: { id } });
  if (['completada', 'incidencias', 'cancelada'].includes(execution.status)) return;
  const parsed = graphSchema.safeParse(execution.graph);
  const validation = parsed.success
    ? validateGraph(parsed.data)
    : ['Configuración de flujo no válida.'];
  if (!parsed.success || validation.length) {
    await db.execution.update({
      where: { id },
      data: {
        status: 'fallida',
        errors: json(validation.map((message) => ({ node: 'motor', row: 0, field: '', message }))),
        finishedAt: new Date(),
      },
    });
    throw new Error(validation.join(' '));
  }
  const graph = parsed.data;
  const outputs = new Map<string, Output>(),
    errors: { node: string; row: number; field: string; message: string }[] = [];
  let processed = 0,
    inserted = 0,
    updated = 0,
    rejected = 0;
  const start = Date.now();
  const check = async () => {
    if (Date.now() - start > 120000) throw new Error('Límite de ejecución: 120 segundos.');
    if (
      (await db.execution.findUniqueOrThrow({ where: { id }, select: { cancelRequested: true } }))
        .cancelRequested
    )
      throw new Cancelled('Cancelación solicitada');
  };
  await db.execution.update({
    where: { id },
    data: { status: 'ejecutando', startedAt: execution.startedAt || new Date(), finishedAt: null },
  });
  let result: Row[] = [];
  try {
    for (const node of topological(graph)) {
      await check();
      const checkpointId = `${id}:${node.id}:checkpoint`;
      const checkpoint = await db.receipt.findUnique({ where: { id: checkpointId } });
      if (checkpoint) {
        const prior = checkpoint.result as unknown as {
          out: Output;
          processed: number;
          inserted: number;
          updated: number;
          rejected: number;
          errors: typeof errors;
          result: Row[];
        };
        outputs.set(node.id, prior.out);
        processed = prior.processed;
        inserted = prior.inserted;
        updated = prior.updated;
        rejected = prior.rejected;
        errors.splice(0, errors.length, ...prior.errors);
        result = prior.result;
        continue;
      }
      const t = Date.now(),
        { kind, config: c } = node.data;
      const incoming = graph.edges.filter((e) => e.target === node.id);
      let rows = incoming.flatMap((e) => {
        const out = outputs.get(e.source);
        return e.sourceHandle === 'yes'
          ? out?.yes || []
          : e.sourceHandle === 'no'
            ? out?.no || []
            : out?.rows || [];
      });
      // Merges deduplicate records arriving from parallel paths.
      if (incoming.length > 1)
        rows = [...new Map(rows.map((r) => [JSON.stringify(r), r])).values()];
      let out: Output = { rows },
        message = 'Paso completado',
        attempt = 0;
      const run = async () => {
        if (['manual', 'schedule'].includes(kind)) out = { rows: [{}] };
        else if (['file', 'csv', 'excel'].includes(kind)) {
          const source = await db.sourceFile.findFirst({
            where: { id: c.sourceId, workspaceId: execution.workspaceId },
          });
          if (!source) throw new Error('Archivo de origen no disponible en este espacio.');
          let sourceRows = source.content
            ? await parseFile(source.name, Buffer.from(source.content))
            : (source.rows as Row[]);
          const wf = await db.workflow.findUniqueOrThrow({ where: { id: execution.workflowId } });
          if (c.incrementalField && wf.cursor)
            sourceRows = sourceRows.filter(
              (r) => String(r[c.incrementalField!] ?? '') > wf.cursor!,
            );
          processed = sourceRows.length;
          out = { rows: sourceRows };
        } else if (kind === 'read') {
          const records = await db.dataRecord.findMany({
            where: { workspaceId: execution.workspaceId, table: c.table },
            take: 5000,
            orderBy: { key: 'asc' },
          });
          out = { rows: records.map((r) => r.data as Row) };
          processed = out.rows.length;
        } else if (kind === 'validate' || kind === 'transform') {
          const seen = new Set<string>();
          const valid: Row[] = [];
          for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            try {
              if (kind === 'validate') {
                for (const field of c.required)
                  if (
                    row[field] === null ||
                    row[field] === undefined ||
                    String(row[field]).trim() === ''
                  )
                    throw new Error(`Campo obligatorio: ${field}`);
                for (const [field, value] of Object.entries(row))
                  if (
                    field.toLowerCase() === 'email' &&
                    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))
                  )
                    throw new Error(`Correo inválido: ${field}`);
                const key = String(row[c.key] ?? row.NIF ?? '');
                if (key && seen.has(key)) throw new Error(`Clave duplicada: ${c.key}`);
                if (key) seen.add(key);
                valid.push(transform(row, c));
              } else valid.push(transform(row, c));
            } catch (error) {
              rejected++;
              errors.push({
                node: node.id,
                row: i + 2,
                field:
                  kind === 'validate'
                    ? c.required.join(', ')
                    : c.transforms.map((t) => t.field).join(', '),
                message: (error as Error).message,
              });
            }
          }
          out = { rows: valid };
          message = `${valid.length} registros válidos`;
        } else if (kind === 'condition') {
          const yes: Row[] = [],
            no: Row[] = [];
          if (c.operator === 'exists') {
            const keys = rows.map((r) => String(r[c.field] ?? ''));
            const records = await db.dataRecord.findMany({
              where: { workspaceId: execution.workspaceId, table: c.table, key: { in: keys } },
            });
            const existing = new Set(records.map((r) => r.key));
            rows.forEach((r) => (existing.has(String(r[c.field] ?? '')) ? yes : no).push(r));
          } else rows.forEach((r) => (match(r, c) ? yes : no).push(r));
          out = { rows, yes, no };
          message = `${yes.length} en Sí · ${no.length} en No`;
        } else if (kind === 'filter') out = { rows: rows.filter((r) => match(r, c)) };
        else if (['insert', 'update', 'upsert'].includes(kind)) {
          const write = await writeRecords(id, execution.workspaceId, node, rows, c, check);
          inserted += write.inserted;
          updated += write.updated;
          out = { rows: write.rows };
          message = `${write.inserted} insertados · ${write.updated} actualizados`;
        } else if (kind === 'delay') {
          await new Promise((r) => setTimeout(r, c.delayMs));
          await check();
        } else if (kind === 'notify' && rows.length) {
          const receipt = `${id}:${node.id}:notification`;
          await db.$transaction(async (tx) => {
            if (await tx.receipt.findUnique({ where: { id: receipt } })) return;
            await tx.notification.create({
              data: {
                workspaceId: execution.workspaceId,
                message: `${c.message} · ${rows.length} registros`,
              },
            });
            await tx.receipt.create({ data: { id: receipt, executionId: id, result: {} } });
          });
        } else if (kind === 'export' || kind === 'end') result = rows;
      };
      while (true) {
        try {
          await run();
          break;
        } catch (error) {
          if (error instanceof Cancelled || attempt >= c.retries) {
            await db.nodeLog.create({
              data: {
                executionId: id,
                nodeId: node.id,
                name: node.data.label,
                status: error instanceof Cancelled ? 'cancelada' : 'fallida',
                count: rows.length,
                duration: Date.now() - t,
                attempt: attempt + 1,
                message: (error as Error).message.slice(0, 200),
              },
            });
            throw error;
          }
          attempt++;
          await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
          await check();
        }
      }
      outputs.set(node.id, out);
      await db.$transaction(async (tx) => {
        await tx.nodeLog.create({
          data: {
            executionId: id,
            nodeId: node.id,
            name: node.data.label,
            status: out.rows.length || !incoming.length ? 'completada' : 'omitida',
            count: out.rows.length,
            duration: Date.now() - t,
            attempt: attempt + 1,
            message,
          },
        });
        await tx.receipt.create({
          data: {
            id: checkpointId,
            executionId: id,
            result: json({ out, processed, inserted, updated, rejected, errors, result }),
          },
        });
      });
    }
    await check();
    await db.$transaction(async (tx) => {
      await tx.execution.update({
        where: { id },
        data: {
          status: rejected ? 'incidencias' : 'completada',
          processed,
          inserted,
          updated,
          rejected,
          errors: json(errors),
          result: json(result),
          finishedAt: new Date(),
        },
      });
      const source = graph.nodes.find((n) => n.data.config.incrementalField);
      if (source) {
        const field = source.data.config.incrementalField!;
        const values = (outputs.get(source.id)?.rows || [])
          .map((r) => String(r[field] ?? ''))
          .sort();
        if (values.length && !rejected)
          await tx.workflow.update({
            where: { id: execution.workflowId },
            data: { cursor: values[values.length - 1] },
          });
      }
    });
  } catch (error) {
    const cancelled = error instanceof Cancelled;
    // Los lotes confirmados siguen existiendo aunque falle un lote posterior.
    const [totals] = await db.$queryRaw<
      { inserted: bigint; updated: bigint }[]
    >`SELECT COALESCE(SUM((result->>'inserted')::bigint),0)::bigint AS inserted, COALESCE(SUM((result->>'updated')::bigint),0)::bigint AS updated FROM ${Prisma.raw('"' + databaseSchema.replace(/"/g, '""') + '"."Receipt"')} WHERE "executionId"=${id} AND id ~ ':[0-9]+$'`;
    inserted = Number(totals.inserted);
    updated = Number(totals.updated);
    await db.execution.update({
      where: { id },
      data: {
        status: cancelled ? 'cancelada' : 'fallida',
        processed,
        inserted,
        updated,
        rejected,
        errors: json([
          ...errors,
          {
            node: 'motor',
            row: 0,
            field: '',
            message: cancelled ? 'Ejecución cancelada' : (error as Error).message.slice(0, 300),
          },
        ]),
        finishedAt: new Date(),
      },
    });
    if (!cancelled) throw error;
  }
}
async function writeRecords(
  executionId: string,
  workspaceId: string,
  node: Step,
  rows: Row[],
  c: Config,
  check: () => Promise<void>,
) {
  let inserted = 0,
    updated = 0;
  const output: Row[] = [];
  for (let offset = 0; offset < rows.length; offset += 100) {
    await check();
    const receipt = `${executionId}:${node.id}:${offset}`;
    const batch = await db.$transaction(
      async (tx) => {
        const prior = await tx.receipt.findUnique({ where: { id: receipt } });
        if (prior)
          return prior.result as unknown as { inserted: number; updated: number; rows: Row[] };
        let added = 0,
          changed = 0;
        const mapped: Row[] = [];
        for (const source of rows.slice(offset, offset + 100)) {
          const data: Row = {};
          for (const [from, to] of Object.entries(c.mapping)) {
            data[to] = source[from] ?? null;
          }
          const key = String(data[c.key] ?? '').trim();
          if (!key) throw new Error(`Clave obligatoria sin valor: ${c.key}`);
          const allowed =
            c.table === 'clientes'
              ? ['nif', 'nombre', 'apellidos', 'email', 'telefono', 'fecha_alta']
              : ['sku', 'nombre', 'cantidad', 'precio', 'modificado'];
          if (Object.keys(data).some((k) => !allowed.includes(k)))
            throw new Error('El mapeo contiene columnas no autorizadas.');
          if (c.table === 'inventario')
            for (const field of ['cantidad', 'precio'])
              if (field in data) {
                let value: number;
                try {
                  value = numeric(data[field]);
                } catch {
                  throw new Error(`Tipo incompatible: ${field}`);
                }
                data[field] = value;
              }
          if (data.fecha_alta && !isISODate(data.fecha_alta))
            throw new Error('Tipo incompatible: fecha_alta debe ser AAAA-MM-DD');
          const where = { workspaceId_table_key: { workspaceId, table: c.table, key } },
            existing = await tx.dataRecord.findUnique({ where });
          if (node.data.kind === 'insert' && existing)
            throw new Error('Clave ya existente en el destino.');
          if (node.data.kind === 'update' && !existing)
            throw new Error('No existe la clave que se desea actualizar.');
          await tx.dataRecord.upsert({
            where,
            create: { workspaceId, table: c.table, key, data: json(data) },
            update: { data: json({ ...(existing?.data as Row), ...data }) },
          });
          if (existing) changed++;
          else added++;
          mapped.push(data);
        }
        const value = { inserted: added, updated: changed, rows: mapped };
        await tx.receipt.create({ data: { id: receipt, executionId, result: json(value) } });
        return value;
      },
      { timeout: 20000 },
    );
    inserted += batch.inserted;
    updated += batch.updated;
    output.push(...batch.rows);
  }
  return { inserted, updated, rows: output };
}
