/**
 * Drops `undefined` values, so optional filters can be passed to Prisma under
 * `exactOptionalPropertyTypes` (which rejects explicit `undefined`).
 */
export function definedOnly<T extends object>(
  value: T,
): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}
