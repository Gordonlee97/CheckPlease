import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger'
export type ButtonSize = 'md' | 'sm'

// Also used to dress links and dialog buttons, so a link never has to wrap a button.
// Kept out of Button.tsx so server components can call it.
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-[10px] font-medium whitespace-nowrap select-none',
    'transition-[background-color,border-color,color,transform] duration-150 ease-soft active:scale-[0.98]',
    'disabled:cursor-not-allowed disabled:active:scale-100',
    size === 'md' ? 'min-h-12 px-5 text-[15px]' : 'min-h-11 px-3 text-sm',
    // Disabled is a solid surface, not faded opacity: content never shows through
    variant === 'primary' && 'bg-gold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] hover:bg-gold-hover disabled:bg-raised disabled:text-text-muted disabled:shadow-none',
    variant === 'secondary' && 'border border-control bg-raised text-text-primary hover:bg-hover disabled:text-text-muted',
    variant === 'quiet' && 'text-text-secondary hover:bg-raised hover:text-text-primary disabled:text-text-muted',
    variant === 'danger' && 'bg-danger text-ink hover:bg-danger-hover',
    className
  )
}
