import Link from 'next/link'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@ui-sdk/react/alert-dialog'
import { buttonClass } from '@/components/ui/Button'

interface Props {
  // Where "Start fresh" goes: /new, or /new?group=… for a saved group
  href: string
  onCancel: () => void
}

// /new without ?resume discards the saved draft, so every way into it from a
// screen that shows "Resume split" has to pass through this first.
export function DiscardDraftPrompt({ href, onCancel }: Props) {
  return (
    <AlertDialog open onOpenChange={open => { if (!open) onCancel() }}>
      <AlertDialogBackdrop className="dialog-backdrop" />
      <AlertDialogContent className="sheet">
        <AlertDialogTitle className="font-display text-2xl">Start a new split?</AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-sm text-text-secondary">
          Starting fresh discards your unfinished split.
        </AlertDialogDescription>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <AlertDialogClose className={buttonClass('secondary')}>Keep it</AlertDialogClose>
          <Link href={href} className={buttonClass('danger')} onClick={onCancel}>Start fresh</Link>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
