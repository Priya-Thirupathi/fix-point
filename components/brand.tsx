import Link from 'next/link'
import { WrenchIcon } from './icons'

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 rounded-md text-[18px] font-bold tracking-[-0.02em] no-underline">
      <WrenchIcon size={22} />
      FixPoint
    </Link>
  )
}
