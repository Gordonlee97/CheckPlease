/**
 * @jest-environment jsdom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Assign } from '../src/components/steps/Assign'
import { computeSplit } from '../src/lib/splitting'
import type { Item, Person } from '../src/lib/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const people: Person[] = [
  { id: 'a', name: 'Alex', color: '#ff0000' },
  { id: 'b', name: 'Sam', color: '#00ff00' },
]
const items: Item[] = [
  { id: '1', name: 'Burger', price: 20, assignedTo: [] },
  { id: '2', name: 'Nachos', price: 12, assignedTo: [] },
]
// Tax 3.20 and tip 6.40 on a 32.00 subtotal: 10% and 20% of what you ordered
const tax = 3.2, tip = 6.4, total = 41.6

function render() {
  act(() => root.render(
    <Assign people={people} items={items} tax={tax} tip={tip} total={total} onDone={jest.fn()} />
  ))
}

const runningTotal = (name: string) =>
  container.querySelector(`[data-testid="running-total"][data-person="${name}"]`)?.textContent
const tap = (label: string) =>
  act(() => (container.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement).click())

// jsdom has no layout, so pin the two things that decide a pill's width
describe('Assign: name pills keep their size when tapped', () => {
  const pill = () => container.querySelector('button[aria-label="Alex — Burger"]') as HTMLButtonElement

  it('holds the dot and the check mark in the same size slot', () => {
    render()
    const slot = () => pill().firstElementChild?.getAttribute('class')
    const before = slot()
    tap('Alex — Burger')
    expect(slot()).toBe(before)
  })

  it('does not change font weight when selected', () => {
    render()
    expect(pill().className).not.toMatch(/data-pressed:font-/)
  })
})

// The bump replays when React replaces the amount element, so check identity
describe('Assign: which running totals bump', () => {
  const amount = (name: string) =>
    container.querySelector(`[data-testid="running-total"][data-person="${name}"] p:last-child`)

  function renderOdd() {
    // An odd cent of tax moves between Alex and Sam depending on who is assigned
    const trio: Person[] = [{ id: 'z', name: 'Bo' }, ...people.slice().reverse()]
    const even: Item[] = [
      { id: '1', name: 'Burger', price: 10, assignedTo: ['a'] },
      { id: '2', name: 'Nachos', price: 10, assignedTo: [] },
    ]
    act(() => root.render(<Assign people={trio} items={even} tax={1.75} tip={4} total={25.75} onDone={jest.fn()} />))
  }

  it('stays still for someone whose total only moved by rounding', () => {
    renderOdd()
    const before = amount('Alex')
    expect(before?.textContent).toBe('$12.88')
    tap('Sam — Nachos')
    expect(amount('Alex')?.textContent).toBe('$12.87')
    expect(amount('Alex')).toBe(before)
  })

  it('bumps everyone sharing the tapped item', () => {
    renderOdd()
    const alex = amount('Alex'), sam = amount('Sam'), bo = amount('Bo')
    tap('Sam — Burger')
    expect(amount('Alex')).not.toBe(alex)
    expect(amount('Sam')).not.toBe(sam)
    expect(amount('Bo')).toBe(bo)
  })
})

describe('Assign: running totals', () => {
  it('starts everyone at zero', () => {
    render()
    expect(runningTotal('Alex')).toContain('$0.00')
    expect(runningTotal('Sam')).toContain('$0.00')
  })

  it('updates as items are tapped, with tax and tip included', () => {
    render()
    tap('Alex — Burger')
    expect(runningTotal('Alex')).toContain('$26.00') // 20 + 2 tax + 4 tip
    tap('Sam — Nachos')
    tap('Alex — Nachos')
    expect(runningTotal('Alex')).toContain('$33.80') // + half of 12 × 1.3
    expect(runningTotal('Sam')).toContain('$7.80')
  })

  it('matches the Totals screen once every item is assigned', () => {
    render()
    tap('Alex — Burger')
    tap('Assign Nachos to everyone')
    const assigned = items.map(i => ({ ...i, assignedTo: i.id === '1' ? ['a'] : ['a', 'b'] }))
    for (const share of computeSplit(people, assigned, tax, tip, total)) {
      expect(runningTotal(share.name)).toContain(`$${share.total.toFixed(2)}`)
    }
  })
})
