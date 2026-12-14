/**
 * @jest-environment jsdom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Review, type ReviewResult } from '../src/components/steps/Review'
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

const items: Item[] = [{ id: '1', name: 'Tacos', price: 12, assignedTo: [] }]

function render(tax: number, tip: number) {
  const onDone = jest.fn()
  const ref = { current: null as { submit: () => void } | null }
  act(() => root.render(<Review ref={ref} items={items} tax={tax} tip={tip} onDone={onDone} />))
  return { onDone, ref }
}

function field(label: string): HTMLInputElement {
  const el = [...container.querySelectorAll('label')].find(l => l.textContent === label)!
  return document.getElementById(el.htmlFor) as HTMLInputElement
}

// Items are edited one at a time, in a panel outside the list
const openRow = (i: number) => act(() => container.querySelectorAll<HTMLButtonElement>('ul li button')[i].click())
const panelPrice = () => document.querySelector<HTMLInputElement>('[role="dialog"] input')!

function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('Review: money fields', () => {
  // Typing "15" into a box holding "0.00" used to give "0.0015", which
  // formatted to 0.00, or "150.00" depending on where the cursor landed.
  it('leaves a zero tip and tax empty, so typing replaces nothing', () => {
    render(0, 0)
    expect(field('Tip').value).toBe('')
    expect(field('Tip').placeholder).toBe('0.00')
    expect(field('Tax').value).toBe('')
    expect(field('Tax').placeholder).toBe('0.00')
  })

  it('still shows an amount the scan did read', () => {
    render(2.5, 10)
    expect(field('Tax').value).toBe('2.50')
    expect(field('Tip').value).toBe('10.00')
  })

  it('reports an untouched empty tip as zero', () => {
    const { onDone, ref } = render(0, 0)
    act(() => ref.current!.submit())
    const result = onDone.mock.calls[0][0] as ReviewResult
    expect(result.tip).toBe(0)
    expect(result.tax).toBe(0)
  })

  it('takes a tip typed into the empty box at face value', () => {
    const { onDone, ref } = render(0, 0)
    act(() => field('Tip').focus())
    type(field('Tip'), '15')
    act(() => field('Tip').blur())
    expect(field('Tip').value).toBe('15.00')
    act(() => ref.current!.submit())
    expect((onDone.mock.calls[0][0] as ReviewResult).tip).toBe(15)
  })

  it('selects an existing amount on focus, so typing replaces it', () => {
    render(2.5, 10)
    const selectsAll = (input: HTMLInputElement) => {
      act(() => input.focus())
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length])
    }
    selectsAll(field('Tax'))
    selectsAll(field('Tip'))
    openRow(0)
    selectsAll(panelPrice())
  })

  it('closes the keyboard when Enter is pressed in Tip, the last field', () => {
    render(0, 10)
    act(() => field('Tip').focus())
    act(() => { field('Tip').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    expect(document.activeElement).not.toBe(field('Tip'))
  })

  // The tinted box is what looks tappable, so all of it has to reach the field
  it('makes the whole tax and tip box a label for its field', () => {
    render(2.5, 10)
    for (const name of ['Tax', 'Tip']) {
      const box = field(name).parentElement as HTMLLabelElement
      expect(box.tagName).toBe('LABEL')
      expect(box.control).toBe(field(name))
    }
  })

  it('reads a comma typed as the decimal point', () => {
    const { onDone, ref } = render(0, 0)
    openRow(0)
    const price = panelPrice()
    act(() => price.focus())
    type(price, '12,50')
    act(() => price.blur())
    expect(price.value).toBe('12.50')
    act(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Done')!.click())
    act(() => field('Tax').focus())
    type(field('Tax'), '8,25')
    act(() => field('Tax').blur())
    expect(field('Tax').value).toBe('8.25')
    act(() => ref.current!.submit())
    const result = onDone.mock.calls[0][0] as ReviewResult
    expect(result.items[0].price).toBe(12.5)
    expect(result.tax).toBe(8.25)
  })
})
