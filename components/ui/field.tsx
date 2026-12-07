import type { InputHTMLAttributes, Ref } from 'react'
import { ErrorDotIcon } from '../icons'

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  id: string
  label: string
  error?: string
  ref?: Ref<HTMLInputElement>
}

/** A labelled input whose error is announced with it (aria-invalid + aria-describedby). */
export function Field({ id, label, error, ref, ...input }: FieldProps) {
  const errorId = `${id}-error`
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[15px] font-semibold">
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={
          'h-[54px] w-full rounded-field px-4 text-[16px] text-ink transition-colors ' +
          (error
            ? 'border-2 border-error-border bg-error-bg px-[15px]'
            : 'border border-field bg-white hover:border-[#71717A]')
        }
        {...input}
      />
      {error ? (
        <p id={errorId} className="m-0 flex gap-1.5 text-[14px] leading-[1.4] text-error">
          <ErrorDotIcon className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  )
}
