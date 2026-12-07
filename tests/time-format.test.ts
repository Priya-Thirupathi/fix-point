import { describe, expect, it } from 'vitest'
import {
  formatDayTile,
  formatLongDate,
  formatRelativeDay,
  formatShortDateTime,
  formatTime,
  formatTimeRange,
  groupByIstDay,
  istDayKey,
} from '@/lib/time'

// 2026-12-07 11:30 IST = 06:00 UTC
const MON_1130 = new Date('2026-12-07T06:00:00Z')
const NBSP = ' '

describe('IST display formatting', () => {
  it('shows shop time whatever the runtime time zone is', () => {
    expect(formatTime(MON_1130)).toBe(`11:30${NBSP}AM`)
    expect(formatTime('2026-12-07T10:30:00Z')).toBe(`4:00${NBSP}PM`)
  })

  it('always puts a no-break space before AM/PM, so server and browser output match', () => {
    expect(formatTime(MON_1130)).not.toMatch(/[  ]AM/)
  })

  it('formats dates the way the designs show them', () => {
    expect(formatLongDate(MON_1130)).toBe('Monday, December 7')
    expect(formatShortDateTime(MON_1130)).toBe(`Mon, Dec 7 · 11:30${NBSP}AM`)
    expect(formatDayTile(MON_1130)).toEqual({ weekday: 'Mon', day: '7', month: 'Dec' })
  })

  it('uses the IST date near midnight, not the UTC one', () => {
    // 2026-12-07 23:30 UTC is 05:00 on Tuesday 8 December in IST
    expect(formatLongDate('2026-12-07T23:30:00Z')).toBe('Tuesday, December 8')
    expect(istDayKey('2026-12-07T23:30:00Z')).toBe('2026-12-08')
    expect(istDayKey('2026-12-07T18:29:00Z')).toBe('2026-12-07') // 23:59 IST
  })

  it('drops the repeated AM/PM from a range unless it crosses noon', () => {
    expect(formatTimeRange('2026-12-07T04:30:00Z', '2026-12-07T05:00:00Z')).toBe(`10:00 – 10:30${NBSP}AM IST`)
    expect(formatTimeRange('2026-12-07T06:00:00Z', '2026-12-07T06:30:00Z')).toBe(`11:30${NBSP}AM – 12:00${NBSP}PM IST`)
  })

  it('groups slots by IST day in their original order', () => {
    const slots = [
      { id: 'a', startsAt: '2026-12-07T04:30:00Z' },
      { id: 'b', startsAt: '2026-12-07T10:30:00Z' },
      { id: 'c', startsAt: '2026-12-08T05:00:00Z' },
    ]
    expect(groupByIstDay(slots).map((group) => [group.key, group.items.map((slot) => slot.id)])).toEqual([
      ['2026-12-07', ['a', 'b']],
      ['2026-12-08', ['c']],
    ])
  })

  it('describes another slot relative to the one that was taken', () => {
    expect(formatRelativeDay('2026-12-07T04:30:00Z', MON_1130)).toBe('Same day')
    expect(formatRelativeDay('2026-12-08T05:00:00Z', MON_1130)).toBe('Next day')
    expect(formatRelativeDay('2026-12-09T06:30:00Z', MON_1130)).toBe('2 days later')
    expect(formatRelativeDay('2026-12-06T06:30:00Z', MON_1130)).toBe('Day before')
  })
})
