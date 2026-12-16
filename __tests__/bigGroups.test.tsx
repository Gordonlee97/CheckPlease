/**
 * @jest-environment jsdom
 */
import { createHash } from 'crypto'
import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { buildShareUrl, decodeSession } from '../src/lib/share'
import { computeSplit } from '../src/lib/splitting'
import { formatMoney } from '../src/lib/money'
import { AddPeople } from '../src/components/steps/AddPeople'
import { Assign } from '../src/components/steps/Assign'
import SharePage from '../src/app/share/page'
import type { Session } from '../src/lib/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Seven people and eleven items, with the ids the app really makes
// (hashed, not patterned: repetitive ids compress away and would prove nothing)
const uuid = (n: number) =>
  createHash('md5').update(String(n)).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
const names = ['Alexandra', 'Benjamin', 'Charlotte', 'Dominic', 'Eleanor', 'Frederick', 'Gabriella']
const dishes = ['Margherita Pizza', 'Caesar Salad', 'Truffle Fries', 'Grilled Salmon', 'Mushroom Risotto',
  'Sparkling Water', 'Tiramisu', 'House Red Wine', 'Garlic Bread', 'Spicy Rigatoni', 'Lemon Tart']
const people = names.map((name, i) => ({ id: uuid(i + 1), name, color: '#d4a24c', venmoHandle: `${name.toLowerCase()}-venmo` }))
const big: Session = {
  id: uuid(99), createdAt: '2026-12-14T19:00:00.000Z', label: 'Trattoria Bella Vista', currency: 'USD', people,
  items: dishes.map((name, i) => ({
    id: uuid(100 + i), name, price: 12.55 + i, confidence: 0.9730000000001,
    // the last one is shared with someone since removed from the table
    assignedTo: [people[i % 7].id, people[(i + 3) % 7].id, ...(i === 10 ? [uuid(500)] : [])],
  })),
  subtotal: 193.05, tax: 17.12, tip: 38.61, total: 248.78, payTo: 'alexandra-venmo',
}

describe('a share link for a big table', () => {
  const url = buildShareUrl(big)

  it('fits in a QR code', () => {
    const production = url.replace(window.location.origin, 'https://check-please-psi.vercel.app')
    expect(production.length).toBeLessThanOrEqual(2000)
  })

  it('opens to the same split, handles included', () => {
    const opened = decodeSession(url.split('#')[1])!
    const amounts = (s: Session) => computeSplit(s.people, s.items, s.tax, s.tip, s.total)
      .map(({ name, total, assignedItems }) => ({ name, total, assignedItems }))
    expect(amounts(opened)).toEqual(amounts(big))
    expect(opened.people.map(p => p.venmoHandle)).toEqual(people.map(p => p.venmoHandle))
    expect(opened.payTo).toBe('alexandra-venmo')
  })
})

describe('running totals for a big table', () => {
  let root: Root
  let container: HTMLDivElement
  const scrolled = jest.fn()

  beforeEach(() => {
    Element.prototype.scrollIntoView = scrolled
    container = document.createElement('div')
    root = createRoot(container)
  })

  afterEach(() => act(() => root.unmount()))

  const show = (total: number, currency: string, ref?: React.Ref<{ submit: () => void }>) =>
    act(() => root.render(<Assign people={big.people} items={[{ id: '1', name: 'Feast', price: total, assignedTo: [] }]}
      tax={0} tip={0} total={total} currency={currency} onDone={jest.fn()} ref={ref} />))

  // The bill total is the most anyone can owe, so columns sized for it never
  // overflow, and don't move while items are being assigned
  it('makes columns wide enough for the largest possible amount', () => {
    show(1_250_000, 'KRW')
    const grid = container.querySelector<HTMLElement>('[data-testid="running-total"]')!.parentElement!
    expect(grid.style.getPropertyValue('--amount')).toBe(`${formatMoney(1_250_000, 'KRW').length}ch`)
  })

  // Centring an item could leave its name underneath the pinned totals
  it('scrolls to an unassigned item clear of the totals', () => {
    const ref = createRef<{ submit: () => void }>()
    show(40, 'USD', ref)
    act(() => ref.current!.submit())
    expect(scrolled).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
    expect((scrolled.mock.contexts[0] as HTMLElement).style.scrollMarginTop).not.toBe('')
  })
})

describe('a second link opened in the same tab', () => {
  // Short ids repeat across links, so rows must not carry over with old amounts
  it('starts its rows afresh', async () => {
    const container = document.createElement('div')
    const root = createRoot(container)
    const link = (total: number) => buildShareUrl({ ...big, total }).split('#')[1]
    window.location.hash = link(248.78)
    await act(async () => root.render(<SharePage />))
    const first = container.querySelector('button[aria-expanded]')
    await act(async () => {
      window.location.hash = link(300)
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(container.querySelector('button[aria-expanded]')).not.toBe(first)
    act(() => root.unmount())
  })
})

describe('Venmo boxes on the people step', () => {
  let root: Root
  let container: HTMLDivElement

  beforeEach(() => {
    localStorage.clear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const box = (name: string) => container.querySelector<HTMLInputElement>(`[aria-label^="Venmo handle for ${name}"]`)
  const alex = { id: 'a', name: 'Alex' }
  const sam = { id: 's', name: 'Sam', venmoHandle: 'sam-h' }

  it('stay closed until asked for, except where there is already a handle', () => {
    act(() => root.render(<AddPeople initialPeople={[alex, sam]} onDone={jest.fn()} />))
    expect(box('Alex')).toBeNull()
    expect(box('Sam')!.value).toBe('sam-h')
    // Opening a box puts the cursor in it
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Add Venmo for Alex"]')!.click())
    expect(document.activeElement).toBe(box('Alex'))
  })
})
