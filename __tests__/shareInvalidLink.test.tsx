/**
 * @jest-environment jsdom
 */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import SharePage from '@/app/share/page'

it('offers a way home from a link that cannot be read', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.location.hash = '#not-a-split'
  const container = document.createElement('div')
  const root = createRoot(container)
  await act(async () => root.render(<SharePage />))

  expect(container.textContent).toContain('This link is incomplete')
  expect(container.querySelector('a[href="/"]')).not.toBeNull()

  act(() => root.unmount())
})
