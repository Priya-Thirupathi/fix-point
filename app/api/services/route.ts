import { listServices } from '@/lib/booking'
import { handleRouteError, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return json({ services: await listServices() })
  } catch (error) {
    return handleRouteError(error)
  }
}
