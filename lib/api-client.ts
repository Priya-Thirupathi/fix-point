// Browser-side calls to the booking API. Every outcome becomes a typed result, so screens never parse
// raw responses or guess at status codes.
import type { ApiErrorBody, BookingDTO, SlotDTO } from './api-types'
import type { CreateBookingInput } from './booking/schema'

const TIMEOUT_MS = 15_000

/** A slot the customer can no longer book, and why. */
export type UnavailableCode = 'SLOT_TAKEN' | 'SLOT_IN_PAST' | 'SLOT_NOT_FOUND'

export type CreateBookingOutcome =
  | { kind: 'booked'; booking: BookingDTO; privateUrl: string; replayed: boolean }
  | { kind: 'unavailable'; code: UnavailableCode; alternatives: SlotDTO[] | null }
  | { kind: 'invalid'; fields: Record<string, string> }
  // The key was already used with different details: the earlier attempt (whose outcome we didn't learn) succeeded.
  | { kind: 'keyReused' }
  // 5xx, network failure or timeout. The booking may or may not exist; retrying with the same key is safe.
  | { kind: 'failed' }

async function request(path: string, init: RequestInit): Promise<{ status: number; body: unknown } | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(path, { ...init, cache: 'no-store', signal: controller.signal })
    const body: unknown = await response.json().catch(() => null)
    return { status: response.status, body }
  } catch {
    return null // offline, aborted, or the connection dropped
  } finally {
    clearTimeout(timer)
  }
}

function errorOf(body: unknown): ApiErrorBody['error'] | null {
  const error = (body as ApiErrorBody | null)?.error
  return error && typeof error.code === 'string' ? error : null
}

export async function createBooking(input: CreateBookingInput): Promise<CreateBookingOutcome> {
  const result = await request('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!result) return { kind: 'failed' }

  const { status, body } = result
  if (status === 200 || status === 201) {
    const { booking, privateUrl, replayed } = body as { booking: BookingDTO; privateUrl: string; replayed: boolean }
    return { kind: 'booked', booking, privateUrl, replayed }
  }

  const error = errorOf(body)
  switch (error?.code) {
    case 'SLOT_TAKEN':
    case 'SLOT_IN_PAST':
    case 'SLOT_NOT_FOUND':
      return { kind: 'unavailable', code: error.code, alternatives: error.alternatives ?? null }
    case 'VALIDATION_ERROR':
      return { kind: 'invalid', fields: error.fields ?? {} }
    case 'IDEMPOTENCY_KEY_REUSED':
      return { kind: 'keyReused' }
    default:
      return { kind: 'failed' }
  }
}

export type SlotsOutcome = { kind: 'ok'; slots: SlotDTO[] } | { kind: 'failed' }

export async function fetchSlots(): Promise<SlotsOutcome> {
  const result = await request('/api/slots', { method: 'GET' })
  if (result?.status !== 200) return { kind: 'failed' }
  return { kind: 'ok', slots: (result.body as { slots: SlotDTO[] }).slots }
}

export type CancelOutcome =
  | { kind: 'cancelled'; booking: BookingDTO }
  | { kind: 'alreadyStarted' }
  | { kind: 'notFound' }
  | { kind: 'failed' }

export async function cancelBooking(token: string): Promise<CancelOutcome> {
  const result = await request(`/api/bookings/${encodeURIComponent(token)}/cancel`, { method: 'POST' })
  if (!result) return { kind: 'failed' }
  if (result.status === 200) return { kind: 'cancelled', booking: (result.body as { booking: BookingDTO }).booking }
  const code = errorOf(result.body)?.code
  if (code === 'ALREADY_STARTED') return { kind: 'alreadyStarted' }
  if (code === 'NOT_FOUND') return { kind: 'notFound' }
  return { kind: 'failed' }
}
