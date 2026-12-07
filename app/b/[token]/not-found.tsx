import { LinkIcon } from '@/components/icons'
import { MessagePage } from '@/components/message-page'

export default function BookingNotFound() {
  return (
    <MessagePage icon={<LinkIcon size={28} />} title="We couldn't find this booking">
      <p>
        Check that you opened the whole link. Booking links keep working after a booking is cancelled, so a link that
        doesn&apos;t open here was most likely cut short when it was copied.
      </p>
    </MessagePage>
  )
}
