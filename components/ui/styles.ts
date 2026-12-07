// Shared class lists, so a <button> and a <Link> that should look the same do.
const base =
  'inline-flex items-center justify-center gap-2 font-semibold select-none whitespace-nowrap ' +
  'transition-[background-color,box-shadow,transform] duration-150 motion-safe:active:scale-[0.98]'

/** Black pill, 54 px tall: the one main action on a screen. */
export const primaryButton =
  `${base} h-[54px] rounded-btn bg-accent px-8 text-[16px] text-on-accent hover:bg-accent/85 ` +
  'disabled:bg-line disabled:text-[#52525B] disabled:active:scale-100 aria-disabled:cursor-progress'

/** White pill with a dark outline: a secondary action ("Check again"). */
export const secondaryButton =
  `${base} h-12 rounded-btn border border-ink bg-white px-[22px] text-[15px] text-ink hover:bg-soft`

/** Underlined text action ("See all times", "Cancel booking"), still a 44 px+ touch target. */
export const textButton =
  'inline-flex min-h-11 items-center justify-center gap-2 px-2 text-[15px] font-semibold text-ink underline ' +
  'decoration-1 underline-offset-4 hover:decoration-2'

/** The card that wraps a summary or a list of details. */
export const card = 'rounded-card border border-line bg-white'

/** Page headings: 28 px on phones, 36 px from 1024 px. */
export const pageTitle = 'text-[28px] leading-[1.15] font-bold tracking-[-0.025em] lg:text-[36px] lg:leading-[1.1] lg:tracking-[-0.03em]'
