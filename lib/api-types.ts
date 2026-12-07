// The JSON shapes the browser receives. Dates arrive as ISO strings.
import type { SERVICE_IDS } from './booking/schema'

export type ServiceId = (typeof SERVICE_IDS)[number]

export type ServiceDTO = {
  id: ServiceId
  name: string
  description: string
  pricePaise: number
  durationMin: number
}

export type SlotDTO = { id: string; startsAt: string; endsAt: string; available: boolean }

export type BookingDTO = {
  reference: string
  status: 'CONFIRMED' | 'CANCELLED'
  customerName: string
  customerEmail: string
  pricePaise: number
  durationMin: number
  service: { id: ServiceId; name: string }
  slot: { startsAt: string; endsAt: string }
  createdAt: string
  cancelledAt: string | null
}

export type ApiErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string>; alternatives?: SlotDTO[] }
}

/** Dates become ISO strings, exactly as JSON.stringify would, so server-rendered props match API responses. */
export type Jsonified<T> = T extends Date
  ? string
  : T extends Array<infer U>
    ? Array<Jsonified<U>>
    : T extends object
      ? { [K in keyof T]: Jsonified<T[K]> }
      : T

export function toJson<T>(value: T): Jsonified<T> {
  return JSON.parse(JSON.stringify(value)) as Jsonified<T>
}
