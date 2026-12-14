import { defineConfig } from 'prisma/config';
import { existsSync, readFileSync } from 'node:fs';
const url =
  process.env.DATABASE_URL ||
  (existsSync('.env')
    ? readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1]
    : 'postgresql://nexus:unused@127.0.0.1:5465/nexus');
export default defineConfig({
  schema: 'backend/prisma/schema.prisma',
  migrations: { path: 'backend/prisma/migrations' },
  datasource: { url },
});
