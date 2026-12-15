'use client'

import { useState, useRef, useEffect } from 'react'
import type { Session } from '@/lib/types'
import type { PersonShare } from '@/lib/splitting'
import { buildShareUrl, buildPlainText, payeeOf } from '@/lib/share'
import { getMyVenmoHandle } from '@/lib/userSettings'

// Share-link / copy-text actions plus the toast they report through.
// `received` is true on a split that arrived by link, which isn't the user's to be paid for.
export function useShareActions(session: Session, shares: PersonShare[], received = false) {
  const [toast, setToast] = useState<string | null>(null)
  const [toastId, setToastId] = useState(0)
  const [sharing, setSharing] = useState(false)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Clear on unmount so a pending hide can't fire against a gone component
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current) }, [])

  function showToast(msg: string) {
    // Without this, the previous toast's timer would cut the new one short
    if (hideTimer.current) clearTimeout(hideTimer.current)
    setToast(msg)
    setToastId(n => n + 1)
    hideTimer.current = setTimeout(() => setToast(null), 2500)
  }

  async function shareLink() {
    if (sharing) return
    setSharing(true)
    try {
      const url = buildShareUrl({ ...session, payTo: payeeOf(session, received, getMyVenmoHandle()) })
      if (navigator.share) {
        try {
          await navigator.share({ title: 'CheckPlease split', url })
          return
        } catch (err) {
          // Dismissing the share sheet is a decision, not a failure — copying
          // anyway would claim "Link copied" for an action the user cancelled.
          // Any other reason still falls through to the clipboard.
          if (err instanceof DOMException && err.name === 'AbortError') return
        }
      }
      try { await navigator.clipboard.writeText(url); showToast('Link copied to clipboard') }
      catch { showToast('Could not copy link') }
    } finally {
      setSharing(false)
    }
  }

  async function copyText() {
    if (sharing) return
    setSharing(true)
    try {
      const text = buildPlainText(session, shares, payeeOf(session, received, getMyVenmoHandle()))
      try { await navigator.clipboard.writeText(text); showToast('Copied to clipboard') }
      catch { showToast('Could not copy text') }
    } finally {
      setSharing(false)
    }
  }

  return { toast, toastId, sharing, shareLink, copyText }
}
