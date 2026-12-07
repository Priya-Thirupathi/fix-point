'use client'

import Form from 'next/form'
import { useState } from 'react'
import type { ServiceDTO, ServiceId } from '@/lib/api-types'
import { formatInr } from '@/lib/format'
import { BookingShell } from './booking-shell'
import { InfoIcon, ServiceIcon } from './icons'
import { pageTitle, primaryButton } from './ui/styles'

const FORM_ID = 'service-form'

type ServiceScreenProps = {
  services: ServiceDTO[]
  initialServiceId: ServiceId
  /** A time already chosen (the customer came back to change the service): carried forward to the next step. */
  slotId?: string
}

/**
 * Screen 1: choose a diagnosis. A plain GET form to /book/time, so it works before JavaScript loads;
 * next/form turns the submit into a client-side navigation once it has.
 */
export function ServiceScreen({ services, initialServiceId, slotId }: ServiceScreenProps) {
  const [selectedId, setSelectedId] = useState<ServiceId>(initialServiceId)
  const selected = services.find((service) => service.id === selectedId) ?? services[0]!

  const footer = (
    <div className="flex items-center justify-between gap-4">
      <div className="flex flex-col" aria-live="polite">
        <span className="text-[16px] font-semibold">{formatInr(selected.pricePaise)}</span>
        <span className="text-[13px] text-muted">
          {selected.name.split(' ')[0]} · {selected.durationMin} min
        </span>
      </div>
      <button type="submit" form={FORM_ID} className={primaryButton}>
        Continue
      </button>
    </div>
  )

  return (
    <BookingShell step={1} footer={footer}>
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-2">
          <h1 className={pageTitle}>What can we help with?</h1>
          <p className="text-[16px] leading-normal text-muted">Choose a diagnosis. You&apos;ll see open times next.</p>
        </div>

        <Form id={FORM_ID} action="/book/time" className="flex flex-col gap-7">
          <fieldset className="flex flex-col gap-3.5">
            <legend className="sr-only">Repair service</legend>
            {services.map((service) => (
              <label
                key={service.id}
                className={
                  'focus-ring-within relative flex cursor-pointer items-start gap-4 rounded-card border border-line bg-white p-5 ' +
                  'transition-[border-color,box-shadow] duration-150 hover:border-[#A1A1AA] ' +
                  'has-checked:border-accent has-checked:shadow-[inset_0_0_0_1px_var(--accent),0_6px_20px_rgba(0,0,0,0.08)]'
                }
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-field bg-soft">
                  <ServiceIcon serviceId={service.id} size={24} />
                </span>
                <span className="flex grow flex-col gap-1">
                  <span className="text-[17px] font-semibold">{service.name}</span>
                  <span className="text-[14px] leading-[1.45] text-muted">{service.description}</span>
                  <span className="mt-1.5 text-[15px]">
                    <strong className="font-semibold">{formatInr(service.pricePaise)}</strong>
                    <span className="text-muted"> · {service.durationMin} min</span>
                  </span>
                </span>
                <input
                  type="radio"
                  name="service"
                  value={service.id}
                  checked={selectedId === service.id}
                  onChange={() => setSelectedId(service.id)}
                  className="mt-0.5 size-[22px] shrink-0 cursor-pointer accent-[var(--accent)] focus-visible:outline-none"
                />
              </label>
            ))}
          </fieldset>
          {slotId ? <input type="hidden" name="slot" value={slotId} /> : null}

          <p className="flex gap-2 text-[13px] leading-normal text-muted">
            <InfoIcon size={16} className="mt-0.5 shrink-0" />
            <span>
              Flat diagnosis fee, not the repair price. You&apos;ll get a quote before any work starts. Nothing to pay
              online.
            </span>
          </p>
        </Form>
      </div>
    </BookingShell>
  )
}
