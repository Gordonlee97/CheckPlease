'use client'

import { Button as BaseButton } from '@ui-sdk/react/button'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger'
type Size = 'md' | 'sm'

// Also used to dress links and dialog buttons, so a link never has to wrap a button
export function buttonClass(variant: Variant = 'primary', size: Size = 'md', className?: string): string {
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

interface ButtonProps extends Omit<ComponentProps<typeof BaseButton>, 'className'> {
  variant?: Variant
  size?: Size
  fullWidth?: boolean
  className?: string
}

export function Button({ variant, size, fullWidth, className, ...props }: ButtonProps) {
  return <BaseButton className={buttonClass(variant, size, cn(fullWidth && 'w-full', className))} {...props} />
}
