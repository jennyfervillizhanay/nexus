import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
export const databaseSchema =
  new URL(process.env.DATABASE_URL || 'postgresql://localhost/nexus').searchParams.get('schema') ||
  'public';
export const db = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString: process.env.DATABASE_URL },
    {
      schema: databaseSchema,
    },
  ),
});
export const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
