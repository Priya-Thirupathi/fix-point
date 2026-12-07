import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { DetailsScreen } from '@/components/details-screen'
import { toJson, type ServiceDTO } from '@/lib/api-types'
import { findFutureSlot, findService } from '@/lib/booking'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Your details · FixPoint' }

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function DetailsPage({ searchParams }: PageProps) {
  const { service: serviceId, slot: slotId } = await searchParams
  const service = await findService(serviceId)
  if (!service) redirect('/')

  const timeStep = `/book/time?service=${service.id}`
  if (typeof slotId !== 'string') redirect(timeStep)
  // The time was booked or has started since it was chosen: send them back to pick again, and say why.
  const slot = await findFutureSlot(slotId)
  if (!slot?.available) redirect(`${timeStep}&notice=unavailable`)

  return <DetailsScreen service={service as ServiceDTO} slot={toJson(slot)} />
}
