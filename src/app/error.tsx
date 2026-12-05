'use client' // Next requires error boundaries to be Client Components

import { useEffect } from 'react'
import Link from 'next/link'
import { Button, buttonClass } from '@/components/ui/Button'

/**
 * Catches render errors anywhere under the root layout — a corrupt share link,
 * a storage read that throws — and shows a way out instead of a blank screen.
 * Event-handler and async failures are NOT caught here; those are handled where
 * they happen (see the scan flow and the share actions hook).
 */
export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  // Next 16 renamed `reset`; retry re-fetches and re-renders the segment
  unstable_retry: () => void
}) {
  useEffect(() => {
    console.error('[error boundary]', error)
  }, [error])

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-md text-center">
        <h1 className="mb-3 font-display text-[32px] leading-[1.15]">
          Something went wrong
        </h1>
        <p className="mb-2 text-sm text-text-secondary">
          CheckPlease hit an error it didn&apos;t expect. Your saved splits are still saved —
          nothing was lost.
        </p>
        <p className="mb-8 text-sm text-text-secondary">
          Try again, or head home and start over.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <Button onClick={() => unstable_retry()}>Try again</Button>
          <Link href="/" className={buttonClass('secondary')}>Back to home</Link>
        </div>

        {/* Matches the client report to the server log without exposing the message */}
        {error.digest && (
          <p className="mt-6 text-xs text-text-muted">Error ref: {error.digest}</p>
        )}
      </div>
    </main>
  )
}
