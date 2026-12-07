import { cancelBooking } from '@/lib/booking'
import { handleRouteError, json, PRIVATE_HEADERS } from '@/lib/http'

export const dynamic = 'force-dynamic'

/** Cancel a booking. Repeating it is a no-op that returns the same cancelled booking. */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  try {
    return json({ booking: await cancelBooking(token) }, 200, PRIVATE_HEADERS)
  } catch (error) {
    return handleRouteError(error, PRIVATE_HEADERS)
  }
}
