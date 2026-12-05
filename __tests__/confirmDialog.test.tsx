/**
 * @jest-environment jsdom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ConfirmDialog } from '../src/components/ui/ConfirmDialog'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let container: HTMLDivElement
const onConfirm = jest.fn()

beforeEach(async () => {
  onConfirm.mockClear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(
    <ConfirmDialog trigger="Delete split" title="Delete this split?" description="It can't be undone." confirmLabel="Delete" onConfirm={onConfirm} />
  ))
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === text)
const click = async (text: string) => { await act(async () => { button(text)!.click() }) }

// Deleting and discarding can't be undone, so nothing may happen on the first tap
describe('ConfirmDialog', () => {
  it('asks before acting', async () => {
    await click('Delete split')

    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('Delete this split?')
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('acts when the answer is yes', async () => {
    await click('Delete split')
    await click('Delete')

    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the answer is no', async () => {
    await click('Delete split')
    await click('Cancel')

    expect(onConfirm).not.toHaveBeenCalled()
  })
})
