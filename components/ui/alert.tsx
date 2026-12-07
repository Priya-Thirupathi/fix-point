import type { ReactNode, Ref } from 'react'
import { InfoIcon, WarningIcon } from '../icons'

type Tone = 'error' | 'warning' | 'info'

const tones: Record<Tone, { box: string; text: string; icon: ReactNode }> = {
  error: {
    box: 'bg-[#FEF2F2] border-[#FBCACA]',
    text: 'text-[#7F0A12]',
    icon: <WarningIcon size={22} className="mt-px shrink-0 text-error" />,
  },
  warning: {
    box: 'bg-warning-bg border-[#FCD34D]',
    text: 'text-[#78350F]',
    icon: <WarningIcon size={22} className="mt-px shrink-0 text-warning" />,
  },
  info: { box: 'bg-soft border-line', text: 'text-ink', icon: <InfoIcon size={22} className="mt-px shrink-0" /> },
}

type AlertProps = {
  tone: Tone
  title: ReactNode
  children?: ReactNode
  /** Rendered as the page heading when the alert replaces the screen's title. */
  titleAs?: 'h1' | 'h2' | 'p'
  /** role="alert" announces it immediately; use it for problems that appear after an action. */
  live?: boolean
  action?: ReactNode
  ref?: Ref<HTMLElement>
}

export function Alert({ tone, title, children, titleAs: Title = 'h2', live = false, action, ref }: AlertProps) {
  const style = tones[tone]
  return (
    <section
      ref={ref}
      role={live ? 'alert' : undefined}
      tabIndex={-1}
      className={`flex gap-3.5 rounded-card border p-[18px] ${style.box}`}
    >
      {style.icon}
      <div className={`flex flex-col gap-1.5 ${style.text}`}>
        <Title className="m-0 text-[17px] leading-[1.3] font-bold lg:text-[18px]">{title}</Title>
        {children ? <div className="text-[14px] leading-normal">{children}</div> : null}
        {action ? <div className="mt-1.5">{action}</div> : null}
      </div>
    </section>
  )
}
