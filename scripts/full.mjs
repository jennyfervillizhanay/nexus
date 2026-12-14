import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
if (!existsSync('.env') || !existsSync('.local/key') || !existsSync('.local/access.json')) {
  const setup = spawnSync('npm', ['run', 'setup'], { stdio: 'inherit' });
  if (setup.status) process.exit(setup.status);
}
await import('./native-stop.mjs');
const result = spawnSync(
  'docker',
  ['compose', '--profile', 'full', 'up', '-d', '--build', '--wait'],
  { stdio: 'inherit' },
);
process.exitCode = result.status || 0;
