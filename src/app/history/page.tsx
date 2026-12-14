'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Trash2 } from 'lucide-react'
import { getSession, deleteSession } from '@/lib/storage'
import { computeSplit } from '@/lib/splitting'
import type { Session } from '@/lib/types'
import { SummaryView } from '@/components/steps/SummaryView'
import { PageLoading } from '@/components/ui/PageLoading'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { MessagePage } from '@/components/ui/MessagePage'
import { buttonClass } from '@/components/ui/Button'

function HistoryContent() {
  const searchParams = useSearchParams()
  const id = searchParams.get('id') ?? ''
  const router = useRouter()
  const [session, setSession] = useState<Session | null>(null)
  const [problem, setProblem] = useState<'missing' | 'unreadable' | null>(null)

  useEffect(() => {
    if (!id) return
    getSession(id).then(
      s => s ? setSession(s) : setProblem('missing'),
      () => setProblem('unreadable')
    )
  }, [id])

  if (!id || problem === 'missing') {
    return <MessagePage title="Split not found">It isn’t saved on this device. It may have been deleted.</MessagePage>
  }
  if (problem === 'unreadable') {
    return <MessagePage title="Couldn’t open this split">Your browser wouldn’t let CheckPlease read it. Try reloading the page.</MessagePage>
  }
  if (!session) return <PageLoading label="Loading split…" />

  async function handleDelete() {
    await deleteSession(id)
    router.replace('/')
  }

  const shares = computeSplit(session.people, session.items, session.tax, session.tip, session.total, session.currency)
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-3">
      <div className="mb-3 flex min-h-11 items-center justify-between">
        <Link href="/" className={buttonClass('quiet', 'sm', '-ml-3')}>
          <ChevronLeft aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
          Home
        </Link>
        <div className="-mr-3 flex items-center">
          <Link href="/splits" className={buttonClass('quiet', 'sm')}>All splits</Link>
          <ConfirmDialog
            trigger={<Trash2 aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />}
            triggerLabel="Delete split"
            triggerClassName={buttonClass('quiet', 'sm', 'w-11 px-0!')}
            title="Delete this split?"
            description="It’s removed from this device and can’t be undone."
            confirmLabel="Delete"
            onConfirm={() => { handleDelete() }}
          />
        </div>
      </div>
      <SummaryView session={session} shares={shares} readOnly />
    </main>
  )
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading split…" />}>
      <HistoryContent />
    </Suspense>
  )
}
