// The booking draft the browser keeps while the customer moves between steps: what they typed and the
// idempotency key of the current booking attempt. Name and email live in sessionStorage, never in the URL,
// because URLs end up in history, logs and screenshots. sessionStorage is per-tab and gone when the tab closes.

import type { ServiceId } from './api-types'
import { SERVICE_IDS } from './booking/schema'

export type SentDetails = { name: string; email: string }

/** One booking attempt: one idempotency key for one service and slot, reused by every retry. */
export type Attempt = {
  serviceId: ServiceId
  slotId: string
  key: string
  /**
   * Every set of details sent with this key whose outcome is unknown (timeout, network error, 5xx). At most one of
   * them booked, and the server only returns that booking for the exact details it was made with, so all are kept
   * until an answer settles it.
   */
  unconfirmed?: SentDetails[]
}

export type Draft = { name: string; email: string; attempt?: Attempt }

const STORAGE_KEY = 'fixpoint.booking-draft'
export const EMPTY_DRAFT: Draft = { name: '', email: '' }

function sessionStore(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null // storage disabled (some private modes): the flow still works, it just won't survive a reload
  }
}

export function loadDraft(store: Storage | null = sessionStore()): Draft {
  try {
    const parsed = JSON.parse(store?.getItem(STORAGE_KEY) ?? 'null') as Partial<Draft> | null
    if (!parsed || typeof parsed !== 'object') return EMPTY_DRAFT
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      email: typeof parsed.email === 'string' ? parsed.email : '',
      attempt: isAttempt(parsed.attempt) ? parsed.attempt : undefined,
    }
  } catch {
    return EMPTY_DRAFT
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A stored attempt is only reused if it could have come from this code: a bad key would fail every retry. */
function isAttempt(value: unknown): value is Attempt {
  const attempt = value as Attempt | undefined
  return (
    (SERVICE_IDS as readonly unknown[]).includes(attempt?.serviceId) &&
    typeof attempt?.slotId === 'string' &&
    typeof attempt.key === 'string' &&
    UUID.test(attempt.key) &&
    (attempt.unconfirmed === undefined ||
      (Array.isArray(attempt.unconfirmed) && attempt.unconfirmed.every(isSentDetails)))
  )
}

function isSentDetails(value: unknown): value is SentDetails {
  const details = value as SentDetails | undefined
  return typeof details?.name === 'string' && typeof details.email === 'string'
}

export function sameDetails(a: SentDetails, b: SentDetails): boolean {
  return a.name === b.name && a.email === b.email
}

/** The attempt, also remembering `details` as sent with an unknown outcome. */
export function withUnconfirmed(attempt: Attempt, details: SentDetails): Attempt {
  const known = attempt.unconfirmed ?? []
  if (known.some((earlier) => sameDetails(earlier, details))) return attempt
  return { ...attempt, unconfirmed: [...known, { name: details.name, email: details.email }] }
}

export function saveDraft(draft: Draft, store: Storage | null = sessionStore()): void {
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify(draft))
  } catch {
    // Quota or privacy mode: keep going without persistence.
  }
}

export function clearDraft(store: Storage | null = sessionStore()): void {
  try {
    store?.removeItem(STORAGE_KEY)
  } catch {}
}

/**
 * The attempt for this service and slot. The stored one is kept while both are unchanged, so a retry or a
 * double-click reuses its key and the server returns the booking it already made instead of a second one.
 * A different service or slot is a new attempt with a new key.
 */
export function attemptFor(
  current: Attempt | undefined,
  serviceId: ServiceId,
  slotId: string,
  makeKey: () => string = newIdempotencyKey,
): Attempt {
  if (current && current.serviceId === serviceId && current.slotId === slotId) return current
  return { serviceId, slotId, key: makeKey() }
}

/** A version 4 UUID. crypto.randomUUID only exists in secure contexts, so plain-http LAN testing falls back. */
export function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID()
    } catch {}
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8]! & 0x3f) | 0x80 // RFC 4122 variant
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
