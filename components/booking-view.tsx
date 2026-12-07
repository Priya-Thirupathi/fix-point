'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { cancelBooking } from '@/lib/api-client'
import type { BookingDTO } from '@/lib/api-types'
import { firstName, formatInr } from '@/lib/format'
import { buildIcs } from '@/lib/ics'
import { formatShortDateTime, formatTimeRange } from '@/lib/time'
import { Brand } from './brand'
import { CalendarIcon, CheckIcon, CloseIcon, CopyIcon } from './icons'
import { Spinner } from './ui/spinner'
import { card, pageTitle, primaryButton, textButton } from './ui/styles'

type BookingViewProps = {
  booking: BookingDTO
  token: string
  /** Scheme and host the page was served from, for the full private link. */
  origin: string
  /** False once the appointment has started (the server refuses to cancel it then). */
  canCancel: boolean
}

/** Screens 4 and 5: the private booking page, the customer's single source of truth for this booking. */
export function BookingView({ booking: initial, token, origin, canCancel }: BookingViewProps) {
  const [booking, setBooking] = useState(initial)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const justCancelled = useRef(false)
  const cancelled = booking.status === 'CANCELLED'

  function onCancelled(next: BookingDTO) {
    justCancelled.current = true
    setBooking(next)
  }

  // Runs after React has rendered the cancelled view, so the ref points at its heading. (A requestAnimationFrame
  // could fire before that render and focus the old heading, which then unmounts and drops focus.)
  useEffect(() => {
    if (!justCancelled.current) return
    justCancelled.current = false
    window.scrollTo({ top: 0 })
    // Move focus to the new heading so screen readers announce the changed state.
    headingRef.current?.focus()
  }, [booking.status])

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="hidden border-b border-divider lg:block">
        <div className="mx-auto flex h-[68px] max-w-[1120px] items-center px-8">
          <Brand />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col px-6 lg:max-w-[560px] lg:py-12">
        {cancelled ? (
          <CancelledView booking={booking} headingRef={headingRef} />
        ) : (
          <ConfirmedView
            booking={booking}
            token={token}
            origin={origin}
            canCancel={canCancel}
            headingRef={headingRef}
            onCancelled={onCancelled}
          />
        )}
      </main>
    </div>
  )
}

type HeadingRef = React.RefObject<HTMLHeadingElement | null>

function ConfirmedView({
  booking,
  token,
  origin,
  canCancel,
  headingRef,
  onCancelled,
}: Omit<BookingViewProps, 'booking'> & { booking: BookingDTO; headingRef: HeadingRef; onCancelled: (b: BookingDTO) => void }) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const fee = formatInr(booking.pricePaise)
  const device = booking.service.id === 'laptop-diagnosis' ? 'laptop' : 'phone'

  function addToCalendar() {
    const ics = buildIcs({
      uid: `${booking.reference}@fixpoint.example`,
      start: new Date(booking.slot.startsAt),
      end: new Date(booking.slot.endsAt),
      summary: `${booking.service.name} at FixPoint`,
      // The private link is left out on purpose: calendars sync and get shared, and the link grants access.
      description: `Confirmation ${booking.reference}. Diagnosis fee ${fee}, paid at the shop. No repair work starts without your OK. To view or cancel, open your private booking link.`,
      location: 'FixPoint',
      createdAt: new Date(booking.createdAt),
    })
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `fixpoint-${booking.reference}.ics`
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="flex flex-1 flex-col gap-[18px] pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:pt-0">
      <div className="flex flex-col items-center gap-2.5 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-success text-white">
          <CheckIcon size={32} />
        </span>
        <h1 ref={headingRef} tabIndex={-1} className={`${pageTitle} focus-visible:outline-none`}>
          You&apos;re all set, {firstName(booking.customerName)}
        </h1>
        <p className="text-[15px] text-[#555555]">Your appointment is confirmed.</p>
      </div>

      <section aria-label="Booking details" className={`${card} overflow-hidden shadow-[0_4px_16px_rgba(0,0,0,0.06)]`}>
        <div className="flex flex-col gap-0.5 bg-[#F7F7F8] px-5 py-[18px]">
          <span className="text-[20px] font-bold tracking-[-0.02em]">{formatShortDateTime(booking.slot.startsAt)}</span>
          <span className="text-[14px] text-[#555555]">
            {formatTimeRange(booking.slot.startsAt, booking.slot.endsAt)} · {booking.durationMin} min
          </span>
        </div>
        <dl className="px-5 pt-1.5 pb-2 text-[15px]">
          <Row label="Service" value={booking.service.name} />
          <Row label="Diagnosis fee" value={fee} />
          <Row label="Confirmation" value={booking.reference} last />
        </dl>
      </section>

      <PrivateLink token={token} origin={origin} />

      <section aria-labelledby="next-heading" className="flex flex-col gap-2">
        <h2 id="next-heading" className="text-[16px] font-semibold">
          What&apos;s next
        </h2>
        <p className="text-[14px] leading-[1.55] text-[#555555]">
          Bring your {device} and charger. We&apos;ll diagnose it in about 30 minutes and give you a repair quote — no
          work starts without your OK. You&apos;ll pay the {fee} diagnosis fee at the shop.
        </p>
      </section>

      <div className="mt-auto flex flex-col gap-1.5 pt-2">
        <button type="button" className={`${primaryButton} w-full`} onClick={addToCalendar}>
          <CalendarIcon size={18} />
          Add to calendar
        </button>
        {canCancel ? (
          <button type="button" className={`${textButton} h-[46px]`} onClick={() => setConfirmOpen(true)}>
            Cancel booking
          </button>
        ) : (
          <p className="pt-2 text-center text-[13px] leading-normal text-muted">
            This appointment has started, so it can no longer be cancelled online.
          </p>
        )}
      </div>

      <CancelDialog
        open={confirmOpen}
        booking={booking}
        token={token}
        onClose={() => setConfirmOpen(false)}
        onCancelled={(next) => {
          setConfirmOpen(false)
          onCancelled(next)
        }}
      />
    </div>
  )
}

function Row({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-2.5 ${last ? '' : 'border-b border-divider'}`}>
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  )
}

function PrivateLink({ token, origin }: { token: string; origin: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const inputRef = useRef<HTMLInputElement>(null)
  const fullUrl = `${origin}/b/${token}`
  const shown = `${origin.replace(/^https?:\/\//, '')}/b/${token.slice(0, 5)}…${token.slice(-4)}`

  useEffect(() => {
    if (state !== 'copied') return
    const timer = setTimeout(() => setState('idle'), 2500)
    return () => clearTimeout(timer)
  }, [state])

  async function copy() {
    try {
      // The Clipboard API only exists on https and localhost.
      await navigator.clipboard.writeText(fullUrl)
      setState('copied')
    } catch {
      // Plain-http LAN address or permission denied: show the whole link selected, ready to copy by hand.
      setState('manual')
      requestAnimationFrame(() => inputRef.current?.select())
    }
  }

  return (
    <section aria-labelledby="link-heading" className="flex flex-col gap-2.5">
      <h2 id="link-heading" className="text-[16px] font-semibold">
        Your private booking link
      </h2>
      {state === 'manual' ? (
        <input
          ref={inputRef}
          readOnly
          value={fullUrl}
          aria-label="Your private booking link"
          onFocus={(event) => event.currentTarget.select()}
          className="h-[52px] w-full rounded-field bg-soft px-4 text-[14px] text-[#3F3F46]"
        />
      ) : (
        <div className="flex h-[52px] items-center gap-2 rounded-field bg-soft pr-1.5 pl-4">
          <span className="min-w-0 grow truncate text-[14px] text-[#3F3F46]" aria-hidden="true">
            {shown}
          </span>
          <button
            type="button"
            onClick={copy}
            className={
              'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-[14px] font-semibold shadow-[0_1px_3px_rgba(0,0,0,0.12)] transition-colors ' +
              (state === 'copied' ? 'text-success' : 'text-ink hover:bg-[#FAFAFA]')
            }
          >
            {state === 'copied' ? <CheckIcon size={14} strokeWidth={3} /> : <CopyIcon size={14} />}
            {state === 'copied' ? 'Copied' : 'Copy link'}
          </button>
        </div>
      )}
      <p role="status" className="sr-only">
        {state === 'copied' ? 'Link copied' : state === 'manual' ? 'Copy the selected link' : ''}
      </p>
      <p className="text-[13px] leading-normal text-muted">
        {state === 'manual' ? 'Copy the link above to keep it. ' : 'Use it to view or cancel. '}
        Anyone with this link can do the same, so don&apos;t share it.
      </p>
    </section>
  )
}

function CancelDialog({
  open,
  booking,
  token,
  onClose,
  onCancelled,
}: {
  open: boolean
  booking: BookingDTO
  token: string
  onClose: () => void
  onCancelled: (next: BookingDTO) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      setError(null)
      dialog.showModal()
      // Start on the safe choice. Not `autoFocus`: React only writes that attribute in server HTML, so after a
      // client-side navigation (straight from booking) showModal() would focus "Yes, cancel booking" instead.
      keepRef.current?.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  async function confirm() {
    if (busy) return
    setBusy(true)
    setError(null)
    const outcome = await cancelBooking(token)
    setBusy(false)
    if (outcome.kind === 'cancelled') onCancelled(outcome.booking)
    else if (outcome.kind === 'alreadyStarted') setError('This appointment has already started, so it can no longer be cancelled.')
    else if (outcome.kind === 'notFound') setError("We couldn't find this booking. Reload the page and try again.")
    // No answer: the cancellation may or may not have gone through. Cancelling again is safe either way.
    else setError("Our server didn't respond, so we can't confirm the cancellation. Trying again is safe.")
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet"
      aria-labelledby="cancel-title"
      aria-describedby="cancel-desc"
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) dialogRef.current?.close()
      }}
    >
      <div className="flex flex-col gap-5 px-6 pt-3 pb-[max(2rem,env(safe-area-inset-bottom))] lg:pt-6">
        <div aria-hidden="true" className="h-[5px] w-10 self-center rounded-full bg-[#D4D4D8] lg:hidden" />
        <div className="flex flex-col gap-2.5 pt-1">
          <h2 id="cancel-title" className="text-[22px] leading-[1.25] font-bold tracking-[-0.02em]">
            Cancel this booking?
          </h2>
          <p id="cancel-desc" className="text-[15px] leading-normal text-[#555555]">
            {formatShortDateTime(booking.slot.startsAt)} will be released for other customers. There&apos;s no fee for
            cancelling.
          </p>
        </div>
        {error ? (
          <p role="alert" className="rounded-field border border-[#FBCACA] bg-[#FEF2F2] p-3.5 text-[14px] leading-normal text-[#7F0A12]">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            className={`${primaryButton} w-full bg-error hover:bg-[#8F0B15]`}
            aria-disabled={busy || undefined}
            onClick={confirm}
          >
            {busy ? <Spinner /> : null}
            {busy ? 'Cancelling…' : 'Yes, cancel booking'}
          </button>
          <button
            ref={keepRef}
            type="button"
            className={`${textButton} h-12`}
            onClick={() => {
              if (!busy) dialogRef.current?.close()
            }}
          >
            Keep my booking
          </button>
        </div>
      </div>
    </dialog>
  )
}

function CancelledView({ booking, headingRef }: { booking: BookingDTO; headingRef: HeadingRef }) {
  return (
    <div className="flex flex-1 flex-col gap-6 pt-10 pb-[max(2rem,env(safe-area-inset-bottom))] lg:pt-0">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-soft text-[#3F3F46]">
          <CloseIcon size={28} strokeWidth={2.4} />
        </span>
        <h1 ref={headingRef} tabIndex={-1} className={`${pageTitle} focus-visible:outline-none`}>
          Booking cancelled
        </h1>
        <p className="text-[15px] leading-normal text-[#555555]">
          No fee was charged. This time is now open for other customers.
        </p>
      </div>

      <section aria-label="Cancelled booking" className={`${card} overflow-hidden`}>
        <div className="flex flex-col items-start gap-1.5 bg-[#F7F7F8] px-5 py-[18px]">
          <span className="rounded-full bg-line px-2.5 py-1 text-[12px] font-semibold text-[#27272A]">Cancelled</span>
          <div className="flex flex-col gap-0.5">
            <span className="text-[20px] font-bold tracking-[-0.02em] text-muted line-through">
              <span className="sr-only">Was: </span>
              {formatShortDateTime(booking.slot.startsAt)}
            </span>
            <span className="text-[14px] text-[#555555]">{booking.service.name}</span>
          </div>
        </div>
        <dl className="px-5 pt-1.5 pb-2 text-[15px]">
          {booking.cancelledAt ? <Row label="Cancelled on" value={formatShortDateTime(booking.cancelledAt)} /> : null}
          <Row label="Fee" value={formatInr(0)} />
          <Row label="Confirmation" value={booking.reference} last />
        </dl>
      </section>

      <p className="text-center text-[13px] leading-normal text-muted">
        This link keeps showing the cancelled booking as your record.
      </p>

      <Link href={`/?service=${booking.service.id}`} className={`${primaryButton} mt-auto w-full`}>
        Book a new appointment
      </Link>
    </div>
  )
}
