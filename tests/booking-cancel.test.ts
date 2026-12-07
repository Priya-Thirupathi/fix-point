import { beforeEach, describe, expect, it } from 'vitest'
import { api, bookingBody, tokenOf } from './helpers/api'
import { DAY, makeSlot, prisma, resetDb } from './helpers/db'

beforeEach(resetDb)

async function bookedSlot() {
  const slot = await makeSlot(DAY)
  const created = await api.createBooking(bookingBody(slot.id))
  expect(created.status).toBe(201)
  return { slot, token: tokenOf(created.body.privateUrl) }
}

describe('cancelling a booking', () => {
  it('marks it cancelled and frees the slot for someone else', async () => {
    const { slot, token } = await bookedSlot()
    const before = await api.slots()
    expect(before.body.slots.find((s: { id: string }) => s.id === slot.id).available).toBe(false)

    const cancelled = await api.cancel(token)

    expect(cancelled.status).toBe(200)
    expect(cancelled.body.booking.status).toBe('CANCELLED')
    expect(cancelled.body.booking.cancelledAt).toEqual(expect.any(String))
    const after = await api.slots()
    expect(after.body.slots.find((s: { id: string }) => s.id === slot.id).available).toBe(true)

    const rebooked = await api.createBooking(bookingBody(slot.id, { name: 'Ravi Kumar', email: 'ravi@example.com' }))
    expect(rebooked.status).toBe(201)
    expect(await prisma.booking.count({ where: { slotId: slot.id, status: 'CONFIRMED' } })).toBe(1)
  })

  it('the private link keeps showing the cancelled booking', async () => {
    const { token } = await bookedSlot()
    await api.cancel(token)

    const viewed = await api.getBooking(token)

    expect(viewed.status).toBe(200)
    expect(viewed.body.booking.status).toBe('CANCELLED')
  })

  it('cancelling twice is a harmless no-op', async () => {
    const { token } = await bookedSlot()

    const first = await api.cancel(token)
    const second = await api.cancel(token)

    expect(second.status).toBe(200)
    expect(second.body.booking.status).toBe('CANCELLED')
    expect(second.body.booking.cancelledAt).toBe(first.body.booking.cancelledAt)
  })

  it('two simultaneous cancels both succeed', async () => {
    const { token } = await bookedSlot()

    const results = await Promise.all([api.cancel(token), api.cancel(token)])

    expect(results.map((r) => r.status)).toEqual([200, 200])
    expect(results.every((r) => r.body.booking.status === 'CANCELLED')).toBe(true)
  })

  it('an appointment that has started can no longer be cancelled', async () => {
    const { slot, token } = await bookedSlot()
    const startedAt = new Date(Date.now() - 5 * 60_000)
    await prisma.slot.update({
      where: { id: slot.id },
      data: { startsAt: startedAt, endsAt: new Date(startedAt.getTime() + 30 * 60_000) },
    })

    const result = await api.cancel(token)

    expect(result.status).toBe(409)
    expect(result.body.error.code).toBe('ALREADY_STARTED')
    expect((await prisma.booking.findFirstOrThrow()).status).toBe('CONFIRMED')
  })

  it('an unknown link → 404', async () => {
    const result = await api.cancel('A'.repeat(43))
    expect(result.status).toBe(404)
    expect(result.body.error.code).toBe('NOT_FOUND')
  })
})
