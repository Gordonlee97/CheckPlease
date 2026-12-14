export type Step = 'people' | 'scan' | 'review' | 'assign' | 'summary'

export interface Person {
  id: string
  name: string
  color?: string
  venmoHandle?: string
}

export interface Item {
  id: string
  name: string
  price: number        // full line price (quantity already multiplied)
  priceMissing?: boolean // not read or not typed yet; a price of 0 without it is a free item
  assignedTo: string[] // person ids; cost splits equally among all listed
  confidence?: number  // 0–1 from Azure DI; absent when Claude parsed
}

export interface Session {
  id: string
  createdAt: string    // ISO datetime
  label?: string       // restaurant name from receipt
  currency?: string    // ISO 4217; absent on splits made before currency support
  people: Person[]
  items: Item[]
  subtotal: number     // from receipt
  tax: number          // from receipt
  tip: number          // from receipt; 0 if absent
  total: number        // from receipt
  payTo?: string       // organizer's Venmo handle; only ever set on a share link
}

export interface ScanResult {
  label?: string
  currency?: string    // ISO 4217, when the receipt says
  items: Array<{ name: string; price: number; priceMissing?: boolean; confidence?: number }>
  subtotal: number
  tax: number
  tip: number
  total: number
}
