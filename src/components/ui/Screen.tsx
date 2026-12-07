'use client'

import { useState } from 'react'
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

// A new id puts the bubble in as a new node, so a repeated message is announced
export function Toast({ message, id }: { message: string | null; id?: number }) {
  // Held on to so the words stay put while the bubble fades out
  const [shown, setShown] = useState(message)
  if (message && message !== shown) setShown(message)

  return (
    <div role="status">
      {shown && (
        <div key={id} className={cn(
          'fixed inset-x-0 bottom-40 z-50 mx-auto w-max max-w-[calc(100%-2rem)] animate-rise rounded-[10px] bg-paper px-4 py-3 text-sm font-medium text-ink shadow-lg',
          'transition-[opacity,visibility,translate] duration-200 ease-soft motion-reduce:transition-none',
          !message && 'invisible translate-y-2 opacity-0'
        )}>
          {shown}
        </div>
      )}
    </div>
  )
}
