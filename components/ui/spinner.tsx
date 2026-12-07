export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-[18px] rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin ${className}`}
    />
  )
}
