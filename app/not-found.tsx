import { InfoIcon } from '@/components/icons'
import { MessagePage } from '@/components/message-page'

export default function NotFound() {
  return (
    <MessagePage icon={<InfoIcon size={28} />} title="Page not found">
      <p>There&apos;s nothing at this address. You can start a new booking instead.</p>
    </MessagePage>
  )
}
