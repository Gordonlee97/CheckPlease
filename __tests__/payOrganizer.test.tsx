/**
 * @jest-environment jsdom
 *
 * A friend who opens a shared link pays the organizer; only the organizer's
 * own screens request money.
 */
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import 'fake-indexeddb/auto' // the home screen reads split history

jest.mock('../src/lib/qr', () => ({ buildQrImage: async () => null }))
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }))

import LZString from 'lz-string'
import Home from '../src/app/page'
import SharePage from '../src/app/share/page'
import { buildShareUrl, decodeSession } from '../src/lib/share'
import { computeSplit } from '../src/lib/splitting'
import { setMyVenmoHandle, getMyVenmoHandle } from '../src/lib/userSettings'
import { useShareActions } from '../src/hooks/useShareActions'
import { SummaryView } from '../src/components/steps/SummaryView'
import type { Session } from '../src/lib/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Made by the code before links carried a payee: links already sent must keep opening
const OLD_LINK = 'N4IglgJiBcIM4EYQBoQGMBOBTAhgFywgEE8YQAmABnIDYBaBcuyhAFUsug68oDoPKALRQgANjgBGWUWQDyoiAAIAMmAB2Aa0UARdVgwi0AVwzY1aAJ5kAqgGVtIgA5YA9o9FYYAbVCQyOBAlyNABmCAAWZgE6cOiADmiBJKSkVDUcAFtPWCIPAA9DF1EXA1gAYgiccnC0EQA3LDUMlwAJHDUID398ukccCzgQAF9kXyhYAKDQiKiOGPjE5OTyEXSssltM4YBdVDACDMHoH3Bx8FSQNeyQACETAHN9JwwwNGyqVBw4ODB7tUJWC5vCBJsEwpEkvM5gk5ktkkhdugXGoAGaQRpvGB8ACcIzGZDAKzSmWuADkcGgABYuQaoRwvTHQRifb6-f4QQHA0HTCHRWLQxZwjgXbng2aUKESmESoUCFbbIaIuBGCR4Fx4HAyaAhcioDUFbW8XUgPBgRwwGh69WamDhBBGoZAA'

const session: Session = {
  id: 's', createdAt: '2026-12-01T19:00:00.000Z', label: 'Taco House',
  people: [{ id: 'a', name: 'Alex' }, { id: 'h', name: 'Harper', venmoHandle: 'Harper-Host' }],
  items: [{ id: '1', name: 'Tacos', price: 10, assignedTo: ['a'] }, { id: '2', name: 'Tea', price: 4, assignedTo: ['h'] }],
  subtotal: 14, tax: 0, tip: 0, total: 14,
}

let root: Root
let container: HTMLDivElement
const writeText = jest.fn()

beforeEach(() => {
  localStorage.clear()
  writeText.mockReset().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const decodeUrl = (url: string) => decodeSession(url.split('#')[1])!

async function copiedLink(shared: Session, received: boolean): Promise<Session> {
  const latest: { current: ReturnType<typeof useShareActions> | null } = { current: null }
  function Harness() {
    const result = useShareActions(shared, [], received)
    useEffect(() => { latest.current = result })
    return null
  }
  await act(async () => root.render(<Harness />))
  await act(() => latest.current!.shareLink())
  return decodeUrl(writeText.mock.lastCall![0])
}

describe('the payee in a share link', () => {
  it('still opens a link made before there was one', () => {
    const decoded = decodeSession(OLD_LINK)!
    expect(decoded.people.map(p => p.name)).toEqual(['Alex', 'Sam'])
    expect(decoded.payTo).toBeUndefined()
  })

  it('round-trips, and a handle that is not one is dropped without breaking the link', () => {
    expect(decodeUrl(buildShareUrl({ ...session, payTo: 'harper-host' })).payTo).toBe('harper-host')
    const bad = decodeUrl(buildShareUrl({ ...session, payTo: 'x&amount=999' }))
    expect(bad.payTo).toBeUndefined()
    expect(bad.people).toHaveLength(2)
  })

  it('is the organizer’s handle when they share', async () => {
    setMyVenmoHandle('harper-host')
    expect((await copiedLink(session, false)).payTo).toBe('harper-host')
  })

  it('is left as received when a friend passes the link on', async () => {
    setMyVenmoHandle('friend-own')
    expect((await copiedLink({ ...session, payTo: 'harper-host' }, true)).payTo).toBe('harper-host')
    expect((await copiedLink(session, true)).payTo).toBeUndefined()
  })
})

describe('the Your Venmo setting', () => {
  // Otherwise the link would silently go out with nobody to pay
  it('refuses something that is not a Venmo username', async () => {
    await act(async () => root.render(<Home />))
    const click = async (text: string) => {
      const found = [...document.querySelectorAll('button')].find(b => b.textContent!.includes(text))!
      await act(async () => found.click())
    }
    await click('Add your Venmo')
    const input = document.querySelector<HTMLInputElement>('#my-venmo')!
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setter.call(input, 'john.doe')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click('Save')
    expect(getMyVenmoHandle()).toBeUndefined()
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('letters, numbers')
    expect(input.getAttribute('aria-invalid')).toBe('true')
  })

  it('never puts one that was stored earlier into a link', () => {
    const url = buildShareUrl({ ...session, payTo: 'john.doe' })
    expect(LZString.decompressFromEncodedURIComponent(url.split('#')[1])).not.toContain('john.doe')
  })
})

describe('the shared page', () => {
  it('treats the split as received', async () => {
    window.location.hash = buildShareUrl({ ...session, payTo: 'harper-host' }).split('#')[1]
    await act(async () => root.render(<SharePage />))
    expect(container.textContent).toContain('Pay Harper (@harper-host)')
    expect(container.textContent).not.toContain('Request on Venmo')
  })
})

describe('Venmo buttons', () => {
  const show = async (shared: Session, received: boolean) => {
    const shares = computeSplit(shared.people, shared.items, shared.tax, shared.tip, shared.total)
    await act(async () => root.render(<SummaryView session={shared} shares={shares} readOnly received={received} />))
    // Request buttons sit inside each person’s row
    for (const row of container.querySelectorAll<HTMLButtonElement>('button[aria-expanded="false"]')) await act(async () => row.click())
    return [...container.querySelectorAll('button')].filter(b => b.textContent!.includes('Venmo'))
  }

  it('lets a friend pay the organizer their own share, and hides the organizer’s row', async () => {
    const buttons = await show({ ...session, payTo: 'harper-host' }, true)
    expect(buttons.map(b => b.textContent)).toEqual(['Pay Harper (@harper-host) on Venmo'])
    const open = jest.spyOn(window, 'open').mockImplementation(() => null)
    act(() => buttons[0].click())
    expect(open.mock.calls[0][0]).toBe('venmo://paycharge?txn=pay&recipients=harper-host&amount=10.00&note=Taco%20House')
    open.mockRestore()
  })

  // The button says who is being paid when the link lists them
  it('names the payee when they are one of the people', async () => {
    const buttons = await show({ ...session, payTo: 'harper-host', people: [...session.people] }, true)
    expect(buttons.map(b => b.textContent)).toEqual(['Pay Harper (@harper-host) on Venmo'])
  })

  it('offers nothing to pay on a zero share', async () => {
    const free = { ...session, payTo: 'harper-host', items: [session.items[1]], total: 4 }
    expect(await show(free, true)).toHaveLength(0)
  })

  it('offers a friend nothing when the link has no payee', async () => {
    expect(await show(session, true)).toHaveLength(0)
  })

  it('keeps Request on the organizer’s own screens', async () => {
    const buttons = await show(session, false)
    expect(buttons.map(b => b.textContent)).toEqual(['Request on Venmo', 'Request on Venmo'])
  })
})
