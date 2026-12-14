import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
for (const name of ['api', 'worker', 'web']) {
  const f = `.local/${name}.pid`;
  if (!existsSync(f)) continue;
  const pid = Number(readFileSync(f, 'utf8'));
  const cmd = spawnSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }).stdout;
  if (
    [
      'dist/backend/src/main.js',
      'dist/worker/src/main.js',
      'scripts/web.mjs',
      'frontend/vite.config.ts',
    ].some((value) => cmd.includes(value))
  ) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      /* ya finalizado */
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
  unlinkSync(f);
}
