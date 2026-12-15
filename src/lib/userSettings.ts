import { useSyncExternalStore } from 'react'
import { readCached, writeStored, isPlainObject, subscribeToStore } from './localStorageStore'

const KEY = 'checkplease:user-settings'

interface UserSettings {
  venmoHandle?: string
}

const EMPTY: UserSettings = {}

// Referentially stable between changes, as useSyncExternalStore requires.
const cache = { raw: null as string | null, value: EMPTY }

function getSettings(): UserSettings {
  return readCached(KEY, cache, EMPTY, isPlainObject)
}

function saveSettings(settings: UserSettings): void {
  writeStored(KEY, settings)
}

export function getMyVenmoHandle(): string | undefined {
  return getSettings().venmoHandle || undefined
}

// Trim first: with a leading space (pasted, or autocomplete) the "@" isn't at
// the start yet, so stripping it before trimming left " @alice" as "@alice".
export function cleanVenmoHandle(raw: string): string {
  return raw.trim().replace(/^@/, '').trim()
}

// What a Venmo username can be. It goes into share links and payment links.
export const VENMO_HANDLE = /^[A-Za-z0-9_-]{1,50}$/

export function setMyVenmoHandle(handle: string): void {
  saveSettings({ ...getSettings(), venmoHandle: cleanVenmoHandle(handle) || undefined })
}

export function useMyVenmoHandle(): string | undefined {
  return useSyncExternalStore(subscribeToStore, getMyVenmoHandle, () => undefined)
}
