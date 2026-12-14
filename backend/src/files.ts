import { unzipSync, strFromU8 } from 'fflate';
import { parse } from 'csv-parse/sync';
import type { Row } from '../../packages/shared/src/graph';
export async function parseFile(name: string, buffer: Buffer): Promise<Row[]> {
  if (buffer.length > 5 * 1024 * 1024) throw new Error('El archivo supera 5 MB.');
  let rows: Row[] = [];
  if (/\.csv$/i.test(name)) {
    rows = parse(buffer.toString('utf8').replace(/^\uFEFF/, ''), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      max_record_size: 20000,
    }) as Row[];
  } else if (/\.xlsx$/i.test(name)) {
    let expanded = 0;
    const archive = unzipSync(buffer, {
      filter: (entry) => {
        expanded += entry.originalSize;
        if (expanded > 20 * 1024 * 1024 || entry.originalSize > 10 * 1024 * 1024)
          throw new Error('El libro expandido supera el límite permitido.');
        if (entry.name.includes('..') || entry.name.startsWith('/'))
          throw new Error('Ruta interna no válida.');
        return /xl\/worksheets\/.*\.xml$/.test(entry.name);
      },
    });
    for (const entry of Object.values(archive))
      if (/<f(?:\s|>)/.test(strFromU8(entry)))
        throw new Error('No se permiten fórmulas en la entrada.');
    const { readSheet } = await import('read-excel-file/node');
    const sheet = await readSheet(buffer);
    if (!sheet.length) throw new Error('El libro no contiene registros.');
    const headers = sheet[0].map((v) => String(v ?? '').trim());
    if (headers.length > 50) throw new Error('Máximo 50 columnas.');
    if (new Set(headers).size !== headers.length)
      throw new Error('No se permiten columnas duplicadas.');
    rows = sheet.slice(1).map(
      (row) =>
        Object.fromEntries(
          headers.map((h, i) => {
            const v = row[i];
            return [
              h,
              v instanceof Date
                ? v.toISOString().slice(0, 10)
                : v === undefined
                  ? null
                  : typeof v === 'string' ||
                      typeof v === 'number' ||
                      typeof v === 'boolean' ||
                      v === null
                    ? v
                    : String(v),
            ];
          }),
        ) as Row,
    );
  } else throw new Error('Formato no admitido. Utiliza CSV o XLSX.');
  if (!rows.length || rows.length > 5000)
    throw new Error('El archivo debe contener entre 1 y 5000 registros.');
  const columns = Object.keys(rows[0]);
  if (
    columns.length > 50 ||
    columns.some(
      (c) => !c || c.length > 80 || ['__proto__', 'constructor', 'prototype'].includes(c),
    )
  )
    throw new Error('Columnas no válidas.');
  if (rows.some((r) => Object.values(r).some((v) => String(v).length > 2000)))
    throw new Error('Una celda supera 2000 caracteres.');
  return rows;
}
