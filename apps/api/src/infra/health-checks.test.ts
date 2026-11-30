import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../../../../test/database.js';
import { createPrismaClient, databaseHealthCheck } from './database.js';
import { mqttHealthCheck } from './mqtt.js';

describe('databaseHealthCheck', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });

  afterAll(async () => {
    await db.drop();
  });

  it('passes when the database answers', async () => {
    const prisma = createPrismaClient(db.url);
    try {
      await expect(databaseHealthCheck(prisma).check()).resolves.toBeUndefined();
    } finally {
      await prisma.$disconnect();
    }
  });

  it('fails when the database is unreachable', async () => {
    const prisma = createPrismaClient('postgresql://nobody:x@127.0.0.1:1/none');
    try {
      await expect(databaseHealthCheck(prisma).check()).rejects.toThrow();
    } finally {
      await prisma.$disconnect();
    }
  });
});

describe('mqttHealthCheck', () => {
  it('passes while connected', async () => {
    await expect(mqttHealthCheck({ connected: true }).check()).resolves.toBeUndefined();
  });

  it('fails while disconnected', async () => {
    await expect(mqttHealthCheck({ connected: false }).check()).rejects.toThrow(
      'not connected to the broker',
    );
  });
});
