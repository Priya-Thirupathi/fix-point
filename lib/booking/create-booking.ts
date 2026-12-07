import { randomInt } from 'node:crypto'
import { Prisma } from '../../generated/prisma/client'
import { prisma } from '../db'
import { hashToken, makeToken, sha256Hex } from '../token'
import { nearestAvailable } from './availability'
import { BookingError } from './errors'
import type { CreateBookingInput } from './schema'
import { bookingInclude, toPublicBooking, type BookingRow, type PublicBooking } from './view'

export type CreateBookingResult = {
  kind: 'created' | 'replayed'
  booking: PublicBooking
  token: string
}

// No 0/O, 1/I/L or U, so a reference read out over the phone can't be misheard. 30^4 ≈ 810,000 values.
const REFERENCE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'
const MAX_ATTEMPTS = 3

function newReference(): string {
  let code = ''
  for (let i = 0; i < 4; i++) code += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)]
  return `FP-${code}`
}

/**
 * Fingerprint of the normalized request. A JSON array rather than joining with a separator,
 * so a name containing the separator can't make two different bodies hash the same.
 */
export function requestHashOf(input: CreateBookingInput): string {
  return sha256Hex(JSON.stringify([input.serviceId, input.slotId, input.name, input.email]))
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

function findByIdempotencyKey(idempotencyKey: string): Promise<BookingRow | null> {
  return prisma.booking.findUnique({ where: { idempotencyKey }, include: bookingInclude })
}

/** A request whose key was already used: the same body is a retry, a different body is a client bug. */
function replay(existing: BookingRow, requestHash: string, idempotencyKey: string): CreateBookingResult {
  if (existing.requestHash !== requestHash) throw new BookingError('IDEMPOTENCY_KEY_REUSED')
  return { kind: 'replayed', booking: toPublicBooking(existing), token: makeToken(idempotencyKey) }
}

/**
 * Book a slot. Safe to call any number of times with the same idempotency key.
 *
 * Correctness comes from the database, not from this code: the partial unique index
 * "booking_one_confirmed_per_slot" lets only one CONFIRMED booking exist per slot, so when two requests race
 * for the same slot, exactly one INSERT succeeds and the other fails with a unique violation (P2002).
 */
export async function createBooking(input: CreateBookingInput, now = new Date()): Promise<CreateBookingResult> {
  const requestHash = requestHashOf(input)

  const existing = await findByIdempotencyKey(input.idempotencyKey)
  if (existing) return replay(existing, requestHash, input.idempotencyKey)

  const token = makeToken(input.idempotencyKey)

  for (let attempt = 1; ; attempt++) {
    try {
      const row = await prisma.$transaction(async (tx) => {
        const slot = await tx.slot.findUnique({ where: { id: input.slotId } })
        if (!slot) throw new BookingError('SLOT_NOT_FOUND')
        if (slot.startsAt.getTime() <= now.getTime()) throw new BookingError('SLOT_IN_PAST')

        // The schema only admits known service ids, so a missing row means the database wasn't seeded.
        const service = await tx.service.findUniqueOrThrow({ where: { id: input.serviceId } })

        return tx.booking.create({
          data: {
            reference: newReference(),
            tokenHash: hashToken(token),
            idempotencyKey: input.idempotencyKey,
            requestHash,
            customerName: input.name,
            customerEmail: input.email,
            pricePaise: service.pricePaise, // never from the client
            durationMin: service.durationMin,
            serviceId: service.id,
            slotId: slot.id,
          },
          include: bookingInclude,
        })
      })
      return { kind: 'created', booking: toPublicBooking(row), token }
    } catch (error) {
      if (!isUniqueViolation(error)) throw error

      // The transaction has rolled back. Work out what happened by looking at the data rather than at which
      // constraint Postgres named: a same-key race breaks the tokenHash, idempotencyKey and slot constraints
      // at once and only one gets reported, so the name alone could turn a successful retry into SLOT_TAKEN.
      const winner = await findByIdempotencyKey(input.idempotencyKey)
      if (winner) return replay(winner, requestHash, input.idempotencyKey)

      const slotTaken = await prisma.booking.count({ where: { slotId: input.slotId, status: 'CONFIRMED' } })
      if (slotTaken > 0) {
        throw new BookingError('SLOT_TAKEN', { alternatives: await nearestAvailable(input.slotId, now) })
      }

      // Otherwise the random reference collided with an existing one: try again with a new one.
      if (attempt >= MAX_ATTEMPTS) throw error
    }
  }
}
