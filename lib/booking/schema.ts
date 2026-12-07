import { z } from 'zod'

export const SERVICE_IDS = ['phone-diagnosis', 'laptop-diagnosis'] as const

// The only fields a client may send. z.object strips unknown keys, so a client-sent price, duration or
// status is silently dropped: the server copies those from the Service row.
export const createBookingSchema = z.object({
  serviceId: z.enum(SERVICE_IDS, { error: 'Choose a service' }),
  slotId: z.string({ error: 'Choose a time' }).trim().min(1, 'Choose a time').max(64, 'Choose a time'),
  name: z
    .string({ error: 'Enter your full name' })
    .trim()
    .min(1, 'Enter your full name')
    .max(80, 'Keep your name to 80 characters or fewer'),
  email: z
    .string({ error: 'Enter your email' })
    .trim()
    .toLowerCase()
    .min(1, 'Enter your email')
    .max(254, 'That email is too long')
    .pipe(z.email('Enter a complete email, like asha@example.com')),
  idempotencyKey: z.uuid('This form has expired. Reload the page and try again.'),
})

export type CreateBookingInput = z.infer<typeof createBookingSchema>

/** The first message for each invalid field, for showing under that field. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const { fieldErrors } = z.flattenError(error)
  const result: Record<string, string> = {}
  for (const [field, messages] of Object.entries(fieldErrors) as Array<[string, string[] | undefined]>) {
    if (messages?.[0]) result[field] = messages[0]
  }
  return result
}
