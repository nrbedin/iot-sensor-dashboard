import { readingTopic, type Reading } from '@iot/shared';

/** The part of an MQTT client the publisher needs (matches `mqtt`'s `MqttClient`). */
export interface MqttPublisher {
  publishAsync(topic: string, message: string, options: { qos: 0 | 1 | 2 }): Promise<unknown>;
}

/** Publishes each reading as JSON to `sensors/{deviceId}/{kind}` with QoS 1. */
export async function publishReadings(
  client: MqttPublisher,
  readings: readonly Reading[],
): Promise<void> {
  await Promise.all(
    readings.map((reading) =>
      client.publishAsync(readingTopic(reading.deviceId, reading.kind), JSON.stringify(reading), {
        qos: 1,
      }),
    ),
  );
}
