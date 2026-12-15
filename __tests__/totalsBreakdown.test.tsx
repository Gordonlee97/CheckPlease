/**
 * @jest-environment jsdom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { SummaryView } from '../src/components/steps/SummaryView'
import { computeSplit } from '../src/lib/splitting'
import type { Session } from '../src/lib/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  // Reduced motion, so totals show at once without counting up
  window.matchMedia = jest.fn().mockReturnValue({ matches: true, addEventListener() {}, removeEventListener() {} })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const people = [{ id: 'a', name: 'Alex', venmoHandle: 'alex' }, { id: 'b', name: 'Sam' }]
const roll = (id: string) => ({ id, name: 'Salmon Roll', price: 4, assignedTo: ['a', 'b'] })
const session: Session = {
  id: 's', createdAt: '2026-09-18T18:00:00.000Z', label: 'Sushi', people,
  items: [{ id: 'c', name: 'Ice Cream', price: 5, assignedTo: ['a'] }, roll('1'), roll('2'), roll('3')],
  subtotal: 17, tax: 0, tip: 0, total: 17,
}

function render(s: Session, received = false) {
  const shares = computeSplit(s.people, s.items, s.tax, s.tip, s.total)
  act(() => root.render(<SummaryView session={s} shares={shares} readOnly received={received} />))
}

const row = (name: string) =>
  [...container.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')].find(b => b.textContent!.includes(name))!

it('counts how many people share each item', () => {
  const [alex] = computeSplit(people, session.items, 0, 0, 17)
  expect(alex.assignedItems.map(i => i.ways)).toEqual([1, 2, 2, 2])
})

it('starts with everyone closed, showing totals but no items', () => {
  render(session)
  expect(row('Alex').getAttribute('aria-expanded')).toBe('false')
  expect(row('Alex').textContent).toContain('4 items')
  expect(row('Alex').textContent).toContain('$11.00')
  expect(container.textContent).not.toContain('Salmon Roll')
})

it('itemizes a person’s portions, merging repeats', () => {
  render(session)
  act(() => row('Alex').click())
  const lines = [...container.querySelectorAll('[data-testid="line"]')].map(l => l.textContent)
  expect(lines).toEqual(['Ice Cream$5.00', 'Salmon Roll ×3 · split 2 ways$6.00'])
  expect(container.textContent).toContain('Just Alex')
  expect(container.textContent).toContain('Shared')
})

it('opens the only person on a one-person split', () => {
  render({ ...session, people: [people[0]] })
  expect(row('Alex').getAttribute('aria-expanded')).toBe('true')
})

it('lets a friend pay without opening a row', () => {
  render({ ...session, payTo: 'harper' }, true)
  expect(row('Sam').getAttribute('aria-expanded')).toBe('false')
  expect(container.textContent).toContain('Pay @harper on Venmo')
})

it('still cuts animations short for reduced motion', () => {
  const css = jest.requireActual<typeof import('fs')>('fs').readFileSync('src/app/globals.css', 'utf8')
  const rule = css.match(/\.animate-pop,?[^{}]*\{\s*animation-duration: 1ms;[^}]*\}/)
  expect(rule).not.toBeNull()
})
