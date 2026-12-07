import { describe, expect, it } from 'vitest'
import { buildIcs, escapeText, foldLine } from '@/lib/ics'

const event = {
  uid: 'FP-7Q2K@fixpoint.example',
  start: new Date('2026-12-07T04:30:00Z'),
  end: new Date('2026-12-07T05:00:00Z'),
  summary: 'Phone diagnosis at FixPoint',
  description: 'Confirmation FP-7Q2K. Diagnosis fee ₹299, paid at the shop.',
  createdAt: new Date('2026-12-06T12:00:00.123Z'),
}

describe('calendar file', () => {
  it('is a valid single-event calendar with UTC times and CRLF line endings', () => {
    const ics = buildIcs(event)
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics).toContain('\r\nDTSTART:20261207T043000Z\r\n')
    expect(ics).toContain('\r\nDTEND:20261207T050000Z\r\n')
    expect(ics).toContain('\r\nDTSTAMP:20261206T120000Z\r\n')
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/)
  })

  it('escapes commas, semicolons, backslashes and newlines', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne')
  })

  it('folds long lines at 75 octets without splitting a multi-byte character', () => {
    const line = `DESCRIPTION:${'₹'.repeat(40)}`
    const folded = foldLine(line)
    for (const part of folded.split('\r\n')) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75)
    expect(folded.replace(/\r\n /g, '')).toBe(line)
  })
})
