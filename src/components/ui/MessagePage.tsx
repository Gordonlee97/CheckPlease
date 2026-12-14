import Link from 'next/link'
import { buttonClass } from './buttonClass'

// A dead end with a way out: what happened, and the way back home
export function MessagePage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center p-6 text-center">
      <h1 className="font-display text-[32px] leading-[1.15]">{title}</h1>
      <p className="mt-3 text-sm text-text-secondary">{children}</p>
      <Link href="/" className={buttonClass('primary', 'md', 'mt-8 w-full')}>Go to CheckPlease</Link>
    </main>
  )
}
