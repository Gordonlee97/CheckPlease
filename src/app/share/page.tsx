'use client'

import { useEffect, useState } from 'react'
import { decodeSession } from '@/lib/share'
import { computeSplit } from '@/lib/splitting'
import type { Session } from '@/lib/types'
import { SummaryView } from '@/components/steps/SummaryView'
import { MessagePage } from '@/components/ui/MessagePage'

export default function SharePage() {
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    // window.location.hash doesn't exist during prerender, so decoding it in
    // render would desync hydration. Read on mount, and again whenever the
    // hash changes: opening another share link in a tab already on /share
    // changes only the hash, which doesn't remount this page.
    function readHash() {
      const decoded = decodeSession(window.location.hash.slice(1))
      setSession(decoded)
      setError(!decoded)
    }
    readHash()
    window.addEventListener('hashchange', readHash)
    return () => window.removeEventListener('hashchange', readHash)
  }, [])

  if (error) {
    return <MessagePage title="This link is incomplete">It may have been cut off. Ask whoever shared it to send it again</MessagePage>
  }

  if (!session) return null

  const shares = computeSplit(session.people, session.items, session.tax, session.tip, session.total, session.currency)

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-6">
      <SummaryView session={session} shares={shares} readOnly received />
    </main>
  )
}
