import { describe, expect, it } from 'vitest'
import { attemptFor, clearDraft, loadDraft, newIdempotencyKey, saveDraft, withUnconfirmed } from '@/lib/draft'

class MemoryStorage implements Storage {
  private items = new Map<string, string>()
  get length() {
    return this.items.size
  }
  clear() {
    this.items.clear()
  }
  getItem(key: string) {
    return this.items.get(key) ?? null
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.items.delete(key)
  }
  setItem(key: string, value: string) {
    this.items.set(key, value)
  }
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('booking attempts and their idempotency key', () => {
  it('keeps the key while the service and slot are unchanged, so retries replay instead of duplicating', () => {
    const first = attemptFor(undefined, 'phone-diagnosis', 'slot-1')
    expect(first.key).toMatch(UUID_V4)
    expect(attemptFor(first, 'phone-diagnosis', 'slot-1')).toBe(first)
  })

  it('starts a new attempt with a new key when the slot or the service changes', () => {
    const first = attemptFor(undefined, 'phone-diagnosis', 'slot-1')
    const otherSlot = attemptFor(first, 'phone-diagnosis', 'slot-2')
    const otherService = attemptFor(first, 'laptop-diagnosis', 'slot-1')
    expect(otherSlot.key).not.toBe(first.key)
    expect(otherService.key).not.toBe(first.key)
    expect(otherSlot.unconfirmed).toBeUndefined()
  })

  it('keeps every set of details sent with an unknown outcome, once each, in the order sent', () => {
    // The first request may have booked; a later one with edited details may have failed. Only the server knows
    // which, and it returns the booking only for the exact details it was made with, so none can be dropped.
    const attempt = attemptFor(undefined, 'phone-diagnosis', 'slot-1')
    const first = { name: 'Asha Rao', email: 'asha@example.com' }
    const edited = { name: 'Asha R. Rao', email: 'asha@example.com' }
    const kept = withUnconfirmed(withUnconfirmed(withUnconfirmed(attempt, first), edited), first)
    expect(kept.unconfirmed).toEqual([first, edited])
    expect(kept.key).toBe(attempt.key)
  })

  it('makes v4 UUIDs the server accepts', () => {
    const keys = new Set(Array.from({ length: 50 }, newIdempotencyKey))
    expect(keys.size).toBe(50)
    for (const key of keys) expect(key).toMatch(UUID_V4)
  })
})

describe('draft storage', () => {
  it('round-trips the draft and clears it', () => {
    const store = new MemoryStorage()
    const draft = { name: 'Asha Rao', email: 'asha@example.com', attempt: attemptFor(undefined, 'phone-diagnosis', 's') }
    saveDraft(draft, store)
    expect(loadDraft(store)).toEqual(draft)
    clearDraft(store)
    expect(loadDraft(store)).toEqual({ name: '', email: '' })
  })

  it('ignores corrupt or tampered storage instead of crashing the form', () => {
    const store = new MemoryStorage()
    store.setItem('fixpoint.booking-draft', '{not json')
    expect(loadDraft(store)).toEqual({ name: '', email: '' })
    store.setItem('fixpoint.booking-draft', JSON.stringify({ name: 42, attempt: { key: 1 } }))
    expect(loadDraft(store)).toEqual({ name: '', email: '', attempt: undefined })
  })

  it('drops a stored attempt the server would reject, so retries never repeat a request that must fail', () => {
    const store = new MemoryStorage()
    const valid = withUnconfirmed(attemptFor(undefined, 'phone-diagnosis', 's'), { name: 'Asha', email: 'a@example.com' })
    const stored = (attempt: object) => {
      store.setItem('fixpoint.booking-draft', JSON.stringify({ name: 'Asha', email: 'a@example.com', attempt }))
      return loadDraft(store).attempt
    }
    expect(stored(valid)).toEqual(valid)
    expect(stored({ ...valid, key: 'abc' })).toBeUndefined() // not a UUID
    expect(stored({ ...valid, serviceId: 'screen-repair' })).toBeUndefined() // not a service
    expect(stored({ ...valid, unconfirmed: { name: 'Asha', email: 'a@example.com' } })).toBeUndefined() // old shape
  })

  it('works with no storage at all', () => {
    expect(loadDraft(null)).toEqual({ name: '', email: '' })
    expect(() => saveDraft({ name: 'a', email: 'b' }, null)).not.toThrow()
  })
})
