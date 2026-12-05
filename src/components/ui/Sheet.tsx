'use client'

import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from '@ui-sdk/react/drawer'
import type { ComponentProps } from 'react'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  // Left out while the sheet only needs to stay mounted long enough to leave
  trigger?: React.ReactNode
  triggerClassName?: string
  title: string
  description?: string
  initialFocus?: ComponentProps<typeof DrawerContent>['initialFocus']
  finalFocus?: ComponentProps<typeof DrawerContent>['finalFocus']
  children: React.ReactNode
}

// A bottom sheet that can be dragged away. For editing and picking only:
// anything destructive asks through ConfirmDialog, which a swipe can't answer.
export function Sheet({ open, onOpenChange, trigger, triggerClassName, title, description, initialFocus, finalFocus, children }: Props) {
  return (
    <Drawer open={open} onOpenChange={next => onOpenChange(next)}>
      {trigger !== undefined && <DrawerTrigger className={triggerClassName}>{trigger}</DrawerTrigger>}
      <DrawerBackdrop className="drawer-backdrop" />
      <DrawerContent className="drawer" initialFocus={initialFocus} finalFocus={finalFocus}>
        <div aria-hidden="true" className="mx-auto mt-3 h-1 w-10 rounded-full bg-control" />
        <div className="drawer-body">
          <DrawerTitle className="font-display text-2xl">{title}</DrawerTitle>
          {description && <DrawerDescription className="mt-2 text-sm text-text-secondary">{description}</DrawerDescription>}
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
