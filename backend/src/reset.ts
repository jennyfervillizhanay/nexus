import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import argon2 from 'argon2';
import { db } from './db';
async function reset() {
  const access = JSON.parse(
    readFileSync(resolve(process.env.LOCAL_DIR || '.local', 'access.json'), 'utf8'),
  ) as { email: string; password: string };
  const u = await db.user.update({
    where: { email: access.email },
    data: { password: await argon2.hash(access.password, { type: argon2.argon2id }) },
  });
  await db.session.deleteMany({ where: { userId: u.id } });
  await db.$disconnect();
}
reset().catch(() => {
  console.error('No se pudo restablecer el acceso.');
  process.exit(1);
});
