'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { listSessions } from '@/lib/storage'
import type { Session } from '@/lib/types'
import { SplitList } from '@/components/SplitList'
import { Button } from '@/components/ui/Button'
import { BackButton, PageTitle } from '@/components/ui/Screen'

const PAGE_SIZE = 20

export default function SplitsPage() {
  const router = useRouter()
  const [sessions, setSessions] = useState<Session[]>([])
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    listSessions().then(setSessions)
  }, [])

  function handleBack() {
    setExiting(true)
    setTimeout(() => router.push('/'), 200)
  }

  return (
    // The exit slides right; main clips it so a phone can't widen the page to fit
    <main className="mx-auto min-h-dvh max-w-md overflow-x-clip">
      <div className={`px-5 pt-3 pb-16 ${exiting ? 'animate-page-exit' : 'animate-page-enter'}`}>
        <div className="mb-3 flex min-h-11 items-center">
          <BackButton onClick={handleBack} />
        </div>

        <PageTitle title="All splits" />

        {sessions.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-control p-4 text-sm text-text-muted">No splits yet</p>
        ) : (
          <>
            <SplitList sessions={sessions.slice(0, visible)} />
            {visible < sessions.length && (
              <Button variant="secondary" fullWidth className="mt-4" onClick={() => setVisible(v => v + PAGE_SIZE)}>
                Show more
              </Button>
            )}
          </>
        )}
      </div>
    </main>
  )
}
