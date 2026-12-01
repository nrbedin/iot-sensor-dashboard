import { EventBus } from './events.js';
import type { PrismaClient } from './infra/database.js';
import { AlertRepository } from './modules/alerts/alerts.repository.js';
import { AlertService } from './modules/alerts/alerts.service.js';
import { PrismaReadingRepository } from './modules/readings/readings.repository.js';

/** Everything the data routes and the ingestion need, wired once. */
export interface Services {
  bus: EventBus;
  readings: PrismaReadingRepository;
  alertRepository: AlertRepository;
  alerts: AlertService;
}

export async function createServices(
  prisma: PrismaClient,
  bus = new EventBus(),
): Promise<Services> {
  const alertRepository = new AlertRepository(prisma);
  const alerts = new AlertService(alertRepository, bus);
  await alerts.init();
  return { bus, readings: new PrismaReadingRepository(prisma), alertRepository, alerts };
}
