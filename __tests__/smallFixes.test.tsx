/**
 * @jest-environment jsdom
 *
 * Errors and copy that say what happened and what to do next.
 */
import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import 'fake-indexeddb/auto'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams('id=new'),
}))
jest.mock('../src/lib/imageUtils', () => ({
  resizeImage: async () => 'data:image/jpeg;base64,AA==',
  dataUrlToBase64: () => 'AA==',
}))

import { AddPeople } from '../src/components/steps/AddPeople'
import { Review } from '../src/components/steps/Review'
import { Scan } from '../src/components/steps/Scan'
import { SummaryView } from '../src/components/steps/SummaryView'
import GroupEditorPage from '../src/app/groups/edit/page'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  localStorage.clear()
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const button = (text: string) =>
  [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === text)!
const click = (text: string) => act(async () => button(text).click())

function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('a name that is already on the list', () => {
  it.each([
    ['on the people step', <AddPeople key="p" onDone={jest.fn()} />],
    ['in the group editor', <GroupEditorPage key="g" />],
  ])('is said so %s, until the box changes', async (_, screen) => {
    await act(async () => root.render(screen))
    const box = () => container.querySelector<HTMLInputElement>('input[placeholder="Name"]')!
    type(box(), 'Alex')
    await click('Add')
    type(box(), 'alex')
    await click('Add')
    expect(container.textContent).toContain('Alex is already on the list')
    type(box(), 'alexa')
    expect(container.textContent).not.toContain('already on the list')
  })
})

describe('the duplicate notice', () => {
  it('goes when a saved name is picked instead', async () => {
    localStorage.setItem('checkplease:saved-names', JSON.stringify([{ name: 'Alexa', usedAt: '2026-12-01' }]))
    await act(async () => root.render(<AddPeople onDone={jest.fn()} />))
    const box = () => container.querySelector<HTMLInputElement>('input[placeholder="Name"]')!
    type(box(), 'Alex')
    await click('Add')
    type(box(), 'alex')
    await click('Add')
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Add Alexa"]')!.click())
    expect(container.textContent).not.toContain('already on the list')
  })
})

describe('Review', () => {
  const show = () => act(async () => root.render(<Review items={[]} tax={0} tip={0} onDone={jest.fn()} />))

  it('does not tell you to tap an item when there are none', async () => {
    await show()
    expect(container.textContent).not.toContain('Tap an item')
    expect(container.textContent).toContain('Add what was on the bill')
  })

  it('says what is wrong with a price that is not a number', async () => {
    await show()
    await click('Add item')
    const price = document.querySelector<HTMLInputElement>('[aria-label="Item price"]')!
    type(price, 'ten')
    const message = document.getElementById(price.getAttribute('aria-describedby') ?? '')
    expect(message?.textContent).toBe('Enter a number, like 12.50')
  })

  // The start of "-5" or ".50" isn't a mistake yet
  it.each(['-', '.', '-.'])('waits while only "%s" has been typed', async start => {
    await show()
    await click('Add item')
    type(document.querySelector<HTMLInputElement>('[aria-label="Item price"]')!, start)
    expect(document.body.textContent).not.toContain('Enter a number')
  })
})

describe('a scan that fails', () => {
  const scan = async (fetchImpl: () => Promise<unknown>) => {
    global.fetch = jest.fn(fetchImpl) as unknown as typeof fetch
    const ref = createRef<{ submit: () => void }>()
    await act(async () => root.render(<Scan initialFile={new File(['x'], 'r.jpg')} onDone={jest.fn()} ref={ref} />))
    await act(async () => ref.current!.submit())
    return container.querySelector('[role="alert"]')!.textContent
  }
  const respond = (status: number, body: unknown) => async () =>
    ({ ok: false, status, json: async () => body })

  it('for want of a connection says so, not "Failed to fetch"', async () => {
    const shown = await scan(async () => { throw new TypeError('Failed to fetch') })
    expect(shown).toContain('Can’t reach the scanner')
    expect(shown).not.toContain('Failed to fetch')
  })

  it('on the server is not blamed on the receipt', async () => {
    const shown = await scan(respond(503, { error: 'Receipt scanning is busy.' }))
    expect(shown).toContain('Scanning didn’t work')
    expect(shown).toContain('Receipt scanning is busy.')
  })

  it('on an unreadable photo still is', async () => {
    const shown = await scan(respond(422, { error: 'Try a sharper photo.' }))
    expect(shown).toContain('Could not read receipt')
  })
})

describe('a split with no restaurant name', () => {
  it('is not headed "Unknown restaurant"', () => {
    const session = { id: 's', createdAt: '2026-12-01T00:00:00.000Z', people: [], items: [], subtotal: 0, tax: 0, tip: 0, total: 0 }
    act(() => root.render(<SummaryView session={session} shares={[]} />))
    expect(container.querySelector('h1')!.textContent).toBe('Your split')
  })
})
