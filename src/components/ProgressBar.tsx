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
            <span className={cn(
              'h-1 w-full rounded-full transition-colors duration-150',
              isCurrent ? 'bg-gold' : isDone ? 'bg-gold/45 group-hover:bg-gold/70' : 'bg-raised'
            )} />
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
