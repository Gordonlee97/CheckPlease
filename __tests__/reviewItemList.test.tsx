/**
 * @jest-environment jsdom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Review } from '../src/components/steps/Review'
import type { Item } from '../src/lib/types'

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

const items: Item[] = [
  { id: '1', name: 'Pie', price: 5, assignedTo: [] },
  { id: '2', name: 'Happy hour', price: -2, assignedTo: [] },
  { id: '3', name: 'Mystery', price: 0, priceMissing: true, assignedTo: [] },
]

const render = async (list: Item[]) => {
  await act(async () => root.render(<Review items={list} tax={0} tip={0} onDone={jest.fn()} />))
}
const rows = () => [...container.querySelectorAll<HTMLButtonElement>('ul li button')]
const dialog = () => document.querySelector('[role="dialog"]')
const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click() }) }
const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === text)!

describe('Review: the item list', () => {
  it('shows names and amounts as text, with no boxes or remove buttons', async () => {
    await render(items)
    expect(rows().map(r => r.textContent)).toEqual(['Pie$5.00', 'Happy hour-$2.00', 'MysteryAdd price'])
    expect(container.querySelector('ul input, ul textarea')).toBeNull()
    expect(container.querySelector('[aria-label="Remove item"]')).toBeNull()
  })

  it('opens the tapped item to edit, and keeps the change on Done', async () => {
    await render(items)
    await click(rows()[0])
    const name = dialog()!.querySelector('textarea')!
    expect(name.value).toBe('Pie')
    const setValue = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(name), 'value')!.set!
    await act(async () => {
      setValue.call(name, 'Tart')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click(button('Done'))
    expect(rows()[0].textContent).toBe('Tart$5.00')
  })

  it('marks a missing price as missing, even when the scan was also unsure', async () => {
    await render([{ ...items[2], confidence: 0.4 }])
    const amount = rows()[0].lastElementChild!.className
    expect(amount).toContain('text-danger')
    expect(amount).not.toContain('text-warn')
  })

  it('says in words, inside the open item, that the price needs checking', async () => {
    await render([{ ...items[0], confidence: 0.4 }])
    await click(rows()[0])
    const price = dialog()!.querySelector('input')!
    const note = document.getElementById(price.getAttribute('aria-describedby') ?? '')
    expect(note?.textContent).toContain('Check this price')
  })

  it('shows the total as an amount, not as a box that cannot be typed in', async () => {
    await render([items[0]])
    expect(container.querySelectorAll('input[inputmode="decimal"]')).toHaveLength(2) // tax and tip
    expect(container.querySelector('output')?.textContent).toBe('$5.00')
  })

  it('deletes from the open item', async () => {
    await render(items)
    await click(rows()[0])
    await click(button('Delete item'))
    expect(rows().map(r => r.textContent)).toEqual(['Happy hour-$2.00', 'MysteryAdd price'])
  })

  it('leaves no row behind when a new item is left blank', async () => {
    await render([items[0]])
    await click(button('Add item'))
    await click(button('Done'))
    expect(rows()).toHaveLength(1)
  })
})
