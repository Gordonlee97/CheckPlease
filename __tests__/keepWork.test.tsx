/**
 * @jest-environment jsdom
 *
 * One tap must not throw away work: splitting, deleting, re-scanning and
 * leaving the group editor can all be taken back.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

const push = jest.fn()
let search = new URLSearchParams()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: jest.fn() }),
  useSearchParams: () => search,
}))

// Canvas resizing isn't available in jsdom; this one never finishes, so a scan stays running
jest.mock('../src/lib/imageUtils', () => ({ resizeImage: () => new Promise(() => {}), dataUrlToBase64: () => '' }))

import { Assign } from '../src/components/steps/Assign'
import { Review } from '../src/components/steps/Review'
import { Scan } from '../src/components/steps/Scan'
import GroupEditorPage from '../src/app/groups/edit/page'
import { saveGroup, getSavedGroups } from '../src/lib/savedGroups'
import type { Item } from '../src/lib/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  localStorage.clear()
  push.mockClear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const render = async (ui: React.ReactElement) => { await act(async () => root.render(ui)) }
const button = (text: string) =>
  [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === text)
const click = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click() }) }

describe('Assign: Split equally', () => {
  const people = [{ id: 'a', name: 'Alex' }, { id: 'b', name: 'Sam' }]
  const items: Item[] = [
    { id: '1', name: 'Burger', price: 20, assignedTo: ['a'] },
    { id: '2', name: 'Nachos', price: 12, assignedTo: [] },
  ]

  it('can be undone, back to the hand-made assignments', async () => {
    const onEdit = jest.fn()
    await render(<Assign people={people} items={items} tax={0} tip={0} total={32} onDone={jest.fn()} onEdit={onEdit} />)
    await click(button('Split equally'))
    await click(button('Split equally')) // a second tap must not replace what Undo holds
    await click(button('Undo'))
    expect(onEdit.mock.lastCall![0]).toEqual(items)
  })

  it('still offers what Clear removed', async () => {
    const onEdit = jest.fn()
    await render(<Assign people={people} items={items} tax={0} tip={0} total={32} onDone={jest.fn()} onEdit={onEdit} />)
    await click(button('Clear'))
    await click(button('Split equally'))
    await click(button('Undo'))
    expect(onEdit.mock.lastCall![0]).toEqual(items)
  })
})

describe('Review: Delete item', () => {
  const items: Item[] = [
    { id: '1', name: 'Pie', price: 5, assignedTo: ['a'] },
    { id: '2', name: 'Tea', price: 2, assignedTo: [] },
  ]
  const rows = () => [...container.querySelectorAll<HTMLButtonElement>('ul li button')]

  it('can be undone, back where it was with who had it', async () => {
    const onEdit = jest.fn()
    await render(<Review items={items} tax={0} tip={0} onDone={jest.fn()} onEdit={onEdit} />)
    await click(rows()[0])
    await click(button('Delete item'))
    expect(container.textContent).toContain('Deleted Pie')
    await click(button('Undo'))
    expect(rows().map(r => r.textContent)).toEqual(['Pie$5.00', 'Tea$2.00'])
    expect(onEdit.mock.lastCall![0].items[0].assignedTo).toEqual(['a'])
    expect(button('Undo')).toBeUndefined()
  })
})

describe('Scan: a new photo when items exist', () => {
  const camera = () => container.querySelector<HTMLInputElement>('input[type="file"][capture]')!

  it('asks before opening the camera, and Keep items leaves it shut', async () => {
    await render(<Scan itemCount={3} onDone={jest.fn()} />)
    const opened = jest.spyOn(camera(), 'click').mockImplementation(() => {})
    await click(button('Take a photo'))
    expect(document.querySelector('[role="alertdialog"]')!.textContent).toContain('3 items')
    await click(button('Keep items'))
    expect(opened).not.toHaveBeenCalled()

    await click(button('Take a photo'))
    await click(button('Replace'))
    expect(opened).toHaveBeenCalledTimes(1)
  })

  // The running scan already replaces the items, so a second question could not be honoured
  it('does not ask again while a scan is running', async () => {
    URL.createObjectURL = () => 'blob:preview'
    URL.revokeObjectURL = () => {}
    await render(<Scan itemCount={3} onDone={jest.fn()} />)
    Object.defineProperty(camera(), 'files', { value: [new File(['x'], 'r.jpg', { type: 'image/jpeg' })], configurable: true })
    await act(async () => { camera().dispatchEvent(new Event('change', { bubbles: true })) })
    const opened = jest.spyOn(camera(), 'click').mockImplementation(() => {})
    await click(button('Retake'))
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('opens the camera straight away when there is nothing to lose', async () => {
    await render(<Scan itemCount={0} onDone={jest.fn()} />)
    const opened = jest.spyOn(camera(), 'click').mockImplementation(() => {})
    await click(button('Take a photo'))
    expect(opened).toHaveBeenCalledTimes(1)
  })
})

describe('Group editor: Back', () => {
  async function openGroup() {
    saveGroup({ name: 'Flat', people: [{ name: 'Alex', color: '#111111' }] })
    search = new URLSearchParams({ id: getSavedGroups()[0].id })
    await render(<GroupEditorPage />)
  }
  const rename = async (value: string) => {
    const input = document.querySelector<HTMLInputElement>('#group-name')!
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setter.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const settle = () => act(() => new Promise<void>(r => setTimeout(r, 250)))

  it('leaves at once when nothing changed', async () => {
    await openGroup()
    await click(button('Back'))
    await settle()
    expect(push).toHaveBeenCalledWith('/')
  })

  it('asks before discarding an edit', async () => {
    await openGroup()
    await rename('House')
    await click(button('Back'))
    await settle()
    expect(push).not.toHaveBeenCalled()
    await click(button('Discard'))
    await settle()
    expect(push).toHaveBeenCalledWith('/')
  })
})
