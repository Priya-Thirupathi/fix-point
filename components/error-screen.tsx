'use client'

import type { ReactNode } from 'react'
import { RetryIcon, WarningIcon } from './icons'
import { MessagePage } from './message-page'
import { primaryButton } from './ui/styles'

/**
 * What an error boundary shows when a page fails to render (for example, the database is unreachable). `retry`
 * fetches the page again and renders it; `reset` would only re-render what failed, so it can't recover from this.
 */
export function ErrorScreen({ title, retry, children }: { title: string; retry: () => void; children: ReactNode }) {
  return (
    <MessagePage
      icon={<WarningIcon size={28} />}
      title={title}
      action={
        <button type="button" className={`${primaryButton} w-full`} onClick={() => retry()}>
          <RetryIcon size={18} />
          Try again
        </button>
      }
    >
      {children}
    </MessagePage>
  )
}
