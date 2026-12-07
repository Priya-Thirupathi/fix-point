import { prisma } from '../../lib/db'
import { SERVICES, SLOT_MINUTES } from '../../prisma/seed-data'

export { prisma }

/** Empty every table and re-create the two services. */
export async function resetDb() {
  await prisma.$executeRawUnsafe('TRUNCATE "Booking", "Slot", "Service" CASCADE')
  await prisma.service.createMany({ data: [...SERVICES] })
}

/** A 30-minute slot starting `minutesFromNow` minutes from now (negative = in the past). */
export async function makeSlot(minutesFromNow: number) {
  const wholeMinuteNow = Math.floor(Date.now() / 60_000) * 60_000
  const startsAt = new Date(wholeMinuteNow + minutesFromNow * 60_000)
  return prisma.slot.create({
    data: { startsAt, endsAt: new Date(startsAt.getTime() + SLOT_MINUTES * 60_000) },
  })
}

export const DAY = 24 * 60
