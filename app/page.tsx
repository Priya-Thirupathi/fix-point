import type { Metadata } from 'next'
import { ServiceScreen } from '@/components/service-screen'
import type { ServiceDTO } from '@/lib/api-types'
import { isServiceId, listServices } from '@/lib/booking'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Choose a service · FixPoint' }

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function ChooseServicePage({ searchParams }: PageProps) {
  const { service, slot } = await searchParams
  const services = (await listServices()) as ServiceDTO[]
  const initialServiceId = isServiceId(service) ? service : services[0]!.id

  return (
    <ServiceScreen
      services={services}
      initialServiceId={initialServiceId}
      slotId={typeof slot === 'string' && slot.length <= 64 ? slot : undefined}
    />
  )
}
