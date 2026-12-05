'use client'

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog'
import { buttonClass } from '@/components/ui/Button'

interface Props {
  trigger: React.ReactNode
  triggerClassName?: string
  triggerLabel?: string
  title: string
  description: string
  confirmLabel: string
  cancelLabel?: string
  onConfirm: () => void
}

export function ConfirmDialog({ trigger, triggerClassName, triggerLabel, title, description, confirmLabel, cancelLabel = 'Cancel', onConfirm }: Props) {
  return (
    <AlertDialog>
      <AlertDialogTrigger className={triggerClassName} aria-label={triggerLabel}>{trigger}</AlertDialogTrigger>
      <AlertDialogBackdrop className="dialog-backdrop" />
      <AlertDialogContent className="sheet">
        <AlertDialogTitle className="font-display text-2xl text-text-primary">{title}</AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-sm text-text-secondary">{description}</AlertDialogDescription>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <AlertDialogClose className={buttonClass('secondary')}>{cancelLabel}</AlertDialogClose>
          <AlertDialogClose value="confirm" onClick={onConfirm} className={buttonClass('danger')}>{confirmLabel}</AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
