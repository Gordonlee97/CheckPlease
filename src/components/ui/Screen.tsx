import { ChevronLeft } from 'lucide-react'
import { buttonClass } from '@/components/ui/Button'
import { cn } from '@/lib/cn'

// The bottom action area. Sticky, not fixed: it takes up its own space, so it
// can never cover the last thing on a page.
export function ActionBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('sticky bottom-0 z-20 shrink-0 border-t border-border bg-bg px-5 pt-3 pb-4-safe', className)}>
      <div className="mx-auto flex max-w-md flex-col gap-3">{children}</div>
    </div>
  )
}

export function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className={buttonClass('quiet', 'sm', '-ml-3')}>
      <ChevronLeft aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
      {label}
    </button>
  )
}

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="font-display text-[32px] leading-[1.15] text-balance break-words text-text-primary">{title}</h1>
      {children && <p className="mt-2 text-sm text-text-secondary">{children}</p>}
    </header>
  )
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div role="status" className="fixed bottom-40 left-1/2 z-50 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-[10px] bg-paper px-4 py-3 text-sm font-medium text-ink shadow-lg">
      {message}
    </div>
  )
}
