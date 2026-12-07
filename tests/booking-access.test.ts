import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { hashToken, makeToken } from '../lib/token'
import { api, bookingBody, tokenOf } from './helpers/api'
import { DAY, makeSlot, prisma, resetDb } from './helpers/db'

beforeEach(resetDb)

describe('access through the private link', () => {
  it('reopening the link shows the saved booking', async () => {
    const slot = await makeSlot(DAY)
    const created = await api.createBooking(bookingBody(slot.id))

    const viewed = await api.getBooking(tokenOf(created.body.privateUrl))

    expect(viewed.status).toBe(200)
    expect(viewed.body.booking).toEqual(created.body.booking)
  })

  it('unknown and malformed tokens get the identical 404', async () => {
    const slot = await makeSlot(DAY)
    await api.createBooking(bookingBody(slot.id))
    const tokens = [
      makeToken(randomUUID()), // well-formed but never issued
      'abc',
      'A'.repeat(42),
      `${'A'.repeat(42)}!`,
      '..%2F..%2Fetc',
    ]

    const results = await Promise.all(tokens.map((token) => api.getBooking(token)))

    for (const result of results) {
      expect(result.status).toBe(404)
      expect(result.text).toBe(results[0]!.text)
    }
  })

  it("neither the booking reference nor the internal id opens a booking", async () => {
    const slot = await makeSlot(DAY)
    await api.createBooking(bookingBody(slot.id))
    const row = await prisma.booking.findFirstOrThrow()

    expect((await api.getBooking(row.reference)).status).toBe(404)
    expect((await api.getBooking(row.id)).status).toBe(404)
    expect((await api.cancel(row.id)).status).toBe(404)
  })

  it('responses never expose internal fields, the token hash or another customer', async () => {
    const slot = await makeSlot(DAY)
    const other = await makeSlot(DAY + 60)
    const mine = await api.createBooking(bookingBody(slot.id))
    await api.createBooking(bookingBody(other.id, { name: 'Ravi Kumar', email: 'ravi@example.com' }))
    const token = tokenOf(mine.body.privateUrl)
    const row = await prisma.booking.findUniqueOrThrow({ where: { tokenHash: hashToken(token) } })

    const viewed = await api.getBooking(token)
    const slots = await api.slots()
    const cancelled = await api.cancel(token)

    for (const response of [mine, viewed, slots, cancelled]) {
      const secrets = [row.id, row.tokenHash, row.idempotencyKey, row.requestHash, 'ravi@example.com', 'Ravi Kumar']
      for (const secret of secrets) expect(response.text).not.toContain(secret)
      for (const key of ['"tokenHash"', '"idempotencyKey"', '"requestHash"']) expect(response.text).not.toContain(key)
    }
    // Booking objects carry exactly the whitelisted fields (lib/booking/view.ts).
    const publicFields = [
      'cancelledAt', 'createdAt', 'customerEmail', 'customerName', 'durationMin',
      'pricePaise', 'reference', 'service', 'slot', 'status',
    ]
    for (const response of [mine, viewed, cancelled]) {
      expect(Object.keys(response.body.booking).sort()).toEqual(publicFields)
      expect(Object.keys(response.body.booking.service).sort()).toEqual(['id', 'name'])
      expect(Object.keys(response.body.booking.slot).sort()).toEqual(['endsAt', 'startsAt'])
    }
  })

  it('only a hash of the link is stored, never the link itself', async () => {
    const slot = await makeSlot(DAY)
    const created = await api.createBooking(bookingBody(slot.id))
    const token = tokenOf(created.body.privateUrl)

    const row = await prisma.booking.findFirstOrThrow()

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(row.tokenHash).toBe(hashToken(token))
    expect(JSON.stringify(row)).not.toContain(token)
  })
})
