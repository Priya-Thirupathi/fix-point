import { BookingError, getBookingByToken } from '@/lib/booking'
import { handleRouteError, json, PRIVATE_HEADERS } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  try {
    const booking = await getBookingByToken(token)
    // Same 404 for an unknown and a malformed token, so a response reveals nothing about valid links.
    if (!booking) throw new BookingError('NOT_FOUND')
    return json({ booking }, 200, PRIVATE_HEADERS)
  } catch (error) {
    return handleRouteError(error, PRIVATE_HEADERS)
  }
}
