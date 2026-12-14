import type { Metadata } from 'next'
import { MessagePage } from '@/components/ui/MessagePage'

export const metadata: Metadata = { title: 'Page not found' }

export default function NotFound() {
  return <MessagePage title="Page not found">That address doesn’t lead anywhere in CheckPlease</MessagePage>
}
