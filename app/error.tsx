'use client'

import { ErrorScreen } from '@/components/error-screen'

// Shown when a page fails to render. It says nothing about bookings: this page can't know whether one was made.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorScreen title="Something went wrong" retry={retry}>
      <p>We couldn&apos;t load this page. Please try again in a moment.</p>
    </ErrorScreen>
  )
}
