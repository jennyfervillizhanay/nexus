import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
for (const name of ['web', 'api', 'worker']) {
  const f = `.local/${name}.pid`;
  if (existsSync(f)) {
    const pid = Number(readFileSync(f, 'utf8'));
    const result = spawnSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' });
    if (
      result.stdout.includes('nexus') ||
      result.stdout.includes('dist/backend/src/main.js') ||
      result.stdout.includes('dist/worker/src/main.js') ||
      result.stdout.includes('frontend/vite.config.ts') ||
      result.stdout.includes('scripts/web.mjs')
    )
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        /* ya finalizado */
      }
    unlinkSync(f);
  }
}
spawnSync('docker', ['compose', '--profile', 'full', 'stop'], { stdio: 'inherit' });
