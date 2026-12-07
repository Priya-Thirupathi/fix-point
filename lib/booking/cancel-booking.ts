import { prisma } from '../db'
import { hashToken, isWellFormedToken } from '../token'
import { BookingError } from './errors'
import { bookingInclude, toPublicBooking, type PublicBooking } from './view'

/**
 * Cancel the booking behind a private link, free of charge, as long as it hasn't started.
 * Cancelling an already cancelled booking returns it unchanged. Setting the status to CANCELLED takes the
 * booking out of the partial unique index, which releases the slot for other customers.
 */
export async function cancelBooking(token: string, now = new Date()): Promise<PublicBooking> {
  if (!isWellFormedToken(token)) throw new BookingError('NOT_FOUND')
  const tokenHash = hashToken(token)

  const row = await prisma.booking.findUnique({ where: { tokenHash }, include: bookingInclude })
  if (!row) throw new BookingError('NOT_FOUND')
  if (row.status === 'CANCELLED') return toPublicBooking(row)
  if (row.slot.startsAt.getTime() <= now.getTime()) throw new BookingError('ALREADY_STARTED')

  // Conditional on CONFIRMED, so two simultaneous cancels both succeed and the first cancelledAt wins.
  await prisma.booking.updateMany({
    where: { tokenHash, status: 'CONFIRMED' },
    data: { status: 'CANCELLED', cancelledAt: now },
  })
  const updated = await prisma.booking.findUniqueOrThrow({ where: { tokenHash }, include: bookingInclude })
  return toPublicBooking(updated)
}
