import { describe, expect, it } from 'vitest'
import { pickNearest } from '@/lib/booking/nearest'

const slot = (id: string, startsAt: string, available = true) => ({ id, startsAt, available })

describe('pickNearest', () => {
  const slots = [
    slot('mon-1000', '2026-12-07T04:30:00Z'),
    slot('mon-1130', '2026-12-07T06:00:00Z', false),
    slot('mon-1600', '2026-12-07T10:30:00Z', false),
    slot('tue-1030', '2026-12-08T05:00:00Z'),
    slot('wed-1200', '2026-12-09T06:30:00Z'),
  ]

  it('offers the closest open times in either direction, skipping booked ones and the target', () => {
    expect(pickNearest(slots, slots[1]!).map((s) => s.id)).toEqual(['mon-1000', 'tue-1030'])
  })

  it('breaks ties in favour of the earlier time', () => {
    const tie = [slot('before', '2026-12-07T05:00:00Z'), slot('after', '2026-12-07T07:00:00Z')]
    expect(pickNearest(tie, { id: 'x', startsAt: '2026-12-07T06:00:00Z' }).map((s) => s.id)).toEqual(['before', 'after'])
  })

  it('falls back to the earliest open times when the target is unknown', () => {
    expect(pickNearest(slots, null, 1).map((s) => s.id)).toEqual(['mon-1000'])
  })
})
