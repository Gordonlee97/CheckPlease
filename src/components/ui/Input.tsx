import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'min-h-12 w-full rounded-[10px] border border-control bg-field px-3 text-sm text-text-primary',
        'placeholder:text-text-muted transition-colors duration-150',
        'focus-visible:outline-offset-0 aria-invalid:border-danger read-only:text-text-secondary',
        className
      )}
      {...props}
    />
  )
}
