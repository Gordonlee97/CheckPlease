/**
 * @jest-environment jsdom
 */
const buildQrImage = jest.fn()
jest.mock('../src/lib/qr', () => ({ buildQrImage: (text: string) => buildQrImage(text) }))

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { AddPeople } from '../src/components/steps/AddPeople'
import { Review } from '../src/components/steps/Review'
import { SummaryView } from '../src/components/steps/SummaryView'
import { computeSplit } from '../src/lib/splitting'
import type { Session } from '../src/lib/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  localStorage.clear()
  buildQrImage.mockReset().mockResolvedValue({ dataUrl: 'data:image/png;base64,iVBORw0KGgo=', size: 222 })
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  delete (HTMLElement.prototype as { animate?: unknown }).animate
  delete (window as { matchMedia?: unknown }).matchMedia
})

const render = async (node: React.ReactNode) => { await act(async () => root.render(node)) }
const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === text)
const click = async (el: Element | undefined | null) => { await act(async () => { (el as HTMLElement).click() }) }
const byLabel = <T extends Element = HTMLElement>(label: string) => document.querySelector<T>(`[aria-label="${label}"]`)

const openRow = (i = 0) => click(document.querySelectorAll('ul li button')[i])
const row = () => document.querySelector('ul li')

const review = (
  <Review items={[{ id: '1', name: 'Pie', price: 5, assignedTo: [] }]} tax={0} tip={0} onDone={jest.fn()} />
)

describe('long item names', () => {
  it('are edited in a field that can wrap', async () => {
    await render(review)
    await openRow()
    expect(byLabel('Item name')?.tagName).toBe('TEXTAREA')
  })

  it('stay one line of text, even when a newline is pasted', async () => {
    await render(review)
    await openRow()
    const field = byLabel<HTMLTextAreaElement>('Item name')!
    const setValue = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!
    await act(async () => {
      setValue.call(field, 'Apple\npie')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(field.value).toBe('Apple pie')
  })

  it('move on to the price on Enter without adding a line', async () => {
    await render(review)
    await openRow()
    const field = byLabel('Item name')!
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    await act(async () => { field.focus(); field.dispatchEvent(enter) })
    expect(enter.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(byLabel('Price for Pie'))
  })
})

describe('Enter in a price field', () => {
  // Left to the browser, the same Enter lands in the name it just moved to and
  // replaces it with a line break
  it('is not passed on to the next item name', async () => {
    await render(<Review items={[{ id: '1', name: 'Tea', price: 3, assignedTo: [] }, { id: '2', name: 'Cake', price: 5, assignedTo: [] }]} tax={0} tip={0} onDone={jest.fn()} />)
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    await openRow()
    await act(async () => { byLabel('Price for Tea')!.dispatchEvent(enter) })
    expect(enter.defaultPrevented).toBe(true)
  })
})

describe('removed rows', () => {
  function fakeAnimations() {
    let finish = () => {}
    const finished = new Promise<void>(resolve => { finish = resolve })
    const animate = jest.fn(() => ({ finished }))
    Object.assign(HTMLElement.prototype, { animate })
    return { animate, finish: () => act(async () => finish()) }
  }

  it('leave before they disappear from Review', async () => {
    const { finish } = fakeAnimations()
    await render(review)
    await openRow()
    await click(button('Delete item'))
    expect(row()).not.toBeNull()
    await finish()
    expect(row()).toBeNull()
  })

  it('leave before they disappear from the table', async () => {
    const { finish } = fakeAnimations()
    await render(<AddPeople initialPeople={[{ id: 'a', name: 'Alex', color: '#ff0000' }]} onDone={jest.fn()} />)
    await click(byLabel('Remove Alex'))
    expect(byLabel('Remove Alex')).not.toBeNull()
    await finish()
    expect(byLabel('Remove Alex')).toBeNull()
  })

  it('are already gone for anything clicked while they are leaving', async () => {
    fakeAnimations()
    const onDone = jest.fn()
    const ref = { current: null as { submit: () => void } | null }
    const items = [{ id: '1', name: 'Tea', price: 3, assignedTo: [] }, { id: '2', name: 'Cake', price: 5, assignedTo: [] }]
    await render(
      <>
        <Review ref={ref} items={items} tax={0} tip={0} onDone={onDone} />
        <button type="button" onClick={() => ref.current!.submit()}>Next</button>
      </>
    )
    await openRow()
    await click(button('Delete item'))
    await click(button('Next'))
    expect(onDone.mock.calls[0][0].items.map((i: { name: string }) => i.name)).toEqual(['Cake'])
  })

  it('disappear at once under reduced motion', async () => {
    const { animate } = fakeAnimations()
    await render(review)
    await openRow()
    window.matchMedia = jest.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia
    animate.mockClear()
    await click(button('Delete item'))
    expect(row()).toBeNull()
    expect(animate).not.toHaveBeenCalled()
  })
})

describe('announcements', () => {
  const session: Session = {
    id: 's', createdAt: '2026-09-18T18:00:00.000Z', label: 'Cafe',
    people: [{ id: 'p1', name: 'Alex' }],
    items: [{ id: 'i1', name: 'Coffee', price: 10, assignedTo: ['p1'] }],
    subtotal: 10, tax: 0, tip: 0, total: 10,
  }
  const summary = <SummaryView session={session} shares={computeSplit(session.people, session.items, 0, 0, 10)} readOnly />
  const toastBubble = () => [...container.querySelectorAll('[role="status"] > div')].find(d => d.textContent === 'Copied to clipboard')

  // Unchanged text in a live region is not read again; a new node is
  it('puts a repeated toast in as new content', async () => {
    await render(summary)
    await click(button('Copy text'))
    const first = toastBubble()
    expect(first).toBeTruthy()
    await click(button('Copy text'))
    expect(toastBubble()).toBeTruthy()
    expect(toastBubble()).not.toBe(first)
  })

  it('delivers the QR code into a live region that was already there', async () => {
    let deliver: (image: unknown) => void = () => {}
    buildQrImage.mockReturnValue(new Promise(resolve => { deliver = resolve }))
    await render(summary)
    await click(button('Show QR code'))
    const region = document.querySelector('[role="dialog"] [role="status"]')
    expect(region?.textContent).toContain('Making QR code')
    await act(async () => deliver({ dataUrl: 'data:image/png;base64,iVBORw0KGgo=', size: 222 }))
    expect(document.querySelector('[role="dialog"] [role="status"]')).toBe(region)
    expect(region?.querySelector('img')).toBeTruthy()
  })
})
