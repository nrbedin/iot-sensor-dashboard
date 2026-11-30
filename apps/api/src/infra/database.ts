import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import type { HealthCheck } from '../modules/health/health.service.js';

export type { PrismaClient };

export function createPrismaClient(databaseUrl: string): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: databaseUrl,
    // The adapter sends dates without an offset; PostgreSQL reads those in the
    // session time zone. Pinning the session to UTC stores the right instant
    // whatever the server's default zone is.
    options: '-c timezone=UTC',
  });
  return new PrismaClient({ adapter });
}

export function databaseHealthCheck(prisma: PrismaClient): HealthCheck {
  return {
    name: 'database',
    check: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
  };
}
