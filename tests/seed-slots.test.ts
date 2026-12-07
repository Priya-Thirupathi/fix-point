import { describe, expect, it } from 'vitest'
import { buildSeedSlots, SLOT_MINUTES } from '../prisma/seed-data'
import { istDateOf } from '../lib/time'

const iso = (dates: Date[]) => dates.map((d) => d.toISOString())

describe('buildSeedSlots', () => {
  it('starts tomorrow in IST at the design times (IST = UTC+05:30)', () => {
    // 2026-12-06 18:00 UTC is 23:30 on Dec 6 in IST, so tomorrow is Dec 7.
    const slots = buildSeedSlots(new Date('2026-12-06T18:00:00Z'))
    expect(iso(slots.map((s) => s.startsAt))).toEqual([
      '2026-12-07T04:30:00.000Z', // Dec 7 10:00 IST
      '2026-12-07T06:00:00.000Z', // Dec 7 11:30 IST
      '2026-12-07T10:30:00.000Z', // Dec 7 16:00 IST
      '2026-12-08T05:00:00.000Z', // Dec 8 10:30 IST
      '2026-12-08T09:30:00.000Z', // Dec 8 15:00 IST
      '2026-12-09T06:30:00.000Z', // Dec 9 12:00 IST
    ])
  })

  it('uses the IST date, not the UTC date, to decide what "tomorrow" is', () => {
    // 2026-12-06 19:00 UTC is already 00:30 on Dec 7 in IST, so the first slot is on Dec 8.
    const [first] = buildSeedSlots(new Date('2026-12-06T19:00:00Z'))
    expect(first?.startsAt.toISOString()).toBe('2026-12-08T04:30:00.000Z')
  })

  it('rolls over month and year ends', () => {
    const slots = buildSeedSlots(new Date('2026-12-30T10:00:00Z'))
    const days = slots.map((s) => istDateOf(s.startsAt))
    expect(days[0]).toEqual({ year: 2026, month: 12, day: 31 })
    expect(days[3]).toEqual({ year: 2027, month: 1, day: 1 })
    expect(days[5]).toEqual({ year: 2027, month: 1, day: 2 })
  })

  it('makes six future, 30-minute, non-overlapping slots across three days', () => {
    const now = new Date('2026-12-06T12:00:00Z')
    const slots = buildSeedSlots(now)
    expect(slots).toHaveLength(6)
    for (const slot of slots) {
      expect(slot.startsAt.getTime()).toBeGreaterThan(now.getTime())
      expect(slot.endsAt.getTime() - slot.startsAt.getTime()).toBe(SLOT_MINUTES * 60_000)
    }
    const sorted = [...slots].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i]!.startsAt.getTime()).toBeGreaterThanOrEqual(sorted[i - 1]!.endsAt.getTime())
    }
    const distinctDays = new Set(slots.map((s) => JSON.stringify(istDateOf(s.startsAt))))
    expect(distinctDays.size).toBe(3)
  })
})
