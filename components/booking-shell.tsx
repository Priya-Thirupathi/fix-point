import Link from 'next/link'
import type { ReactNode } from 'react'
import { Brand } from './brand'
import { BackIcon } from './icons'

const STEPS = ['Service', 'Time', 'Details'] as const

type BookingShellProps = {
  step: 1 | 2 | 3
  /** Where the phone header's back arrow goes. None on the first step. */
  backHref?: string
  /** Links for the finished steps in the desktop progress list, by step number. */
  stepHrefs?: Partial<Record<1 | 2, string>>
  /** The time screen lays out two columns on desktop; the others stay one readable column. */
  wide?: boolean
  children: ReactNode
  footer?: ReactNode
  /** On desktop the footer either sits under the content or is replaced by the screen's own summary card. */
  footerOnDesktop?: 'inline' | 'hidden'
}

/**
 * The frame of the three booking steps. Phones get the designs' app bar (back, "Book a repair", progress bar)
 * and a sticky footer for the main action. From 1024 px it becomes a site header with the brand and a step list.
 */
export function BookingShell({
  step,
  backHref,
  stepHrefs = {},
  wide = false,
  children,
  footer,
  footerOnDesktop = 'inline',
}: BookingShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      {/* Phone app bar */}
      <header className="grid h-14 grid-cols-[44px_1fr_44px] items-center border-b border-divider px-3 lg:hidden">
        {backHref ? (
          <Link href={backHref} aria-label="Back" className="flex size-11 items-center justify-center rounded-full hover:bg-soft">
            <BackIcon />
          </Link>
        ) : (
          <span />
        )}
        <span className="text-center text-[16px] font-semibold">Book a repair</span>
        <span />
      </header>
      <div className="h-[3px] bg-divider lg:hidden" aria-hidden="true">
        <div className="h-[3px] bg-accent transition-[width] duration-300" style={{ width: `${[33, 66, 100][step - 1]}%` }} />
      </div>

      {/* Desktop header */}
      <header className="hidden border-b border-divider lg:block">
        <div className="mx-auto flex h-[68px] max-w-[1120px] items-center justify-between gap-4 px-8">
          <Brand />
          <ol aria-label="Progress" className="m-0 flex list-none gap-6 p-0 text-[14px]">
            {STEPS.map((label, index) => {
              const number = (index + 1) as 1 | 2 | 3
              const href = number < step ? stepHrefs[number as 1 | 2] : undefined
              const text = `${number} ${label}`
              if (number === step) {
                return (
                  <li key={label} aria-current="step" className="font-semibold">
                    {text}
                  </li>
                )
              }
              return (
                <li key={label} className="text-muted">
                  {href ? (
                    <Link href={href} className="underline-offset-4 hover:text-ink hover:underline">
                      {text}
                    </Link>
                  ) : (
                    text
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      </header>

      <main
        id="main"
        className={`mx-auto flex w-full flex-1 flex-col px-6 pt-8 pb-8 lg:px-8 lg:pt-12 ${
          wide ? 'max-w-[560px] lg:max-w-[1120px] lg:pb-16' : 'max-w-[560px] lg:max-w-[624px]'
        } ${footer && footerOnDesktop === 'inline' ? 'lg:flex-none lg:pb-8' : ''}`}
      >
        <p className="sr-only">
          Step {step} of 3: {STEPS[step - 1]}
        </p>
        {children}
      </main>

      {footer ? (
        <footer
          className={
            'sticky bottom-0 z-10 border-t border-divider bg-bg px-6 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] ' +
            (footerOnDesktop === 'hidden'
              ? 'lg:hidden'
              : 'lg:static lg:mx-auto lg:w-full lg:max-w-[624px] lg:border-t-0 lg:px-8 lg:pt-0 lg:pb-16')
          }
        >
          <div className="mx-auto w-full max-w-[512px] lg:max-w-none">{footer}</div>
        </footer>
      ) : null}
    </div>
  )
}
