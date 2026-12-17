import LZString from 'lz-string'
import { z } from 'zod'
import type { Session } from './types'
import type { PersonShare } from './splitting'
import { formatMoney } from './money'
import { VENMO_HANDLE } from './userSettings'

// encodeURIComponent throws on a lone surrogate, and a label or handle ends up in a deep link
const wellFormed = z.string().transform(s => s.toWellFormed())

// A share link is untrusted input: anyone can hand-write the URL hash. Without
// this, a payload that merely looks like JSON reaches computeSplit and throws
// mid-render. z.number() already rejects NaN and Infinity, which JSON.parse
// will happily produce from something like 1e400.
const PersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string().optional(),
  venmoHandle: wellFormed.optional(),
})

const ItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  assignedTo: z.array(z.string()),
  confidence: z.number().optional(),
})

const SessionSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  label: wellFormed.optional(),
  currency: z.string().optional(),
  people: z.array(PersonSchema),
  items: z.array(ItemSchema),
  subtotal: z.number(),
  tax: z.number(),
  tip: z.number(),
  total: z.number(),
  // Goes into a payment deep link, so only a plain handle. A bad one is dropped
  // rather than failing the whole link.
  payTo: z.string().regex(VENMO_HANDLE).optional().catch(undefined),
})

export function encodeSession(session: Session): string {
  return LZString.compressToEncodedURIComponent(JSON.stringify(session))
}

export function decodeSession(encoded: string): Session | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(encoded)
    if (!json) return null
    // Unknown keys are dropped rather than carried into the app
    const result = SessionSchema.safeParse(JSON.parse(json))
    return result.success ? result.data : null
  } catch {
    return null
  }
}

// Real ids are 36-character UUIDs repeated on every assignment, which pushed a
// seven-person bill past what a QR code holds. A link only needs them distinct,
// and shows nothing that depends on the scan confidence.
function compact(session: Session): Session {
  const ids = new Map(session.people.map((person, i) => [person.id, String(i)]))
  return {
    ...session,
    id: '',
    people: session.people.map((person, i) => ({ ...person, id: String(i) })),
    items: session.items.map(({ name, price, assignedTo }, i) =>
      ({ id: String(i), name, price, assignedTo: assignedTo.flatMap(id => ids.get(id) ?? []) })),
  }
}

export function buildShareUrl(session: Session): string {
  // A handle saved before it was validated stays out of the link altogether
  const payTo = session.payTo && VENMO_HANDLE.test(session.payTo) ? session.payTo : undefined
  const encoded = encodeSession(compact({ ...session, payTo }))
  // A configured base may end in "/"; joining it as is gave "//share"
  const base = (process.env.NEXT_PUBLIC_SHARE_BASE_URL || window.location.origin).replace(/\/+$/, '')
  return `${base}/share#${encoded}`
}

// Who a link or copied text says to pay. The organizer puts in their own handle;
// someone passing on a split they received keeps what it came with.
export function payeeOf(session: Session, received: boolean, myHandle: string | undefined): string | undefined {
  return received ? session.payTo : myHandle
}

export function buildPlainText(session: Session, shares: PersonShare[], myVenmoHandle?: string): string {
  const date = new Date(session.createdAt).toLocaleDateString()
  const header = `CheckPlease — ${session.label ?? 'Dinner'} · ${date} · ${session.people.length} people · ${formatMoney(session.total, session.currency)} total`

  const personBlocks = shares.map(share => {
    const itemNames = share.assignedItems
      .map(i => i.shared ? `${i.name} (shared)` : i.name)
      .join(' · ')

    const breakdown = [
      `Items ${formatMoney(share.itemSubtotal, session.currency)}`,
      `Tax ${formatMoney(share.taxShare, session.currency)}`,
      share.tipShare > 0 && `Tip ${formatMoney(share.tipShare, session.currency)}`,
    ].filter(Boolean).join(' · ')

    return [
      share.name,
      itemNames,
      breakdown,
      `You owe: ${formatMoney(share.total, session.currency)}`,
    ].join('\n')
  })

  const footer = myVenmoHandle ? `\nVenmo @${myVenmoHandle} to settle up` : ''

  return [header, ...personBlocks].join('\n\n') + footer
}
