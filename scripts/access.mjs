import { readFileSync, writeFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { spawnSync } from 'node:child_process';
if (process.argv.includes('--reset')) {
  const access = JSON.parse(readFileSync('.local/access.json', 'utf8'));
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@%';
  access.password = Array.from({ length: 14 }, () => alphabet[randomInt(alphabet.length)]).join('');
  writeFileSync('.local/access.json', JSON.stringify(access, null, 2), { mode: 0o600 });
  const result = spawnSync(process.execPath, ['--env-file=.env', 'dist/backend/src/reset.js'], {
    stdio: 'inherit',
  });
  if (result.status) process.exit(result.status);
  console.log('Contraseña restablecida. Consulta .local/access.json.');
} else
  console.log(
    'Abre el archivo privado .local/access.json para consultar el acceso local. Para restablecerlo: npm run access -- --reset',
  );
