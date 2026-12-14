import { useState } from 'react'
import { AtSign, X } from 'lucide-react'
import { buttonClass } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { removeWithExit } from '@/lib/removeWithExit'

// A person's initial on a tint of their colour. Text stays off-white so every
// colour reads, including ones stored on older splits.
export function PersonBadge({ name, color, className }: { name: string; color?: string; className?: string }) {
  const tint = color ?? 'var(--color-control)'
  return (
    <span
      aria-hidden="true"
      className={cn('grid shrink-0 place-items-center rounded-full border-2 font-semibold text-text-primary uppercase', className ?? 'size-8 text-xs')}
      style={{ borderColor: tint, backgroundColor: `color-mix(in srgb, ${tint} 34%, var(--color-surface))` }}
    >
      {Array.from(name.trim())[0]}
    </span>
  )
}

interface Props {
  name: string
  color?: string
  venmoHandle?: string
  onVenmoChange: (raw: string) => void
  onRemove: () => void
}

export function PersonRow({ name, color, venmoHandle, onVenmoChange, onRemove }: Props) {
  // Closed until asked for, so a big table stays short. A box that has opened
  // stays open, even if it is emptied again.
  const [box, setBox] = useState<'closed' | 'filled' | 'asked'>(venmoHandle ? 'filled' : 'closed')

  return (
    <li className="animate-rise py-3 pr-2 pl-4">
      <div className="flex items-center gap-3">
        <PersonBadge name={name} color={color} />
        {/* The button drops under a long name instead of squeezing it */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
          <span className="min-w-0 font-medium break-words">{name}</span>
          {box === 'closed' && (
            <button type="button" onClick={() => setBox('asked')} aria-label={`Add Venmo for ${name}`} className={buttonClass('quiet', 'sm', 'min-w-11 shrink-0')}>
              <AtSign aria-hidden="true" className="size-4" strokeWidth={1.5} />
              <span className="max-[359px]:sr-only">Venmo</span>
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={e => removeWithExit(e.currentTarget.closest('li'), onRemove)}
          aria-label={`Remove ${name}`}
          className="grid size-11 shrink-0 place-items-center rounded-[10px] text-text-muted transition-colors hover:bg-raised hover:text-text-primary active:bg-hover"
        >
          <X aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
        </button>
      </div>
      {box !== 'closed' && <label className="mt-1 mr-2 flex min-[360px]:ml-11 items-center gap-1 rounded-[10px] border border-control bg-field px-3 focus-within:border-gold">
        <span aria-hidden="true" className="text-sm text-text-muted">@</span>
        <input
          type="text"
          // Only after a tap on Add Venmo, so the keyboard opens with the box
          autoFocus={box === 'asked'}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Venmo handle (optional)"
          aria-label={`Venmo handle for ${name} (optional)`}
          value={venmoHandle ?? ''}
          onChange={e => onVenmoChange(e.target.value)}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-muted"
        />
      </label>}
    </li>
  )
}
