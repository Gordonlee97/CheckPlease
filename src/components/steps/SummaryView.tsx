'use client'

import { useState, useEffect, useImperativeHandle, type Ref } from 'react'
import { DrawerClose } from '@ui-sdk/react/drawer'
import { QrCode } from 'lucide-react'
import type { Session } from '@/lib/types'
import type { PersonShare } from '@/lib/splitting'
import { useShareActions } from '@/hooks/useShareActions'
import { buttonClass } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Leader, Receipt } from '@/components/ui/Receipt'
import { ActionBar, PageTitle, Toast } from '@/components/ui/Screen'
import { ShareButtons } from '@/components/ShareButtons'
import { formatMoney, DEFAULT_CURRENCY, normalizeCurrency } from '@/lib/money'
import { buildShareUrl, payeeOf } from '@/lib/share'
import { getMyVenmoHandle } from '@/lib/userSettings'
import { buildQrImage, type QrImage } from '@/lib/qr'

interface Props {
  session: Session
  shares: PersonShare[]
  readOnly?: boolean
  // Opened from someone else's link: offer to pay them, never to request money
  received?: boolean
  onDone?: () => void
  ref?: Ref<{ submit: () => void }>
  onReadyChange?: (ready: boolean) => void
}

function useCountUp(target: number, delay = 0, duration = 500) {
  const [val, setVal] = useState(0)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- part of the rAF count-up animation, not derived state
    if (target === 0 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setVal(target); return }
    let raf: number
    const startTime = performance.now() + delay
    function tick(now: number) {
      if (now < startTime) { raf = requestAnimationFrame(tick); return }
      const t = Math.min((now - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - t, 3) // cubic ease-out
      setVal(target * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
      else setVal(target)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, delay, duration])
  return val
}

interface ShareRowProps {
  share: PersonShare
  index: number
  session: Session
  received: boolean
}

function ShareRow({ share, index, session, received }: ShareRowProps) {
  const animatedTotal = useCountUp(share.total, index * 60)
  const person = session.people.find(p => p.id === share.personId)
  const venmoHandle = person?.venmoHandle
  const note = encodeURIComponent(session.label ?? 'Dinner')

  // On a received split the reader pays the organizer, whose own row has nothing to pay
  const payTo = received ? session.payTo : undefined
  const offerVenmo = !received || (!!payTo && share.total > 0 && payTo.toLowerCase() !== venmoHandle?.toLowerCase())
  const recipient = received ? payTo : venmoHandle
  // Says who is being paid when the split lists them
  const payee = session.people.find(p => p.venmoHandle && p.venmoHandle.toLowerCase() === payTo?.toLowerCase())

  // Encoded: a handle arriving from a share link is untrusted, and an
  // unescaped & or # there would splice extra parameters into the deep link.
  const to = recipient ? `&recipients=${encodeURIComponent(recipient)}` : ''
  const venmoUrl = `venmo://paycharge?txn=${received ? 'pay' : 'charge'}${to}&amount=${share.total.toFixed(2)}&note=${note}`

  return (
    <li className="py-4">
      <Leader
        className="text-lg font-semibold"
        label={
          <span className="inline-flex items-baseline gap-2">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: person?.color ?? 'var(--color-ink-soft)' }} />
            {share.name}
          </span>
        }
        value={formatMoney(animatedTotal, session.currency)}
      />
      <p className="mt-2 text-sm break-words">
        {share.assignedItems.map(i => i.shared ? `${i.name} (shared)` : i.name).join(' · ')}
      </p>
      <p className="mt-1 text-xs text-ink-soft tabular-nums">
        Items {formatMoney(share.itemSubtotal, session.currency)}
        {session.tax > 0 && ` · Tax ${formatMoney(share.taxShare, session.currency)}`}
        {session.tip > 0 && ` · Tip ${formatMoney(share.tipShare, session.currency)}`}
      </p>
      {/* Venmo is USD-only; the deep link would be misleading otherwise */}
      {offerVenmo && (normalizeCurrency(session.currency) ?? DEFAULT_CURRENCY) === DEFAULT_CURRENCY && (
        <button
          type="button"
          onClick={() => window.open(venmoUrl, '_system')}
          className="mt-3 min-h-11 w-full rounded-[10px] border border-ink-soft px-3 text-sm font-medium wrap-break-word transition-colors hover:bg-ink/5 active:bg-ink/10"
        >
          {!payTo ? 'Request on Venmo' : payee ? `Pay ${payee.name} (@${payTo}) on Venmo` : `Pay @${payTo} on Venmo`}
        </button>
      )}
    </li>
  )
}

export function SummaryView({ session, shares, readOnly = false, received = false, onDone, ref, onReadyChange }: Props) {
  const { toast, toastId, sharing, shareLink, copyText } = useShareActions(session, shares, received)
  const [qr, setQr] = useState<{ image: QrImage | null } | null>(null)
  const [qrOpen, setQrOpen] = useState(false)

  async function handleQrOpenChange(open: boolean) {
    setQrOpen(open)
    // The last code stays up through the closing slide and is rebuilt on reopening
    if (!open) return
    setQr(null)
    const payTo = payeeOf(session, received, getMyVenmoHandle())
    setQr({ image: await buildQrImage(buildShareUrl({ ...session, payTo })) })
  }
  // No deps: rebuilt each render so submit() always sees the current onDone
  useImperativeHandle(ref, () => ({ submit: () => onDone?.() }))

  useEffect(() => {
    onReadyChange?.(true)
  }, [onReadyChange])

  return (
    <>
      <div className="pb-8">
        <PageTitle title={session.label ?? 'Unknown restaurant'}>
          {new Date(session.createdAt).toLocaleDateString()} · {session.people.length} people
        </PageTitle>

        <Receipt className="animate-print">
          <ul className="-my-4 divide-y divide-dashed divide-ink/30">
            {shares.map((share, idx) => (
              <ShareRow key={share.personId} share={share} index={idx} session={session} received={received} />
            ))}
          </ul>
          <div className="mt-4 border-t-2 border-ink pt-4">
            <Leader className="text-2xl font-semibold" label={<span className="font-display font-normal">Total</span>} value={formatMoney(session.total, session.currency)} />
          </div>
        </Receipt>

        {/* Scan-at-the-table alternative to messaging everyone the link */}
        <div className="mt-4">
          <Sheet
            open={qrOpen}
            onOpenChange={handleQrOpenChange}
            triggerClassName={buttonClass('secondary', 'md', 'w-full')}
            trigger={<><QrCode aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />Show QR code</>}
            title="Scan to open this split"
          >
            {/* One live region throughout, so the result is announced when it lands */}
            <div role="status" className="mt-4 flex min-h-56 flex-col items-center justify-center gap-3">
              {!qr ? (
                <p className="text-sm text-text-secondary">Making QR code…</p>
              ) : qr.image ? (
                <>
                  {/* Rendered 1:1 — CSS scaling smooths module edges and stops dense
                      codes from scanning (checked by decoding screenshots). */}
                  {/* eslint-disable-next-line @next/next/no-img-element -- generated data: URI; next/image can't optimize it */}
                  <img
                    src={qr.image.dataUrl}
                    alt="QR code linking to this split"
                    className="max-w-full animate-fade-in rounded-xl"
                    width={qr.image.size}
                    height={qr.image.size}
                  />
                  <p className="text-sm text-text-secondary">Point a camera at this to open the split</p>
                </>
              ) : (
                <p className="animate-fade-in text-center text-sm text-text-secondary">
                  This split has too many items for a QR code — use Share link instead.
                </p>
              )}
            </div>
            <DrawerClose className={buttonClass('secondary', 'md', 'mt-4 w-full')}>Close</DrawerClose>
          </Sheet>
        </div>
      </div>

      {readOnly && (
        <>
          <ActionBar className="-mx-5 mt-auto">
            <ShareButtons sharing={sharing} onShare={shareLink} onCopy={copyText} />
          </ActionBar>
          <Toast message={toast} id={toastId} />
        </>
      )}
    </>
  )
}
