'use client'

import { useState, useEffect, useImperativeHandle, type Ref } from 'react'
import { DrawerClose } from '@ui-sdk/react/drawer'
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from '@ui-sdk/react/accordion'
import { ChevronDown, QrCode } from 'lucide-react'
import type { Session } from '@/lib/types'
import type { AssignedItemShare, PersonShare } from '@/lib/splitting'
import { useShareActions } from '@/hooks/useShareActions'
import { buttonClass } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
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

// Repeats of a dish shared the same way read as one line
function mergeRepeats(items: AssignedItemShare[]) {
  const lines = new Map<string, AssignedItemShare & { count: number }>()
  for (const item of items) {
    const key = `${item.ways}:${item.name}`
    const line = lines.get(key)
    lines.set(key, line ? { ...line, price: line.price + item.price, count: line.count + 1 } : { ...item, count: 1 })
  }
  return [...lines.values()]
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
  const money = (amount: number) => formatMoney(amount, session.currency)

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

  // Venmo is USD-only; the deep link would be misleading otherwise
  const venmo = offerVenmo && (normalizeCurrency(session.currency) ?? DEFAULT_CURRENCY) === DEFAULT_CURRENCY && (
    <button
      type="button"
      onClick={() => window.open(venmoUrl, '_system')}
      className={buttonClass('secondary', 'md', 'mt-3 w-full wrap-break-word')}
    >
      {!payTo ? 'Request on Venmo' : payee ? `Pay ${payee.name} (@${payTo}) on Venmo` : `Pay @${payTo} on Venmo`}
    </button>
  )

  const lines = mergeRepeats(share.assignedItems)
  const groups = [
    { title: `Just ${share.name}`, lines: lines.filter(l => l.ways === 1) },
    { title: 'Shared', lines: lines.filter(l => l.ways > 1) },
  ].filter(g => g.lines.length > 0)
  const count = share.assignedItems.length

  return (
    <AccordionItem value={share.personId}>
      <AccordionHeader className="m-0">
        <AccordionTrigger className="group flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-raised focus-visible:-outline-offset-2 active:bg-hover">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: person?.color ?? 'var(--color-control)' }} />
          <span className="min-w-0 flex-1">
            <span className="block font-medium break-words">{share.name}</span>
            <span className="block text-xs text-text-muted">{count === 0 ? 'No items' : count === 1 ? '1 item' : `${count} items`}</span>
          </span>
          <span className="shrink-0 text-xl font-semibold tabular-nums">{money(animatedTotal)}</span>
          <ChevronDown aria-hidden="true" className="size-[18px] shrink-0 text-text-secondary transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none" strokeWidth={1.5} />
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel className="animate-fade-in px-4 pb-3 text-sm">
        {groups.map(group => (
          <div key={group.title} className="mb-2">
            <p className="text-xs font-medium text-text-secondary">{group.title}</p>
            <ul>
              {group.lines.map(line => {
                const detail = [line.count > 1 && `×${line.count}`, line.ways > 1 && `split ${line.ways} ways`].filter(Boolean).join(' · ')
                return (
                  <li key={`${line.ways}:${line.name}`} data-testid="line" className="flex items-baseline justify-between gap-3 py-1.5">
                    <span className="min-w-0 break-words">
                      {line.name}
                      {detail && <span className="block text-xs text-text-muted"> {detail}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums">{money(line.price)}</span>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
        <dl className="border-t border-border pt-2 text-text-secondary tabular-nums">
          {[
            ['Items', share.itemSubtotal] as const,
            ...(session.tax > 0 ? [['Tax', share.taxShare] as const] : []),
            ...(session.tip > 0 ? [['Tip', share.tipShare] as const] : []),
          ].map(([label, amount]) => (
            <div key={label} className="flex justify-between gap-3 py-0.5">
              <dt>{label}</dt>
              <dd>{money(amount)}</dd>
            </div>
          ))}
        </dl>
        {!received && venmo}
      </AccordionPanel>
      {/* Paying is what a friend came to do, so it needs no row opened */}
      {received && venmo && <div className="px-4 pb-4">{venmo}</div>}
    </AccordionItem>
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
        <PageTitle title={session.label ?? 'Your split'}>
          {new Date(session.createdAt).toLocaleDateString()} · {session.people.length} people
        </PageTitle>

        <div className="mb-3 flex items-baseline justify-between gap-3">
          <span className="text-sm text-text-secondary">Bill total</span>
          <span className="text-2xl font-semibold tabular-nums">{formatMoney(session.total, session.currency)}</span>
        </div>
        <Accordion
          multiple
          defaultValue={shares.length === 1 ? [shares[0].personId] : []}
          className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface"
        >
          {shares.map((share, idx) => (
            <ShareRow key={share.personId} share={share} index={idx} session={session} received={received} />
          ))}
        </Accordion>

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
