// Finding a booking whose confirmation never arrived (browser only).
//
// After a lost reply the booking may exist although its link was never shown. If the customer then reloads or goes
// Back, the details page sees the time as taken (by their own booking) and sends them to pick another time. Without
// this check, they would book a second time and the first booking would be held by a link nobody has.
import { createBooking } from './api-client'
import type { SlotDTO } from './api-types'
import { clearDraft, loadDraft, saveDraft } from './draft'

export type Recovery = { kind: 'none' } | { kind: 'recovered'; privateUrl: string } | { kind: 'unknown' }

/**
 * If this tab has an attempt whose outcome is unknown and its time now shows as taken, re-send each set of details
 * with the attempt's key. The server checks the key before the slot: it returns the booking if that key made it, and
 * SLOT_TAKEN, SLOT_IN_PAST or SLOT_NOT_FOUND if not. So this can't book twice. It only runs while the time is taken,
 * so it won't book a time the customer has moved away from either.
 */
export async function recoverLostBooking(slots: SlotDTO[]): Promise<Recovery> {
  const draft = loadDraft()
  const attempt = draft.attempt
  if (!attempt?.unconfirmed?.length) return { kind: 'none' }
  if (slots.find((slot) => slot.id === attempt.slotId)?.available) return { kind: 'none' } // nothing holds it

  for (const details of attempt.unconfirmed) {
    const outcome = await createBooking({
      serviceId: attempt.serviceId,
      slotId: attempt.slotId,
      ...details,
      idempotencyKey: attempt.key,
    })
    if (outcome.kind === 'booked') {
      clearDraft()
      return { kind: 'recovered', privateUrl: outcome.privateUrl }
    }
    if (outcome.kind === 'failed') return { kind: 'unknown' } // still can't tell: keep everything for next time
    if (outcome.kind === 'keyReused') continue // the key booked, but with another set of details
    break // unavailable or invalid: this key booked nothing
  }
  saveDraft({ ...draft, attempt: { ...attempt, unconfirmed: undefined } })
  return { kind: 'none' }
}
