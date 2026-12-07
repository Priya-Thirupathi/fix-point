// Calls the real route handlers with Request objects: Zod parsing, domain logic, error mapping and Postgres
// all run exactly as in the app, but against the test database and without starting a server.
import { randomUUID } from 'node:crypto'
import { POST as cancelRoute } from '../../app/api/bookings/[token]/cancel/route'
import { GET as getBookingRoute } from '../../app/api/bookings/[token]/route'
import { POST as createBookingRoute } from '../../app/api/bookings/route'
import { GET as slotsRoute } from '../../app/api/slots/route'

// Response bodies are untyped JSON; tests assert on their shape.
export type ApiResult = { status: number; body: any; headers: Headers; text: string }

async function read(responsePromise: Promise<Response>): Promise<ApiResult> {
  const response = await responsePromise
  const text = await response.text()
  return { status: response.status, body: JSON.parse(text), headers: response.headers, text }
}

const params = (token: string) => ({ params: Promise.resolve({ token }) })

export const api = {
  createBooking(body: unknown) {
    return read(
      createBookingRoute(
        new Request('http://test/api/bookings', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: typeof body === 'string' ? body : JSON.stringify(body),
        }),
      ),
    )
  },
  getBooking(token: string) {
    return read(getBookingRoute(new Request(`http://test/api/bookings/${token}`), params(token)))
  },
  cancel(token: string) {
    return read(cancelRoute(new Request(`http://test/api/bookings/${token}/cancel`, { method: 'POST' }), params(token)))
  },
  slots() {
    return read(slotsRoute())
  },
}

export function bookingBody(slotId: string, overrides: Record<string, unknown> = {}) {
  return {
    serviceId: 'phone-diagnosis',
    slotId,
    name: 'Asha Rao',
    email: 'asha@example.com',
    idempotencyKey: randomUUID(),
    ...overrides,
  }
}

export const tokenOf = (privateUrl: string) => privateUrl.replace(/^\/b\//, '')
