/**
 * @jest-environment jsdom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { AddPeople } from '../src/components/steps/AddPeople'
import { Assign } from '../src/components/steps/Assign'
import { Review } from '../src/components/steps/Review'
import { Toast } from '../src/components/ui/Screen'
import { saveGroup, getSavedGroups } from '../src/lib/savedGroups'
import type { Item, Person } from '../src/lib/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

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

const render = async (node: React.ReactNode) => { await act(async () => root.render(node)) }
const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === text)
const click = async (el: Element | undefined | null) => { await act(async () => { (el as HTMLElement).click() }) }
const byLabel = (label: string) => document.querySelector(`[aria-label="${label}"]`)

const people: Person[] = [
  { id: 'a', name: 'Alex', color: '#ff0000' },
  { id: 'b', name: 'Sam', color: '#00ff00' },
]
const items: Item[] = [
  { id: '1', name: 'Burger', price: 20, assignedTo: [] },
  { id: '2', name: 'Nachos', price: 12, assignedTo: [] },
]
const assign = <Assign people={people} items={items} tax={0} tip={0} total={32} onDone={jest.fn()} />

describe('Assign clarity', () => {
  const progress = () => container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuetext')

  it('says how many items have someone on them', async () => {
    await render(assign)
    expect(progress()).toBe('0 of 2 items assigned')
    await click(byLabel('Alex — Burger'))
    expect(progress()).toBe('1 of 2 items assigned')
  })

  // A wrapping row let a growing amount push a name onto a new line, so the
  // totals jumped; each person gets a fixed column and a one-line amount instead
  it('keeps each running total in its own column so names never reflow', async () => {
    await render(assign)
    const cell = container.querySelector('[data-testid="running-total"]')!
    // Equal grid columns that wrap, rather than a strip that hides people off-screen
    expect(cell.parentElement?.className).toContain('grid-cols-[repeat(auto-fit,')
    expect(cell.parentElement?.className).not.toContain('flex-wrap')
    expect(cell.parentElement?.className).not.toContain('overflow-x-auto')
    expect(cell.querySelector('.truncate')?.textContent).toBe('Alex')
    expect(cell.lastElementChild?.className).toContain('whitespace-nowrap')
  })

  // A progress bar's children aren't read out, so the count must be its value
  it('gives screen readers the count as the progress value', async () => {
    await render(assign)
    await click(byLabel('Alex — Burger'))
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuetext')).toBe('1 of 2 items assigned')
  })

  it('can undo Clear', async () => {
    await render(assign)
    await click(byLabel('Alex — Burger'))
    await click(button('Clear'))
    expect(progress()).toBe('0 of 2 items assigned')
    await click(button('Undo'))
    expect(byLabel('Alex — Burger')?.getAttribute('aria-pressed')).toBe('true')
  })

  it('drops the undo once something new is tapped, so it cannot overwrite it', async () => {
    await render(assign)
    await click(byLabel('Alex — Burger'))
    await click(button('Clear'))
    await click(byLabel('Sam — Nachos'))
    expect(button('Undo')).toBeUndefined()
  })

  it('offers no Clear when there is nothing to clear', async () => {
    await render(assign)
    expect(button('Clear')?.disabled).toBe(true)
  })
})

describe('Review clarity', () => {
  it('says why an empty list cannot continue', async () => {
    await render(<Review items={[]} tax={0} tip={0} onDone={jest.fn()} />)
    expect(container.textContent).toContain('Add at least one item with a name and price')
  })

  it('puts that reason into a live region that was already there', async () => {
    await render(<Review items={[{ id: '1', name: 'Pie', price: 5, assignedTo: [] }]} tax={0} tip={0} onDone={jest.fn()} />)
    const region = container.querySelector('[data-testid="nothing-to-continue"]')
    expect(region?.getAttribute('role')).toBe('status')
    await click(container.querySelector('ul li button')!)
    await click([...document.querySelectorAll('button')].find(b => b.textContent === 'Delete item')!)
    expect(region?.textContent).toContain('Add at least one item')
  })
})

describe('group sheets', () => {
  it('saves a group from a dialog', async () => {
    await render(<AddPeople initialPeople={people} onDone={jest.fn()} />)
    await click(button('Save as group'))
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.querySelector('[aria-label="Group name"]')).toBeTruthy()
  })

  it('saves the named group, closes and says so', async () => {
    await render(<AddPeople initialPeople={people} onDone={jest.fn()} />)
    await click(button('Save as group'))
    expect(button('Save')?.disabled).toBe(true)
    const input = byLabel('Group name') as HTMLInputElement
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setValue.call(input, 'Roommates')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click(button('Save'))
    expect(getSavedGroups().map(g => g.name)).toEqual(['Roommates'])
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(container.textContent).toContain('Group saved')
    expect(button('Save as group')).toBeUndefined()
  })

  it('picks a saved group from a dialog', async () => {
    saveGroup({ name: 'Roommates', people: [{ name: 'Alex', color: '#ff0000' }] })
    await render(<AddPeople onDone={jest.fn()} />)
    await click(button('Add from group'))
    const choice = [...document.querySelectorAll('[role="dialog"] button')].find(b => b.textContent?.includes('Roommates'))
    await click(choice)
    expect(byLabel('Remove Alex')).not.toBeNull()
  })
})

describe('Toast', () => {
  // A live region inserted already filled is often never announced
  it('keeps its live region in the page between messages', async () => {
    await render(<Toast message={null} />)
    const region = container.querySelector('[role="status"]')
    expect(region).not.toBeNull()
    await render(<Toast message="Link copied" />)
    expect(container.querySelector('[role="status"]')).toBe(region)
    expect(region?.textContent).toBe('Link copied')
  })
})
