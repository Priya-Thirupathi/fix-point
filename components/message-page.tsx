import Link from 'next/link'
import type { ReactNode } from 'react'
import { Brand } from './brand'
import { pageTitle, primaryButton } from './ui/styles'

/** A full-page message (not found, unexpected error) in the booking pages' look. */
export function MessagePage({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-divider">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center px-6 lg:h-[68px] lg:px-8">
          <Brand />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col items-center gap-4 px-6 pt-16 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-soft text-[#3F3F46]">{icon}</span>
        <h1 className={pageTitle}>{title}</h1>
        <div className="text-[15px] leading-normal text-[#555555]">{children}</div>
        <div className="mt-4 w-full">
          {action ?? (
            <Link href="/" className={`${primaryButton} w-full`}>
              Book an appointment
            </Link>
          )}
        </div>
      </main>
    </div>
  )
}
