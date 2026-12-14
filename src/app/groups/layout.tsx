import type { Metadata } from 'next'

// The page is a client component, which can't export metadata.
// The template is repeated so the editor underneath keeps the suffix.
export const metadata: Metadata = { title: { default: 'Groups', template: '%s · CheckPlease' } }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
