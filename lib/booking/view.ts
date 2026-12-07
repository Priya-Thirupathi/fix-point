import type { Prisma } from '../../generated/prisma/client'

// The relations every booking read loads.
export const bookingInclude = {
  service: { select: { id: true, name: true } },
  slot: { select: { startsAt: true, endsAt: true } },
} satisfies Prisma.BookingInclude

export type BookingRow = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>

/** What a link holder may see. A whitelist, so a new column never leaks by default. */
export type PublicBooking = {
  reference: string
  status: 'CONFIRMED' | 'CANCELLED'
  customerName: string
  customerEmail: string
  pricePaise: number
  durationMin: number
  service: { id: string; name: string }
  slot: { startsAt: Date; endsAt: Date }
  createdAt: Date
  cancelledAt: Date | null
}

export function toPublicBooking(row: BookingRow): PublicBooking {
  return {
    reference: row.reference,
    status: row.status,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    pricePaise: row.pricePaise,
    durationMin: row.durationMin,
    service: { id: row.service.id, name: row.service.name },
    slot: { startsAt: row.slot.startsAt, endsAt: row.slot.endsAt },
    createdAt: row.createdAt,
    cancelledAt: row.cancelledAt,
  }
}
