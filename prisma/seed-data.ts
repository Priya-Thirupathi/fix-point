// Seed data, kept free of database access so it can be unit-tested.
import { istDateOf, istWallTimeToUtc } from '../lib/time'

export const SLOT_MINUTES = 30

export const SERVICES = [
  {
    id: 'phone-diagnosis',
    name: 'Phone diagnosis',
    description: 'Screen, battery, charging, water damage or software issues.',
    pricePaise: 29900,
    durationMin: SLOT_MINUTES,
  },
  {
    id: 'laptop-diagnosis',
    name: 'Laptop diagnosis',
    description: "Won't boot, overheating, keyboard, slow or hinge problems.",
    pricePaise: 49900,
    durationMin: SLOT_MINUTES,
  },
] as const

// [days after today in IST, hour, minute], all IST wall-clock times.
const SLOT_TIMES: ReadonlyArray<readonly [number, number, number]> = [
  [1, 10, 0],
  [1, 11, 30],
  [1, 16, 0],
  [2, 10, 30],
  [2, 15, 0],
  [3, 12, 0],
]

/** Six 30-minute slots over the three IST days after `now`. */
export function buildSeedSlots(now: Date): Array<{ startsAt: Date; endsAt: Date }> {
  const today = istDateOf(now)
  return SLOT_TIMES.map(([dayOffset, hour, minute]) => {
    const startsAt = istWallTimeToUtc(today, hour, minute, dayOffset)
    return { startsAt, endsAt: new Date(startsAt.getTime() + SLOT_MINUTES * 60_000) }
  })
}
