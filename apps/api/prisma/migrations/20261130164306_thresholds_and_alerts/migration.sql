-- CreateEnum
CREATE TYPE "AlertLevel" AS ENUM ('below', 'above');

-- CreateTable
CREATE TABLE "thresholds" (
    "kind" "SensorKind" NOT NULL,
    "min" DOUBLE PRECISION,
    "max" DOUBLE PRECISION,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "thresholds_pkey" PRIMARY KEY ("kind")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" BIGSERIAL NOT NULL,
    "device_id" TEXT NOT NULL,
    "kind" "SensorKind" NOT NULL,
    "level" "AlertLevel" NOT NULL,
    "limit_value" DOUBLE PRECISION NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "alerts_started_at_idx" ON "alerts"("started_at");

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- At most one open alert per device and kind.
CREATE UNIQUE INDEX "alerts_one_open_per_sensor" ON "alerts"("device_id", "kind") WHERE "ended_at" IS NULL;

-- Default thresholds for the simulated site; change them with PUT /v1/thresholds/{kind}.
INSERT INTO "thresholds" ("kind", "min", "max") VALUES
  ('temperature', 10, 30),
  ('humidity', 30, 80),
  ('door', NULL, 0);
