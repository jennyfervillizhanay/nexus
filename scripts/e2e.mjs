import { mkdirSync, writeFileSync, rmSync, openSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { Client } from 'pg';
import { Queue } from 'bullmq';
process.loadEnvFile('.env');
const id = 'nexus_test_' + Date.now(),
  localDir = `.local/test-runs/${id}`,
  database = new URL(process.env.DATABASE_URL);
database.searchParams.set('schema', id);
mkdirSync(localDir, { recursive: true, mode: 0o700 });
writeFileSync(
  localDir + '/access.json',
  JSON.stringify({ email: 'admin@nexus.local', password: randomBytes(12).toString('base64url') }),
  { mode: 0o600 },
);
writeFileSync(localDir + '/key', randomBytes(32).toString('hex'), { mode: 0o600 });
const env = {
  ...process.env,
  DATABASE_URL: database.href,
  NEXUS_TEST_MODE: 'true',
  LOCAL_DIR: localDir,
  QUEUE_NAME: id,
  PORT: '8096',
  WEB_PORT: '5196',
  WEB_ORIGIN: 'http://127.0.0.1:5196',
  API_TARGET: 'http://127.0.0.1:8096',
};
const db = new Client({ connectionString: process.env.DATABASE_URL });
const children = [];
const run = (command, args) => {
  const result = spawnSync(command, args, { env, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${command} terminó con código ${result.status}`);
};
const launch = (name, args) => {
  const fd = openSync(localDir + '/' + name + '.log', 'a');
  const child = spawn(process.execPath, args, { env, stdio: ['ignore', fd, fd] });
  children.push(child);
  return child;
};
async function ready(url) {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      /* espera acotada */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('El servicio de prueba no ha arrancado: ' + url);
}
let exitCode = 0;
try {
  await db.connect();
  await db.query(`CREATE SCHEMA "${id}"`);
  run(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy']);
  run(process.execPath, ['dist/backend/src/seed.js']);
  if (!process.argv.includes('--captures')) {
    run(process.execPath, ['node_modules/vitest/vitest.mjs', 'run']);
  }
  if (!process.argv.includes('--integration-only')) {
    launch('api', ['dist/backend/src/main.js']);
    launch('worker', ['dist/worker/src/main.js']);
    launch('web', [
      'node_modules/vite/bin/vite.js',
      '--config',
      'frontend/vite.config.ts',
      '--host',
      '127.0.0.1',
    ]);
    await Promise.all([ready('http://127.0.0.1:8096/api/health'), ready(env.WEB_ORIGIN)]);
    if (process.argv.includes('--captures')) {
      run(process.execPath, ['scripts/captures.mjs']);
    } else {
      run(process.execPath, ['node_modules/@playwright/test/cli.js', 'test']);
    }
  }
} catch (error) {
  console.error(error.message);
  exitCode = 1;
} finally {
  for (const child of children) {
    child.kill('SIGTERM');
    await Promise.race([
      new Promise((r) => child.once('exit', r)),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
    if (child.exitCode === null) child.kill('SIGKILL');
  }
  try {
    const u = new URL(env.REDIS_URL);
    const queue = new Queue(id, {
      connection: { host: u.hostname, port: Number(u.port), maxRetriesPerRequest: 1 },
    });
    await queue.obliterate({ force: true });
    const redis = await queue.client;
    const schedulerKeys = await redis.keys(`${queue.toKey('*')}`);
    if (schedulerKeys.length) await redis.del(...schedulerKeys);
    await queue.close();
  } catch {
    console.error('No se pudo limpiar la cola temporal.');
    exitCode = 1;
  }
  try {
    await db.query(`DROP SCHEMA IF EXISTS "${id}" CASCADE`);
  } catch {
    console.error('No se pudo limpiar el esquema temporal.');
    exitCode = 1;
  }
  await db.end();
  for (const f of ['access.json', 'key']) rmSync(localDir + '/' + f, { force: true });
}
process.exitCode = exitCode;
