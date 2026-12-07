import { prisma } from '../db'
import { pickNearest } from './nearest'

export type PublicSlot = { id: string; startsAt: Date; endsAt: Date; available: boolean }

export async function listServices() {
  return prisma.service.findMany({
    orderBy: { pricePaise: 'asc' },
    select: { id: true, name: true, description: true, pricePaise: true, durationMin: true },
  })
}

/** Future slots in time order. A slot is available when it has no CONFIRMED booking. */
export async function listSlots(now = new Date()): Promise<PublicSlot[]> {
  const slots = await prisma.slot.findMany({
    where: { startsAt: { gt: now } },
    orderBy: { startsAt: 'asc' },
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      // Only used to compute `available`; booking rows never leave this function.
      bookings: { where: { status: 'CONFIRMED' }, select: { status: true }, take: 1 },
    },
  })
  return slots.map(({ bookings, ...slot }) => ({ ...slot, available: bookings.length === 0 }))
}

/** The available future slots closest in time to `slotId` (see pickNearest for the ranking). */
export async function nearestAvailable(slotId: string, now = new Date(), limit = 2): Promise<PublicSlot[]> {
  const target = await prisma.slot.findUnique({ where: { id: slotId }, select: { id: true, startsAt: true } })
  return pickNearest(await listSlots(now), target, limit)
}
