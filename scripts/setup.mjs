import { existsSync, mkdirSync, writeFileSync, readFileSync, chmodSync, openSync } from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';
import { spawnSync, spawn } from 'node:child_process';
import net from 'node:net';
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
};
if (Number(process.versions.node.split('.')[0]) !== 24) throw new Error('Utiliza Node.js 24 LTS.');
run('docker', ['info', '--format', '{{.ServerVersion}}']);
mkdirSync('.local', { recursive: true, mode: 0o700 });
chmodSync('.local', 0o700);
if (!existsSync('.local/access.json')) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@%';
  const password = Array.from({ length: 14 }, () => alphabet[randomInt(alphabet.length)]).join('');
  writeFileSync(
    '.local/access.json',
    JSON.stringify({ email: 'admin@nexus.local', password }, null, 2),
    { mode: 0o600 },
  );
}
if (!existsSync('.local/key'))
  writeFileSync('.local/key', randomBytes(32).toString('hex'), { mode: 0o600 });
if (!existsSync('.env')) {
  const secret = randomBytes(24).toString('hex');
  writeFileSync(
    '.env',
    `DATABASE_URL=postgresql://nexus:${secret}@127.0.0.1:5465/nexus?schema=public\nPOSTGRES_PASSWORD=${secret}\nREDIS_URL=redis://127.0.0.1:6395\nPORT=8095\nWEB_ORIGIN=http://127.0.0.1:5195\nQUEUE_NAME=nexus-jobs\nLOCAL_DIR=.local\n`,
    { mode: 0o600 },
  );
}
let configuration = readFileSync('.env', 'utf8');
for (const [name, value] of [
  ['LOCAL_UID', process.getuid()],
  ['LOCAL_GID', process.getgid()],
])
  if (!configuration.includes(name + '=')) configuration += `${name}=${value}\n`;
writeFileSync('.env', configuration, { mode: 0o600 });
for (const f of ['.env', '.local/access.json', '.local/key']) chmodSync(f, 0o600);
run('docker', ['compose', 'up', '-d', '--wait', 'db', 'redis']);
run('npm', ['run', 'build']);
run('npm', ['run', 'migrate']);
run('npm', ['run', 'seed']);
for (const [name, port, command, args] of [
  ['api', 8095, process.execPath, ['--env-file=.env', 'dist/backend/src/main.js']],
  ['worker', 0, process.execPath, ['--env-file=.env', 'dist/worker/src/main.js']],
  ['web', 5195, process.execPath, ['--env-file=.env', 'scripts/web.mjs']],
]) {
  const pidFile = `.local/${name}.pid`;
  if (existsSync(pidFile)) {
    try {
      process.kill(Number(readFileSync(pidFile, 'utf8')), 0);
      console.log(`${name}: ya iniciado`);
      continue;
    } catch {
      /* proceso anterior finalizado */
    }
  }
  if (port) {
    await new Promise((resolve, reject) => {
      const server = net.createServer();
      server.once('error', () =>
        reject(new Error(`Puerto ${port} ocupado. No se ha detenido ningún servicio.`)),
      );
      server.listen(port, '127.0.0.1', () => server.close(resolve));
    });
  }
  const fd = openSync(`.local/${name}.log`, 'a');
  const child = spawn(command, args, { detached: true, stdio: ['ignore', fd, fd] });
  child.unref();
  writeFileSync(pidFile, String(child.pid), { mode: 0o600 });
}
console.log('Nexus: http://127.0.0.1:5195 · Credenciales privadas: .local/access.json');
