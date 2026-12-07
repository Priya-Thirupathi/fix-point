import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { BookingView } from '@/components/booking-view'
import { toJson, type BookingDTO } from '@/lib/api-types'
import { getBookingByToken } from '@/lib/booking'

// A booking changes when it's cancelled: always read it fresh.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Your booking · FixPoint',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

type PageProps = { params: Promise<{ token: string }> }

export default async function BookingPage({ params }: PageProps) {
  const { token } = await params
  const booking = await getBookingByToken(token)
  // Unknown and malformed links get the same page, so a guess learns nothing.
  if (!booking) notFound()

  const requestHeaders = await headers()
  // The link is shown with the address the customer used (any port, a LAN IP from a phone). HTTP/1.1 and
  // HTTP/2 always send a host; without one, the link is shown as a path rather than with a guessed address.
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host')
  const protocol = requestHeaders.get('x-forwarded-proto') ?? 'http'
  const origin = host ? `${protocol}://${host}` : ''
  const canCancel = booking.status === 'CONFIRMED' && booking.slot.startsAt.getTime() > Date.now()

  return (
    <BookingView booking={toJson(booking) as BookingDTO} token={token} origin={origin} canCancel={canCancel} />
  )
}
