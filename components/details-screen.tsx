'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createBooking, fetchSlots, type UnavailableCode } from '@/lib/api-client'
import type { ServiceDTO, SlotDTO } from '@/lib/api-types'
import { pickNearest } from '@/lib/booking/nearest'
import { createBookingSchema, fieldErrorsOf } from '@/lib/booking/schema'
import {
  attemptFor,
  clearDraft,
  loadDraft,
  newIdempotencyKey,
  sameDetails,
  saveDraft,
  withUnconfirmed,
  type Attempt,
  type Draft,
} from '@/lib/draft'
import { formatInr } from '@/lib/format'
import { formatShortDateTime } from '@/lib/time'
import { BookingShell } from './booking-shell'
import { ConflictSheet } from './conflict-sheet'
import { RetryIcon, ShieldCheckIcon } from './icons'
import { Alert } from './ui/alert'
import { Field } from './ui/field'
import { Spinner } from './ui/spinner'
import { card, pageTitle, primaryButton } from './ui/styles'

const FORM_ID = 'details-form'
const detailsSchema = createBookingSchema.pick({ name: true, email: true })

type Errors = { name?: string; email?: string }
type Unavailable = { code: UnavailableCode; slot: SlotDTO; alternatives: SlotDTO[] | null }

/** Shown under the struck-through time once the sheet is closed; the sheet itself explains each case in full. */
const GONE_LABEL: Record<UnavailableCode, string> = {
  SLOT_TAKEN: 'Just booked by someone else',
  SLOT_IN_PAST: 'This time has already started',
  SLOT_NOT_FOUND: 'No longer offered',
}

type DetailsScreenProps = { service: ServiceDTO; slot: SlotDTO }

function url(path: string, params: Record<string, string>): string {
  return `${path}?${new URLSearchParams(params).toString()}`
}

/**
 * Screen 3: name and email, then book. Every failure keeps what was typed: a taken time opens the
 * alternatives sheet (3b), a server or network failure shows a retry that reuses the same idempotency key (3c).
 */
export function DetailsScreen({ service, slot: initialSlot }: DetailsScreenProps) {
  const router = useRouter()
  const [slot, setSlot] = useState(initialSlot)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // How many times in a row the outcome was unknown; each new failure moves focus to the alert so it's announced.
  const [failures, setFailures] = useState(0)
  const failed = failures > 0
  const [unavailable, setUnavailable] = useState<Unavailable | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const inFlight = useRef(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const alertRef = useRef<HTMLElement>(null)
  // The attempt also lives here, so retries keep their key when sessionStorage is unavailable (storage blocked).
  const attemptRef = useRef<Attempt | undefined>(undefined)

  // Restore what was typed earlier in this tab (Back, Edit, a reload, or recovering from an error).
  useEffect(() => {
    const draft = loadDraft()
    setName((current) => current || draft.name)
    setEmail((current) => current || draft.email)
  }, [])

  useEffect(() => {
    if (failures > 0) alertRef.current?.focus()
  }, [failures])

  function keep(draft: Draft) {
    attemptRef.current = draft.attempt
    saveDraft(draft)
  }

  function remember(next: { name?: string; email?: string }) {
    const draft = loadDraft()
    saveDraft({ ...draft, name: next.name ?? name, email: next.email ?? email })
  }

  function validate(values: { name: string; email: string }): Errors {
    const result = detailsSchema.safeParse(values)
    return result.success ? {} : (fieldErrorsOf(result.error) as Errors)
  }

  function onFieldChange(field: 'name' | 'email', value: string) {
    if (field === 'name') setName(value)
    else setEmail(value)
    remember({ [field]: value })
    // After a failed submit, re-check as they type so each error clears the moment it's fixed.
    if (submitted) setErrors(validate({ name, email, [field]: value }))
  }

  async function book(target: SlotDTO) {
    if (inFlight.current) return // a double-click: the first request is already on its way

    const fieldErrors = validate({ name, email })
    setSubmitted(true)
    setErrors(fieldErrors)
    if (fieldErrors.name || fieldErrors.email) {
      setSheetOpen(false)
      ;(fieldErrors.name ? nameRef : emailRef).current?.focus()
      return
    }

    inFlight.current = true
    setSubmitting(true)

    // One idempotency key per service + slot: a retry or a double-click reuses it, a new time gets a new one.
    let attempt = attemptFor(loadDraft().attempt ?? attemptRef.current, service.id, target.id)
    keep({ name, email, attempt })
    const send = (details: { name: string; email: string }) =>
      createBooking({ serviceId: service.id, slotId: target.id, ...details, idempotencyKey: attempt.key })

    let outcome = await send({ name, email })
    // The key already booked with other details: an earlier request whose answer never arrived. The server returns
    // that booking only for the exact details it was made with, so try each set sent with an unknown outcome.
    for (const earlier of attempt.unconfirmed ?? []) {
      if (outcome.kind !== 'keyReused') break
      if (!sameDetails(earlier, { name, email })) outcome = await send(earlier)
    }

    switch (outcome.kind) {
      case 'booked':
        clearDraft()
        router.replace(outcome.privateUrl)
        return // stay "in flight" until the confirmation page replaces this one

      case 'unavailable': {
        // Definite: this key booked nothing, so no earlier request did either.
        attempt = { ...attempt, unconfirmed: undefined }
        keep({ name, email, attempt })
        setFailures(0)
        setUnavailable({ code: outcome.code, slot: target, alternatives: outcome.alternatives })
        setSheetOpen(true)
        if (outcome.alternatives === null) void findAlternatives(target)
        break
      }

      case 'invalid':
        setSheetOpen(false) // a field behind the modal sheet can't take focus
        setErrors({ name: outcome.fields.name, email: outcome.fields.email })
        if (outcome.fields.name || outcome.fields.email) (outcome.fields.name ? nameRef : emailRef).current?.focus()
        else setFailures((count) => count + 1) // rejected something the customer can't fix (e.g. a tampered slot id)
        break

      case 'keyReused':
        // None of the details we kept made the booking: start a fresh attempt and let them try again.
        keep({ name, email, attempt: { ...attempt, key: newIdempotencyKey(), unconfirmed: undefined } })
        setFailures((count) => count + 1)
        break

      case 'failed':
        // The booking may or may not exist. Keep the key and every set of details sent, so "Try again" is safe.
        keep({ name, email, attempt: withUnconfirmed(attempt, { name, email }) })
        setSheetOpen(false)
        setFailures((count) => count + 1)
        break
    }
    inFlight.current = false
    setSubmitting(false)
  }

  /** SLOT_IN_PAST and SLOT_NOT_FOUND don't carry alternatives, so rank the current open times here. */
  async function findAlternatives(lost: SlotDTO) {
    const result = await fetchSlots()
    const alternatives = result.kind === 'ok' ? pickNearest(result.slots, lost) : []
    setUnavailable((current) => (current && current.slot.id === lost.id ? { ...current, alternatives } : current))
  }

  function bookAlternative(alternative: SlotDTO) {
    setSlot(alternative)
    window.history.replaceState(null, '', url('/book/details', { service: service.id, slot: alternative.id }))
    void book(alternative)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    // The chosen time is known to be gone: show the alternatives again rather than asking the server.
    if (unavailable && unavailable.slot.id === slot.id) {
      setSheetOpen(true)
      return
    }
    void book(slot)
  }

  const slotGone = unavailable?.slot.id === slot.id
  const timeHref = url('/book/time', slotGone ? { service: service.id } : { service: service.id, slot: slot.id })
  const serviceHref = url('/', { service: service.id, slot: slot.id })
  const when = `${formatShortDateTime(slot.startsAt)} IST`
  const what = `${service.name} · ${formatInr(service.pricePaise)}`

  const footer = (
    <div className="flex flex-col gap-2.5">
      <button
        type="submit"
        form={FORM_ID}
        className={`${primaryButton} w-full`}
        aria-disabled={submitting || undefined}
      >
        {submitting ? <Spinner /> : failed ? <RetryIcon size={18} /> : null}
        {submitting ? 'Booking…' : failed ? 'Try again' : slotGone ? 'Choose another time' : 'Book appointment'}
      </button>
      {failed ? null : <p className="text-center text-[13px] text-muted">Free cancellation · No payment now</p>}
    </div>
  )

  return (
    <BookingShell step={3} backHref={timeHref} stepHrefs={{ 1: serviceHref, 2: timeHref }} footer={footer}>
      <div className="flex flex-col gap-6">
        {failed ? (
          <Alert ref={alertRef} tone="error" live titleAs="h1" title="We couldn't confirm your booking">
            Our server didn&apos;t respond, so this booking isn&apos;t confirmed. Your details are saved, so you can just
            try again.
          </Alert>
        ) : (
          <h1 className={pageTitle}>Confirm and book</h1>
        )}

        {failed ? (
          <section aria-label="Your appointment" className={`${card} flex flex-col gap-0.5 px-5 py-4`}>
            <span className="text-[16px] font-semibold">{when}</span>
            <span className="text-[14px] text-muted">{what}</span>
          </section>
        ) : (
          <section aria-label="Your appointment" className={`${card} flex flex-col gap-3.5 px-5 py-[18px]`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-[13px] text-muted">Date &amp; time</span>
                <span className={`text-[16px] font-semibold ${slotGone ? 'text-muted line-through' : ''}`}>{when}</span>
                {slotGone && unavailable ? (
                  <span className="text-[13px] font-semibold text-warning">{GONE_LABEL[unavailable.code]}</span>
                ) : null}
              </div>
              <Link href={timeHref} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-end text-[15px] font-semibold underline underline-offset-4">
                Edit<span className="sr-only"> date and time</span>
              </Link>
            </div>
            <div className="h-px bg-divider" />
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-[13px] text-muted">Service</span>
                <span className="text-[16px] font-semibold">{what}</span>
              </div>
              <Link href={serviceHref} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-end text-[15px] font-semibold underline underline-offset-4">
                Edit<span className="sr-only"> service</span>
              </Link>
            </div>
          </section>
        )}

        <form id={FORM_ID} noValidate onSubmit={onSubmit} className="flex flex-col gap-5" aria-busy={submitting}>
          <Field
            ref={nameRef}
            id="name"
            label="Full name"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            maxLength={120}
            value={name}
            readOnly={submitting}
            error={errors.name}
            onChange={(event) => onFieldChange('name', event.target.value)}
          />
          <Field
            ref={emailRef}
            id="email"
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={254}
            value={email}
            readOnly={submitting}
            error={errors.email}
            onChange={(event) => onFieldChange('email', event.target.value)}
          />
          {failed ? (
            <p className="flex gap-2 text-[13px] leading-normal text-muted">
              <ShieldCheckIcon size={16} className="mt-0.5 shrink-0 text-success" />
              <span>
                Trying again is safe. If your first request did go through, we&apos;ll show that booking instead of making
                a second one.
              </span>
            </p>
          ) : (
            <p className="text-[13px] leading-normal text-muted">
              We&apos;ll only use your email for this booking. No account needed.
            </p>
          )}
        </form>

        <p role="status" className="sr-only">
          {submitting ? 'Booking your appointment…' : ''}
        </p>
      </div>

      {unavailable ? (
        <ConflictSheet
          open={sheetOpen}
          code={unavailable.code}
          lostSlot={unavailable.slot}
          alternatives={unavailable.alternatives}
          busy={submitting}
          allTimesHref={url('/book/time', { service: service.id })}
          onBook={bookAlternative}
          onClose={() => setSheetOpen(false)}
        />
      ) : null}
    </BookingShell>
  )
}
