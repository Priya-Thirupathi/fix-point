import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { TimeScreen } from '@/components/time-screen'
import type { ServiceDTO } from '@/lib/api-types'
import { findService } from '@/lib/booking'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Pick a time · FixPoint' }

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function PickTimePage({ searchParams }: PageProps) {
  const { service: serviceId, slot, notice } = await searchParams
  const service = await findService(serviceId)
  if (!service) redirect('/')

  return (
    <TimeScreen
      service={service as ServiceDTO}
      initialSlotId={typeof slot === 'string' && slot.length <= 64 ? slot : undefined}
      unavailableNotice={notice === 'unavailable'}
    />
  )
}
