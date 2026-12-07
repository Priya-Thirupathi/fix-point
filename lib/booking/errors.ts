import type { PublicSlot } from './availability'

export type BookingErrorCode =
  | 'SLOT_TAKEN' // someone else holds a confirmed booking on the slot
  | 'SLOT_IN_PAST' // the slot has already started
  | 'SLOT_NOT_FOUND' // no such slot (tampered request, or the database was reset)
  | 'IDEMPOTENCY_KEY_REUSED' // the key was already used with a different request body
  | 'NOT_FOUND' // no booking for this private link
  | 'ALREADY_STARTED' // too late to cancel

export type BookingErrorDetails = { alternatives?: PublicSlot[] }

/** An expected outcome the customer can recover from. The API maps each code to an HTTP status. */
export class BookingError extends Error {
  constructor(
    readonly code: BookingErrorCode,
    readonly details: BookingErrorDetails = {},
  ) {
    super(code)
    this.name = 'BookingError'
  }
}
