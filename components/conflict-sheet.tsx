'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { UnavailableCode } from '@/lib/api-client'
import type { SlotDTO } from '@/lib/api-types'
import { formatDayTile, formatRelativeDay, formatShortDateTime, formatTime, istDayKey } from '@/lib/time'
import { ClockIcon } from './icons'
import { Spinner } from './ui/spinner'
import { primaryButton, textButton } from './ui/styles'

type ConflictSheetProps = {
  open: boolean
  code: UnavailableCode
  /** The time the customer tried to book. */
  lostSlot: SlotDTO
  /** The closest open times; null while they're still being looked up. */
  alternatives: SlotDTO[] | null
  busy: boolean
  allTimesHref: string
  onBook: (slot: SlotDTO) => void
  onClose: () => void
}

const COPY: Record<UnavailableCode, { title: (time: string) => string; reason: string }> = {
  SLOT_TAKEN: {
    title: (time) => `${time} was just booked`,
    reason: 'Someone booked it a moment before you, so nothing was booked for you.',
  },
  SLOT_IN_PAST: {
    title: (time) => `${time} has already started`,
    reason: "It's too late to book that time, so nothing was booked for you.",
  },
  SLOT_NOT_FOUND: {
    title: () => 'That time is no longer offered',
    reason: 'It was removed from the schedule, so nothing was booked for you.',
  },
}

/**
 * Screen 3b. A modal <dialog> over the kept form: showModal() gives focus containment, Escape, an inert
 * background and the backdrop natively, so there is no focus-trap code to get wrong.
 */
export function ConflictSheet({
  open,
  code,
  lostSlot,
  alternatives,
  busy,
  allTimesHref,
  onBook,
  onClose,
}: ConflictSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [chosenId, setChosenId] = useState<string | undefined>(alternatives?.[0]?.id)

  // Preselect the nearest time whenever a new set of alternatives arrives.
  useEffect(() => setChosenId(alternatives?.[0]?.id), [alternatives])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const chosen = alternatives?.find((slot) => slot.id === chosenId)
  const copy = COPY[code]
  const chosenLabel = chosen
    ? istDayKey(chosen.startsAt) === istDayKey(lostSlot.startsAt)
      ? formatTime(chosen.startsAt)
      : `${formatDayTile(chosen.startsAt).weekday} ${formatTime(chosen.startsAt)}`
    : ''

  return (
    <dialog
      ref={dialogRef}
      className="sheet"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
      aria-describedby="sheet-desc"
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault()
      }}
      onClick={(event) => {
        // A tap on the backdrop (the dialog element itself, outside the content box) closes the sheet.
        if (event.target === event.currentTarget && !busy) dialogRef.current?.close()
      }}
    >
      <div className="flex flex-col gap-5 px-6 pt-3 pb-[max(2rem,env(safe-area-inset-bottom))] lg:pt-6">
        <div aria-hidden="true" className="h-[5px] w-10 self-center rounded-full bg-[#D4D4D8] lg:hidden" />
        <div className="flex flex-col gap-2.5 pt-1">
          <span className="flex size-12 items-center justify-center rounded-full bg-warning-bg text-[#92400E]">
            <ClockIcon size={24} />
          </span>
          <h2 id="sheet-title" className="text-[22px] leading-[1.25] font-bold tracking-[-0.02em]">
            {copy.title(formatTime(lostSlot.startsAt))}
          </h2>
          <p id="sheet-desc" className="text-[15px] leading-normal text-[#555555]">
            {copy.reason} Your name and email are saved
            {alternatives && alternatives.length === 0 ? '.' : ' — pick another time.'}
          </p>
        </div>

        {alternatives === null ? (
          <p role="status" className="flex items-center gap-2.5 text-[15px] text-muted">
            <Spinner className="size-4" />
            Finding the closest open times…
          </p>
        ) : alternatives.length === 0 ? (
          <p className="rounded-card bg-[#F7F7F8] p-4 text-[15px] leading-normal text-[#555555]">
            Every other time is booked right now. When someone cancels, their time opens up again.
          </p>
        ) : (
          <fieldset className="flex flex-col gap-2.5">
            <legend className="pb-2.5 text-[14px] font-semibold text-[#555555]">Closest open times</legend>
            {alternatives.map((slot) => (
              <label
                key={slot.id}
                className={
                  'flex h-[60px] cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-line px-[18px] ' +
                  'transition-[border-color,box-shadow] duration-150 hover:border-[#A1A1AA] ' +
                  'has-checked:border-accent has-checked:shadow-[inset_0_0_0_1px_var(--accent)]'
                }
              >
                <span className="flex flex-col">
                  <span className="text-[16px] font-semibold">{formatShortDateTime(slot.startsAt)}</span>
                  <span className="text-[13px] text-muted">{formatRelativeDay(slot.startsAt, lostSlot.startsAt)}</span>
                </span>
                <input
                  type="radio"
                  name="alternative"
                  value={slot.id}
                  checked={slot.id === chosenId}
                  onChange={() => setChosenId(slot.id)}
                  className="size-[22px] shrink-0 cursor-pointer accent-[var(--accent)]"
                />
              </label>
            ))}
          </fieldset>
        )}

        <div className="flex flex-col gap-1.5">
          {chosen ? (
            <button
              type="button"
              className={`${primaryButton} w-full`}
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) onBook(chosen)
              }}
            >
              {busy ? <Spinner /> : null}
              {busy ? 'Booking…' : `Book ${chosenLabel} instead`}
            </button>
          ) : null}
          <Link
            href={allTimesHref}
            className={alternatives && alternatives.length === 0 ? `${primaryButton} w-full` : `${textButton} h-12`}
          >
            See all times
          </Link>
        </div>
      </div>
    </dialog>
  )
}
