import { listSlots } from '@/lib/booking'
import { handleRouteError, json } from '@/lib/http'

// Availability changes with every booking, so it must never come from a cache.
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return json({ slots: await listSlots() })
  } catch (error) {
    return handleRouteError(error)
  }
}
