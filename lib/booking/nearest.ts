// Pure, so the server (SLOT_TAKEN alternatives) and the browser (recovering from SLOT_IN_PAST) rank the same way.

type Timed = { id: string; startsAt: Date | string; available: boolean }

const timeOf = (slot: Timed) => new Date(slot.startsAt).getTime()

/**
 * The available slots closest in time to `target`, nearest first (ties go to the earlier one).
 * Closest in either direction, not "next after": if 11:30 is taken, 10:00 may be the best offer.
 */
export function pickNearest<T extends Timed>(slots: readonly T[], target: { id: string; startsAt: Date | string } | null, limit = 2): T[] {
  const open = slots.filter((slot) => slot.available && slot.id !== target?.id)
  if (!target) return open.slice(0, limit)

  const targetTime = new Date(target.startsAt).getTime()
  const distance = (slot: T) => Math.abs(timeOf(slot) - targetTime)
  return open.sort((a, b) => distance(a) - distance(b) || timeOf(a) - timeOf(b)).slice(0, limit)
}
