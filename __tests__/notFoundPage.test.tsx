/**
 * @jest-environment jsdom
 */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import NotFound from '../src/app/not-found'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

it('says the page is missing and offers the way home', () => {
  const container = document.createElement('div')
  const root = createRoot(container)
  act(() => root.render(<NotFound />))

  expect(container.querySelector('main h1')?.textContent).toBe('Page not found')
  expect(container.querySelector('a')?.getAttribute('href')).toBe('/')
  act(() => root.unmount())
})
