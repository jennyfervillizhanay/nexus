import { existsSync, readFileSync, writeFileSync, openSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
for (const [name, args] of [
  ['api', ['--env-file=.env', 'dist/backend/src/main.js']],
  ['worker', ['--env-file=.env', 'dist/worker/src/main.js']],
  ['web', ['--env-file=.env', 'scripts/web.mjs']],
]) {
  const file = `.local/${name}.pid`;
  if (existsSync(file)) {
    const pid = Number(readFileSync(file, 'utf8'));
    const old = spawnSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }).stdout;
    if (
      old.includes('dist/backend/src/main.js') ||
      old.includes('dist/worker/src/main.js') ||
      old.includes('frontend/vite.config.ts') ||
      old.includes('scripts/web.mjs')
    ) {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        /* finalizado */
      }
      for (let i = 0; i < 30; i++) {
        try {
          process.kill(pid, 0);
        } catch {
          break;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
    }
  }
  const fd = openSync(`.local/${name}.log`, 'a');
  const child = spawn(process.execPath, args, { detached: true, stdio: ['ignore', fd, fd] });
  child.unref();
  writeFileSync(file, String(child.pid), { mode: 0o600 });
}
console.log('Procesos Nexus reiniciados. Interfaz de producción: http://127.0.0.1:5195');
