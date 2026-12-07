// Booking domain: plain functions over Prisma, no HTTP. Route handlers and pages call these.
// Server-only: importing this barrel from a client component would pull Prisma into the browser bundle,
// so Next fails the build instead. Client code imports the pure modules (./schema, ./nearest) directly.
import 'server-only'

export { listServices, listSlots, nearestAvailable, type PublicSlot } from './availability'
export { findFutureSlot, findService, isServiceId, type ServiceRow } from './catalog'
export { pickNearest } from './nearest'
export { cancelBooking } from './cancel-booking'
export { createBooking, requestHashOf, type CreateBookingResult } from './create-booking'
export { BookingError, type BookingErrorCode } from './errors'
export { getBookingByToken } from './get-booking'
export { createBookingSchema, fieldErrorsOf, SERVICE_IDS, type CreateBookingInput } from './schema'
export type { PublicBooking } from './view'
