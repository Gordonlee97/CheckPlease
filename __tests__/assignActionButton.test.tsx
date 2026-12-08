/**
 * @jest-environment jsdom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

import NewSplitPage from '../src/app/new/page'
import { saveDraft } from '../src/lib/draft'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let container: HTMLDivElement
const scrollIntoView = jest.fn()

beforeEach(async () => {
  localStorage.clear()
  scrollIntoView.mockClear()
  Element.prototype.scrollIntoView = scrollIntoView
  Element.prototype.scrollTo = jest.fn() // jsdom has neither
  saveDraft({
    sessionId: 's1',
    createdAt: '2026-12-07T00:00:00.000Z',
    savedAt: '2026-12-07T00:00:00.000Z',
    step: 'assign',
    completedSteps: ['people', 'scan', 'review'],
    people: [{ id: 'a', name: 'Alex' }, { id: 'b', name: 'Sam' }],
    items: [
      { id: '1', name: 'Burger', price: 20, assignedTo: ['a'] },
      { id: '2', name: 'Nachos', price: 12, assignedTo: [] },
    ],
    subtotal: 32,
    tax: 0,
    tip: 0,
    total: 32,
  })
  window.history.pushState({}, '', '/new?resume=1')
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(<NewSplitPage />))
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const button = (text: string) =>
  [...container.querySelectorAll('button')].find(b => b.textContent?.trim() === text)
const click = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click() }) }
const status = () => [...container.querySelectorAll('[role="status"]')].find(el => /assign/i.test(el.textContent ?? ''))

describe('assign step: one bottom button', () => {
  it('shows what is left on the bottom button and jumps to it instead of moving on', async () => {
    expect(button('See totals')).toBeUndefined()
    expect(button('1 left to assign')?.disabled).toBe(false)
    expect(button('1 left to assign')?.getAttribute('aria-label')).toBe('1 left to assign, go to the next one')

    await click(button('1 left to assign'))

    expect((scrollIntoView.mock.contexts[0] as Element).textContent).toContain('Nachos')
    expect(container.textContent).toContain('Who had what?')
  })

  it('turns that same button into See totals once everything is assigned', async () => {
    const before = button('1 left to assign')
    const region = status()
    expect(before).toBeDefined()
    expect(region?.textContent).toBe('1 left to assign')

    await click(container.querySelector('[aria-label="Sam — Nachos"]'))

    expect(button('See totals')).toBe(before)
    expect(status()).toBe(region)
    expect(region?.textContent).toBe('All items assigned')

    await click(button('See totals'))
    expect(container.textContent).not.toContain('Who had what?')
  })
})
