import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { api, bookingBody } from './helpers/api'
import { DAY, makeSlot, prisma, resetDb } from './helpers/db'

beforeEach(resetDb)

describe('two people, one slot (the main invariant)', () => {
  it.each([2, 10])('%i simultaneous requests: exactly one is booked, every other gets SLOT_TAKEN', async (n) => {
    const slot = await makeSlot(DAY)
    await makeSlot(DAY - 90)
    await makeSlot(DAY + 60)

    const results = await Promise.all(
      Array.from({ length: n }, (_, i) =>
        api.createBooking(bookingBody(slot.id, { name: `Customer ${i}`, email: `customer${i}@example.com` })),
      ),
    )

    expect(results.filter((r) => r.status === 201)).toHaveLength(1)
    const losers = results.filter((r) => r.status === 409)
    expect(losers).toHaveLength(n - 1)
    for (const loser of losers) {
      expect(loser.body.error.code).toBe('SLOT_TAKEN')
      expect(loser.body.error.alternatives).toHaveLength(2)
      expect(loser.body.error.alternatives.map((s: { id: string }) => s.id)).not.toContain(slot.id)
    }
    expect(await prisma.booking.count({ where: { slotId: slot.id, status: 'CONFIRMED' } })).toBe(1)
    expect(await prisma.booking.count()).toBe(1)
  })

  it('offers the two nearest open times, earlier ones included, never booked ones', async () => {
    const wanted = await makeSlot(DAY)
    const booked = await makeSlot(DAY + 30)
    const later = await makeSlot(DAY + 60)
    const earlier = await makeSlot(DAY - 90)
    await makeSlot(DAY + 180)

    expect((await api.createBooking(bookingBody(booked.id))).status).toBe(201)
    expect((await api.createBooking(bookingBody(wanted.id))).status).toBe(201)
    const conflict = await api.createBooking(bookingBody(wanted.id, { email: 'ravi@example.com' }))

    expect(conflict.status).toBe(409)
    expect(conflict.body.error.alternatives.map((s: { id: string }) => s.id)).toEqual([later.id, earlier.id])
    expect(conflict.body.error.alternatives.every((s: { available: boolean }) => s.available)).toBe(true)
  })
})

describe('retries and double submits', () => {
  it('a retried request returns the original booking and the same private link', async () => {
    const slot = await makeSlot(DAY)
    const body = bookingBody(slot.id)

    const first = await api.createBooking(body)
    const retry = await api.createBooking(body)

    expect(first.status).toBe(201)
    expect(first.body.replayed).toBe(false)
    expect(retry.status).toBe(200)
    expect(retry.body.replayed).toBe(true)
    expect(retry.body.privateUrl).toBe(first.body.privateUrl)
    expect(retry.body.booking.reference).toBe(first.body.booking.reference)
    expect(await prisma.booking.count()).toBe(1)
  })

  it('simultaneous copies of one request create one booking and all get the same link (20 rounds)', async () => {
    for (let round = 0; round < 20; round++) {
      const slot = await makeSlot(DAY + round * 30)
      const body = bookingBody(slot.id)

      const results = await Promise.all(Array.from({ length: 5 }, () => api.createBooking(body)))

      // Never a 409: a copy of a request that succeeded must not be told the slot is taken.
      expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 201])
      expect(new Set(results.map((r) => r.body.privateUrl)).size).toBe(1)
      expect(await prisma.booking.count({ where: { idempotencyKey: body.idempotencyKey } })).toBe(1)
    }
  })

  it('the same key with a different body is rejected with 422', async () => {
    const slot = await makeSlot(DAY)
    const other = await makeSlot(DAY + 60)
    const body = bookingBody(slot.id)
    expect((await api.createBooking(body)).status).toBe(201)

    const reused = await api.createBooking({ ...body, slotId: other.id })

    expect(reused.status).toBe(422)
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED')
    expect(await prisma.booking.count()).toBe(1)
  })

  it('the same request with the email typed differently is still the same request', async () => {
    const slot = await makeSlot(DAY)
    const body = bookingBody(slot.id)
    expect((await api.createBooking(body)).status).toBe(201)

    const retry = await api.createBooking({ ...body, name: '  Asha Rao ', email: ' ASHA@Example.com ' })

    expect(retry.status).toBe(200)
    expect(await prisma.booking.count()).toBe(1)
  })
})

describe('the server decides price and duration', () => {
  it.each([
    ['phone-diagnosis', 29900],
    ['laptop-diagnosis', 49900],
  ])('ignores price fields sent by the client (%s)', async (serviceId, expectedPaise) => {
    const slot = await makeSlot(DAY)

    const result = await api.createBooking(
      bookingBody(slot.id, { serviceId, price: 1, pricePaise: 1, durationMin: 999, status: 'CANCELLED' }),
    )

    expect(result.status).toBe(201)
    expect(result.body.booking.pricePaise).toBe(expectedPaise)
    expect(result.body.booking.durationMin).toBe(30)
    expect(result.body.booking.status).toBe('CONFIRMED')
    const row = await prisma.booking.findFirstOrThrow()
    expect(row.pricePaise).toBe(expectedPaise)
    expect(row.durationMin).toBe(30)
  })
})

describe('requests that are turned away', () => {
  it('a slot in the past → 409 SLOT_IN_PAST, nothing booked', async () => {
    const past = await makeSlot(-30)
    const result = await api.createBooking(bookingBody(past.id))
    expect(result.status).toBe(409)
    expect(result.body.error.code).toBe('SLOT_IN_PAST')
    expect(await prisma.booking.count()).toBe(0)
  })

  it('an unknown slot → 404 SLOT_NOT_FOUND', async () => {
    const result = await api.createBooking(bookingBody('no-such-slot'))
    expect(result.status).toBe(404)
    expect(result.body.error.code).toBe('SLOT_NOT_FOUND')
  })

  it('missing or invalid fields → 400 with one message per field', async () => {
    const slot = await makeSlot(DAY)
    const result = await api.createBooking(bookingBody(slot.id, { name: '   ', email: 'not-an-email' }))

    expect(result.status).toBe(400)
    expect(result.body.error.code).toBe('VALIDATION_ERROR')
    expect(result.body.error.fields).toEqual({
      name: 'Enter your full name',
      email: 'Enter a complete email, like asha@example.com',
    })
  })

  it('an unknown service, a bad idempotency key or a non-JSON body → 400', async () => {
    const slot = await makeSlot(DAY)
    const badService = await api.createBooking(bookingBody(slot.id, { serviceId: 'tablet-repair' }))
    const badKey = await api.createBooking(bookingBody(slot.id, { idempotencyKey: '123' }))
    const notJson = await api.createBooking('{"serviceId": ')

    expect(badService.status).toBe(400)
    expect(badService.body.error.fields.serviceId).toBe('Choose a service')
    expect(badKey.status).toBe(400)
    expect(Object.keys(badKey.body.error.fields)).toEqual(['idempotencyKey'])
    expect(notJson.status).toBe(400)
    expect(notJson.body.error.code).toBe('INVALID_JSON')
    expect(await prisma.booking.count()).toBe(0)
  })

  it('every booking response is marked private and uncacheable', async () => {
    const slot = await makeSlot(DAY)
    const result = await api.createBooking(bookingBody(slot.id, { idempotencyKey: randomUUID() }))
    expect(result.headers.get('cache-control')).toBe('no-store')
    expect(result.headers.get('referrer-policy')).toBe('no-referrer')
  })
})
