import { prisma } from '../db'
import { hashToken, isWellFormedToken } from '../token'
import { bookingInclude, toPublicBooking, type PublicBooking } from './view'

/** The booking behind a private link, or null. Unknown and malformed tokens are indistinguishable. */
export async function getBookingByToken(token: string): Promise<PublicBooking | null> {
  if (!isWellFormedToken(token)) return null
  const row = await prisma.booking.findUnique({ where: { tokenHash: hashToken(token) }, include: bookingInclude })
  return row ? toPublicBooking(row) : null
}
