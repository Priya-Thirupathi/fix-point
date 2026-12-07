// Read helpers the pages use to check URL parameters against the database.
import { listServices, listSlots, type PublicSlot } from './availability'
import { SERVICE_IDS } from './schema'

export type ServiceRow = Awaited<ReturnType<typeof listServices>>[number]

export function isServiceId(value: unknown): value is (typeof SERVICE_IDS)[number] {
  return typeof value === 'string' && (SERVICE_IDS as readonly string[]).includes(value)
}

export async function findService(id: unknown): Promise<ServiceRow | null> {
  if (!isServiceId(id)) return null
  return (await listServices()).find((service) => service.id === id) ?? null
}

/** A future slot by id, with its availability; null if it doesn't exist or has started. */
export async function findFutureSlot(id: unknown, now = new Date()): Promise<PublicSlot | null> {
  if (typeof id !== 'string' || id.length === 0 || id.length > 64) return null
  return (await listSlots(now)).find((slot) => slot.id === id) ?? null
}
