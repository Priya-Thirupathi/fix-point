// Shared response helpers for the route handlers in app/api.
import { Prisma } from '../generated/prisma/client'
import { BookingError, type BookingErrorCode } from './booking'

export const PUBLIC_HEADERS = { 'Cache-Control': 'no-store' } as const
// Booking routes carry the private token in the URL: never cache them, never send them as a Referer.
export const PRIVATE_HEADERS = { ...PUBLIC_HEADERS, 'Referrer-Policy': 'no-referrer' } as const

type Headers = Record<string, string>

export function json(body: unknown, status = 200, headers: Headers = PUBLIC_HEADERS): Response {
  return Response.json(body, { status, headers })
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
  headers: Headers = PUBLIC_HEADERS,
): Response {
  return json({ error: { code, message, ...extra } }, status, headers)
}

const DOMAIN_ERRORS: Record<BookingErrorCode, { status: number; message: string }> = {
  SLOT_TAKEN: { status: 409, message: 'That time was just booked by someone else. Nothing was booked for you.' },
  SLOT_IN_PAST: { status: 409, message: 'That time has already passed. Please choose another time.' },
  SLOT_NOT_FOUND: { status: 404, message: 'That time is no longer offered. Please choose another time.' },
  IDEMPOTENCY_KEY_REUSED: {
    status: 422,
    message: 'This form was already used for a different booking. Reload the page and try again.',
  },
  NOT_FOUND: { status: 404, message: "We couldn't find a booking for this link." },
  ALREADY_STARTED: { status: 409, message: 'This appointment has already started, so it can no longer be cancelled.' },
}

/** Domain errors become their documented status; anything else is a 500 that reveals nothing. */
export function handleRouteError(error: unknown, headers: Headers = PUBLIC_HEADERS): Response {
  if (error instanceof BookingError) {
    const { status, message } = DOMAIN_ERRORS[error.code]
    return errorResponse(status, error.code, message, error.details, headers)
  }
  // Log the kind of failure only: never the request body, names, emails, tokens or database messages.
  const kind =
    error instanceof Prisma.PrismaClientKnownRequestError
      ? `Prisma ${error.code}`
      : error instanceof Error
        ? error.name
        : typeof error
  console.error(`[api] unexpected error: ${kind}`)
  return errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again.', {}, headers)
}
