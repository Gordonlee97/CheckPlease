'use client'

import { cn } from '@/lib/cn'
import type { Step } from '@/lib/types'

const STEPS: { key: Step; label: string }[] = [
  { key: 'people', label: 'People' },
  { key: 'scan',   label: 'Scan'   },
  { key: 'review', label: 'Review' },
  { key: 'assign', label: 'Assign' },
  { key: 'summary', label: 'Totals' },
]

interface Props {
  current: Step
  completed: Set<Step>
  onNavigate: (step: Step) => void
}

export function ProgressBar({ current, completed, onNavigate }: Props) {
  return (
    <nav aria-label="Split progress" className="grid grid-cols-5 gap-1">
      {STEPS.map((step, idx) => {
        const isDone = completed.has(step.key)
        const isCurrent = step.key === current

        return (
          <button
            key={step.key}
            type="button"
            onClick={() => isDone && onNavigate(step.key)}
            disabled={!isDone}
            aria-current={isCurrent ? 'step' : undefined}
            aria-label={`Step ${idx + 1} of ${STEPS.length}: ${step.label}${isCurrent ? ' (current)' : isDone ? ' (done)' : ' (not reached yet)'}`}
            className="group flex min-h-11 flex-col justify-center gap-2 disabled:cursor-default"
          >
            <span className="h-1 w-full overflow-hidden rounded-full bg-raised">
              <span className={cn(
                'block h-full origin-left rounded-full transition-[scale,background-color] duration-300 ease-soft motion-reduce:transition-none',
                isCurrent ? 'bg-gold' : isDone ? 'bg-gold/45 group-hover:bg-gold/70' : 'scale-x-0 bg-gold'
              )} />
            </span>
            <span className={cn(
              'text-xs leading-4 select-none',
              isCurrent ? 'font-medium text-text-primary' : isDone ? 'text-text-secondary' : 'text-text-muted'
            )}>
              {step.label}
            </span>
          </button>
        )
      })}
    </nav>
  )
}
