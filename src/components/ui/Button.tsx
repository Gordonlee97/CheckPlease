'use client'

import { Button as BaseButton } from '@ui-sdk/react/button'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { buttonClass, type ButtonSize, type ButtonVariant } from './buttonClass'

export { buttonClass }

interface ButtonProps extends Omit<ComponentProps<typeof BaseButton>, 'className'> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  className?: string
}

export function Button({ variant, size, fullWidth, className, ...props }: ButtonProps) {
  return <BaseButton className={buttonClass(variant, size, cn(fullWidth && 'w-full', className))} {...props} />
}
