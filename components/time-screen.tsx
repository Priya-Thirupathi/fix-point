'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchSlots } from '@/lib/api-client'
import type { ServiceDTO, SlotDTO } from '@/lib/api-types'
import { formatInr } from '@/lib/format'
import { recoverLostBooking } from '@/lib/recover'
import {
  formatDayTile,
  formatLongDate,
  formatShortDate,
  formatShortDateTime,
  formatTime,
  groupByIstDay,
  istDayKey,
} from '@/lib/time'
import { BookingShell } from './booking-shell'
import { CalendarFullIcon, CheckIcon, RetryIcon, ServiceIcon } from './icons'
import { Alert } from './ui/alert'
import { Spinner } from './ui/spinner'
import { pageTitle, primaryButton, secondaryButton } from './ui/styles'

type Load =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; slots: SlotDTO[]; checkedAt: number; refreshing: boolean; failedRefresh: boolean }

const UNCERTAIN_NOTICE =
  "That time is no longer available, and we couldn't check whether your earlier request booked it. Reload this page in a moment before picking another time."

type TimeScreenProps = {
  service: ServiceDTO
  initialSlotId?: string
  /** Set when the details step sent the customer back because their time had gone. */
  unavailableNotice?: boolean
}

function url(path: string, params: Record<string, string | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value)
  const query = search.toString()
  return query ? `${path}?${query}` : path
}

/**
 * Screen 2: pick a time. Availability is fetched in the browser, so arriving here (including Back and
 * "See all times") always shows fresh availability, and the loading state is real rather than a mock.
 */
export function TimeScreen({ service, initialSlotId, unavailableNotice = false }: TimeScreenProps) {
  const router = useRouter()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [selectedSlotId, setSelectedSlotId] = useState<string | undefined>(initialSlotId)
  const [selectedDay, setSelectedDay] = useState<string | undefined>()
  // Set once the times have loaded: until then we can't say whether a lost reply did book the time.
  const [notice, setNotice] = useState<string | null>(null)
  const selectedRef = useRef(selectedSlotId)
  selectedRef.current = selectedSlotId
  const latestRequest = useRef(0)
  const recoveryChecked = useRef(false)

  const refresh = useCallback(async (mode: 'initial' | 'soft') => {
    const request = ++latestRequest.current
    if (mode === 'initial') setLoad({ status: 'loading' })
    else setLoad((current) => (current.status === 'ready' ? { ...current, refreshing: true, failedRefresh: false } : { status: 'loading' }))

    const result = await fetchSlots()
    if (request !== latestRequest.current) return // a newer check started: its answer wins
    if (result.kind === 'failed') {
      setLoad((current) =>
        current.status === 'ready' ? { ...current, refreshing: false, failedRefresh: true } : { status: 'error' },
      )
      return
    }

    const slots = result.slots
    // A booking whose reply was lost holds its own time: find it before telling the customer to pick another.
    let uncertain = false
    if (!recoveryChecked.current) {
      recoveryChecked.current = true
      const recovery = await recoverLostBooking(slots)
      if (recovery.kind === 'recovered') {
        router.replace(recovery.privateUrl)
        return // keep the loading state until the booking page replaces this one
      }
      if (request !== latestRequest.current) return
      uncertain = recovery.kind === 'unknown'
      if (uncertain) setNotice(UNCERTAIN_NOTICE)
      else if (unavailableNotice) setNotice('That time is no longer available. Nothing was booked for you, so pick another time below.')
    }

    const chosen = slots.find((slot) => slot.id === selectedRef.current)
    if (selectedRef.current && !chosen?.available) {
      // The time in the URL was booked (or has started) since it was chosen: say so instead of silently dropping it.
      setNotice(
        uncertain
          ? UNCERTAIN_NOTICE
          : chosen
            ? `${formatShortDateTime(chosen.startsAt)} was just booked by someone else. Pick another time.`
            : 'That time is no longer available. Pick another time.',
      )
      setSelectedSlotId(undefined)
      window.history.replaceState(null, '', url('/book/time', { service: service.id }))
    }
    setSelectedDay((day) => {
      const days = groupByIstDay(slots)
      if (chosen?.available) return istDayKey(chosen.startsAt)
      if (day && days.some((group) => group.key === day && group.items.some((slot) => slot.available))) return day
      return (days.find((group) => group.items.some((slot) => slot.available)) ?? days[0])?.key
    })
    setLoad({ status: 'ready', slots, checkedAt: Date.now(), refreshing: false, failedRefresh: false })
  }, [service.id, router, unavailableNotice])

  useEffect(() => {
    void refresh('initial')
  }, [refresh])

  const slots = load.status === 'ready' ? load.slots : []
  const days = groupByIstDay(slots)
  const selectedSlot = slots.find((slot) => slot.id === selectedSlotId && slot.available)
  const fullyBooked = load.status === 'ready' && !slots.some((slot) => slot.available)
  const dayGroup = days.find((group) => group.key === selectedDay)
  const detailsHref = selectedSlot ? url('/book/details', { service: service.id, slot: selectedSlot.id }) : undefined
  const serviceHref = url('/', { service: service.id, slot: selectedSlot?.id })

  function chooseSlot(slot: SlotDTO) {
    setSelectedSlotId(slot.id)
    setNotice(null)
    // Keep the choice in the URL (Back and reload restore it) without a server round trip.
    window.history.replaceState(null, '', url('/book/time', { service: service.id, slot: slot.id }))
  }

  const summaryLine = selectedSlot ? formatShortDateTime(selectedSlot.startsAt) : 'No time selected'
  const serviceLine = `${service.name} · ${formatInr(service.pricePaise)}`

  const nextButton = (label: string, extra = '') =>
    detailsHref ? (
      <Link href={detailsHref} className={`${primaryButton} ${extra}`}>
        {label}
      </Link>
    ) : (
      <button type="button" disabled className={`${primaryButton} ${extra}`}>
        {label}
      </button>
    )

  const footer = fullyBooked ? undefined : (
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col" aria-live="polite" aria-atomic="true">
        <span className="text-[16px] font-semibold">{summaryLine}</span>
        <span className="text-[13px] text-muted">{serviceLine}</span>
      </div>
      {nextButton('Next', 'px-7')}
    </div>
  )

  return (
    <BookingShell
      step={2}
      backHref={serviceHref}
      stepHrefs={{ 1: serviceHref }}
      wide
      footer={footer}
      footerOnDesktop="hidden"
    >
      <div className="flex flex-col gap-12 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-col gap-6 lg:flex-[999_1_560px] lg:gap-8">
          <div className="flex flex-col gap-2">
            <h1 className={pageTitle}>Select a time</h1>
            {load.status === 'loading' ? (
              <p role="status" className="text-[15px] text-muted lg:text-[16px]">
                Finding open times…
              </p>
            ) : (
              <p className="text-[15px] text-muted lg:text-[16px]">
                Times in India Standard Time (IST)<span className="hidden lg:inline">. Each appointment is 30 minutes.</span>
              </p>
            )}
          </div>

          {notice ? <Alert tone="warning" title={notice} live titleAs="p" /> : null}

          {load.status === 'loading' ? <LoadingSkeleton /> : null}

          {load.status === 'error' ? (
            <Alert
              tone="error"
              live
              title="We couldn't load open times"
              action={
                <button type="button" className={secondaryButton} onClick={() => void refresh('initial')}>
                  <RetryIcon size={16} />
                  Try again
                </button>
              }
            >
              Check your connection and try again. Nothing has been booked.
            </Alert>
          ) : null}

          {load.status === 'ready' ? (
            <div className="fade-in flex flex-col gap-6 lg:gap-8">
              {days.length > 0 ? (
                <DateTiles days={days} selectedDay={selectedDay} onSelect={setSelectedDay} />
              ) : null}

              {fullyBooked ? (
                <FullyBooked
                  checking={load.refreshing}
                  failed={load.failedRefresh}
                  checkedAt={load.checkedAt}
                  onCheckAgain={() => void refresh('soft')}
                />
              ) : dayGroup ? (
                <TimeChips
                  legend={formatLongDate(dayGroup.items[0]!.startsAt)}
                  slots={dayGroup.items}
                  selectedSlotId={selectedSlot?.id}
                  onSelect={chooseSlot}
                />
              ) : null}

              {fullyBooked ? (
                <p className="text-center text-[14px] leading-normal text-muted">
                  We didn&apos;t ask for your details, so there&apos;s nothing to re-enter later.
                </p>
              ) : (
                <p className="text-[14px] leading-normal text-muted">
                  Each appointment is 30 minutes. Crossed-out times are already booked.
                </p>
              )}
            </div>
          ) : null}

          {load.status === 'loading' ? (
            <p className="text-[14px] leading-normal text-muted">Your service choice is kept. This usually takes a second.</p>
          ) : null}
        </div>

        {/* Desktop summary card (phones use the sticky footer instead). */}
        {fullyBooked ? null : (
          <aside
            aria-label="Your booking"
            className="hidden flex-col gap-[18px] rounded-[20px] border border-line p-6 shadow-[0_8px_28px_rgba(0,0,0,0.07)] lg:sticky lg:top-8 lg:flex lg:max-w-[380px] lg:flex-[1_1_320px]"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-field bg-soft">
                <ServiceIcon serviceId={service.id} size={24} />
              </span>
              <span className="flex grow flex-col">
                <span className="text-[16px] font-semibold">{service.name}</span>
                <span className="text-[14px] text-muted">{service.durationMin} min · flat fee</span>
              </span>
              <Link href={serviceHref} className="text-[14px] font-semibold underline underline-offset-4">
                Change<span className="sr-only"> service</span>
              </Link>
            </div>
            <div className="h-px bg-divider" />
            <dl className="flex flex-col gap-2.5 text-[15px]" aria-live="polite" aria-atomic="true">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Date</dt>
                <dd className="font-semibold">{selectedSlot ? formatShortDate(selectedSlot.startsAt) : '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Time</dt>
                <dd className="font-semibold">{selectedSlot ? `${formatTime(selectedSlot.startsAt)} IST` : 'Choose a time'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Diagnosis fee</dt>
                <dd className="font-semibold">{formatInr(service.pricePaise)}</dd>
              </div>
            </dl>
            {nextButton('Next: your details', 'w-full')}
            <p className="text-center text-[13px] leading-normal text-muted">
              Free cancellation · No payment now
              <br />
              Repair quote given before any work
            </p>
          </aside>
        )}
      </div>
    </BookingShell>
  )
}

function DateTiles({
  days,
  selectedDay,
  onSelect,
}: {
  days: Array<{ key: string; items: SlotDTO[] }>
  selectedDay?: string
  onSelect: (day: string) => void
}) {
  return (
    <fieldset>
      <legend className="sr-only">Date</legend>
      {/* Three tiles fill the width; more days scroll sideways. */}
      <div className="-mx-1 grid auto-cols-[calc((100%-20px)/3)] grid-flow-col gap-2.5 overflow-x-auto p-1 lg:max-w-[480px] lg:auto-cols-[calc((100%-24px)/3)] lg:gap-3">
        {days.map(({ key, items }) => {
          const open = items.filter((slot) => slot.available).length
          const first = items[0]!.startsAt
          const tile = formatDayTile(first)
          const full = open === 0
          const status = full ? 'Full' : open === 1 ? '1 left' : `${open} open`
          return (
            <label
              key={key}
              className={
                'focus-ring-within relative flex flex-col items-center gap-1 rounded-[14px] border py-3 transition-colors duration-150 lg:py-3.5 ' +
                (full
                  ? 'cursor-not-allowed border-[#EFEFEF] bg-[#FAFAFA] text-muted'
                  : 'cursor-pointer border-line bg-white hover:border-[#A1A1AA] has-checked:border-accent has-checked:bg-accent has-checked:text-on-accent')
              }
            >
              <input
                type="radio"
                name="day"
                value={key}
                className="peer sr-only"
                checked={selectedDay === key && !full}
                disabled={full}
                onChange={() => onSelect(key)}
              />
              <span className="sr-only">
                {formatLongDate(first)}, {full ? 'fully booked' : open === 1 ? '1 time left' : `${open} times open`}
              </span>
              <span aria-hidden="true" className="text-[13px] font-medium text-muted peer-checked:text-on-accent/80">
                {tile.weekday}
              </span>
              <span aria-hidden="true" className="text-[22px] leading-none font-bold tracking-[-0.02em] lg:text-[24px]">
                {tile.day}
              </span>
              <span
                aria-hidden="true"
                className={
                  'text-[12px] ' +
                  (open === 1
                    ? 'font-semibold text-warning peer-checked:text-[#FCD34D]'
                    : 'text-muted peer-checked:text-on-accent/80')
                }
              >
                <span className="lg:hidden">{full || open === 1 ? status : tile.month}</span>
                <span className="hidden lg:inline">{status}</span>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function TimeChips({
  legend,
  slots,
  selectedSlotId,
  onSelect,
}: {
  legend: string
  slots: SlotDTO[]
  selectedSlotId?: string
  onSelect: (slot: SlotDTO) => void
}) {
  return (
    <fieldset>
      <legend className="pb-3 text-[15px] font-semibold lg:pb-3.5 lg:text-[16px]">{legend}</legend>
      <div className="grid grid-cols-2 gap-2.5 lg:max-w-[560px] lg:grid-cols-3 lg:gap-3">
        {slots.map((slot) => {
          const selected = slot.id === selectedSlotId
          return (
            <label
              key={slot.id}
              className={
                'focus-ring-within relative flex h-[52px] items-center justify-center gap-1.5 rounded-field border text-[16px] transition-[border-color,background-color,box-shadow] duration-150 lg:h-14 ' +
                (slot.available
                  ? 'cursor-pointer border-[#D4D4D8] font-medium hover:border-ink has-checked:border-accent has-checked:bg-soft has-checked:font-semibold has-checked:shadow-[inset_0_0_0_1px_var(--accent)]'
                  : 'cursor-not-allowed border-[#EFEFEF] bg-[#FAFAFA] font-medium text-[#707070] line-through')
              }
            >
              <input
                type="radio"
                name="slot"
                value={slot.id}
                className="sr-only"
                checked={selected}
                disabled={!slot.available}
                onChange={() => onSelect(slot)}
              />
              {selected ? <CheckIcon size={16} /> : null}
              {formatTime(slot.startsAt)}
              {slot.available ? null : <span className="sr-only">, booked</span>}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function FullyBooked({
  checking,
  failed,
  checkedAt,
  onCheckAgain,
}: {
  checking: boolean
  failed: boolean
  checkedAt: number
  onCheckAgain: () => void
}) {
  return (
    <section
      role="status"
      className="flex flex-col items-center gap-3 rounded-card bg-[#F7F7F8] px-3 py-8 text-center"
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
        <CalendarFullIcon size={26} />
      </span>
      <h2 className="text-[20px] font-bold tracking-[-0.02em]">Fully booked for now</h2>
      <p className="max-w-[34ch] text-[15px] leading-normal text-[#555555]">
        Every open time is taken. When someone cancels, their time opens up again here.
      </p>
      <button
        type="button"
        className={`${secondaryButton} mt-1`}
        onClick={checking ? undefined : onCheckAgain}
        aria-disabled={checking || undefined}
      >
        {checking ? <Spinner className="size-4" /> : <RetryIcon size={16} />}
        {checking ? 'Checking…' : 'Check again'}
      </button>
      <p className="text-[13px] text-muted">
        {failed
          ? "Couldn't check just now. Try again in a moment."
          : `Last checked ${formatTime(new Date(checkedAt))} IST`}
      </p>
    </section>
  )
}

function LoadingSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6 motion-safe:animate-pulse">
      <div className="grid grid-cols-3 gap-2.5 lg:max-w-[480px] lg:gap-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="h-[84px] rounded-[14px] bg-[#F2F2F3]" />
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <div className="h-4 w-40 rounded-md bg-[#F2F2F3]" />
        <div className="grid grid-cols-2 gap-2.5 lg:max-w-[560px] lg:grid-cols-3 lg:gap-3">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="h-[52px] rounded-field bg-[#F2F2F3] lg:h-14" />
          ))}
        </div>
      </div>
    </div>
  )
}

