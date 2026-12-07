import { createBooking, createBookingSchema, fieldErrorsOf } from '@/lib/booking'
import { errorResponse, handleRouteError, json, PRIVATE_HEADERS } from '@/lib/http'

export const dynamic = 'force-dynamic'

/**
 * Create a booking. 201 when it is new, 200 when the same idempotency key and body were already booked
 * (a retry or double-click: the original booking and the same private link come back).
 */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse(400, 'INVALID_JSON', 'The request body must be JSON.', {}, PRIVATE_HEADERS)
  }

  const parsed = createBookingSchema.safeParse(body)
  if (!parsed.success) {
    return errorResponse(
      400,
      'VALIDATION_ERROR',
      'Please check the highlighted fields.',
      { fields: fieldErrorsOf(parsed.error) },
      PRIVATE_HEADERS,
    )
  }

  try {
    const result = await createBooking(parsed.data)
    return json(
      { booking: result.booking, privateUrl: `/b/${result.token}`, replayed: result.kind === 'replayed' },
      result.kind === 'created' ? 201 : 200,
      PRIVATE_HEADERS,
    )
  } catch (error) {
    return handleRouteError(error, PRIVATE_HEADERS)
  }
}
