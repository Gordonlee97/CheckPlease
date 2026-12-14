import type { Metadata } from 'next'

// The page is a client component, which can't export metadata
// Covers both creating and editing
export const metadata: Metadata = { title: 'Group' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
