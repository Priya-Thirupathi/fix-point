'use client'

import { ErrorScreen } from '@/components/error-screen'

// The private link failed to render, often right after booking. The booking behind it may well exist, so say so.
export default function BookingErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorScreen title="We couldn't load your booking" retry={retry}>
      <p>
        This link still works. Please try again in a moment, and keep the link so you can come back to your booking.
      </p>
    </ErrorScreen>
  )
}
