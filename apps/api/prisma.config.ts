import { defineConfig } from 'prisma/config';

// Defaults to the local database started by `npm run db`.
const LOCAL_DATABASE_URL = 'postgresql://iot:iot@localhost:54329/iot';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL },
});
