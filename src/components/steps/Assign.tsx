'use client'

import { useState, useImperativeHandle, useRef, useEffect, type CSSProperties, type Ref } from 'react'
import { Toggle } from '@ui-sdk/react/toggle'
import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress'
import { ArrowDown, Check, TriangleAlert, Users } from 'lucide-react'
import type { Item, Person } from '@/lib/types'
import { Button, buttonClass } from '@/components/ui/Button'
import { PageTitle } from '@/components/ui/Screen'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/money'
import { computeSplit } from '@/lib/splitting'

const CHIP = 'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] data-pressed:font-medium'
const PERSON_CHIP = 'border-control text-text-secondary hover:bg-raised data-pressed:border-(--person) data-pressed:bg-[color-mix(in_srgb,var(--person)_34%,var(--color-surface))] data-pressed:text-text-primary data-pressed:hover:bg-[color-mix(in_srgb,var(--person)_34%,var(--color-surface))]'

interface Props {
  people: Person[]
  items: Item[]
  // For the running totals, which include each person's share of tax and tip
  tax: number
  tip: number
  total: number
  currency?: string
  onDone: (items: Item[]) => void
  // Fires on every assignment change so the saved draft survives a refresh
  onEdit?: (items: Item[]) => void
  ref?: Ref<{ submit: () => void }>
  onReadyChange?: (ready: boolean) => void
}

export function Assign({ people, items: initialItems, tax, tip, total, currency, onDone, onEdit, ref, onReadyChange }: Props) {
  const [items, setItems] = useState<Item[]>(initialItems)
  const itemCardRefs = useRef<Record<string, HTMLLIElement | null>>({})

  // What Clear removed, offered back until the next change
  const [cleared, setCleared] = useState<Item[] | null>(null)

  function toggleAssign(itemId: string, personId: string) {
    setCleared(null)
    setItems(prev => prev.map(item => {
      if (item.id !== itemId) return item
      const assigned = item.assignedTo.includes(personId)
        ? item.assignedTo.filter(id => id !== personId)
        : [...item.assignedTo, personId]
      return { ...item, assignedTo: assigned }
    }))
  }

  function assignAll(itemId: string) {
    setCleared(null)
    setItems(prev => prev.map(item => {
      if (item.id !== itemId) return item
      const allAssigned = allIds.every(id => item.assignedTo.includes(id))
      return { ...item, assignedTo: allAssigned ? [] : allIds }
    }))
  }

  function splitEqually() {
    setCleared(null)
    setItems(prev => prev.map(item => ({ ...item, assignedTo: allIds })))
  }

  function undoClear() {
    if (cleared) setItems(cleared)
    setCleared(null)
  }

  function clearAll() {
    setCleared(items)
    setItems(prev => prev.map(item => ({ ...item, assignedTo: [] })))
    const firstId = items[0]?.id
    if (firstId) {
      setTimeout(() => {
        itemCardRefs.current[firstId]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 0)
    }
  }

  const allIds = people.map(p => p.id)
  const isSplitEqually = people.length > 0 && items.every(item =>
    allIds.length === item.assignedTo.length && allIds.every(id => item.assignedTo.includes(id))
  )

  // Same maths as the Totals screen, so the figures match it once all is assigned
  const runningTotals = computeSplit(people, items, tax, tip, total, currency)

  const unassigned = items.filter(i => i.assignedTo.length === 0)
  const canContinue = unassigned.length === 0
  const assignedCount = items.length - unassigned.length
  const assignedLabel = `${assignedCount} of ${items.length} items assigned`

  // No deps: rebuilt each render so submit() always sees the current items
  useImperativeHandle(ref, () => ({ submit: () => onDone(items) }))

  useEffect(() => {
    onReadyChange?.(canContinue)
  }, [canContinue, onReadyChange])

  const onEditRef = useRef(onEdit)
  useEffect(() => { onEditRef.current = onEdit })

  useEffect(() => {
    onEditRef.current?.(items)
  }, [items])

  return (
    <div>
      <PageTitle title="Who had what?">Tap names on each item. Tap more than one to share it.</PageTitle>

      {/* Pinned while the list scrolls, so each tap's effect stays in view */}
      <div
        role="group"
        aria-label="Running totals"
        className="sticky top-0 z-10 -mx-5 mb-3 flex flex-wrap gap-x-4 gap-y-1 border-b border-border bg-bg px-5 py-3"
      >
        {runningTotals.map(share => (
          <span key={share.personId} data-testid="running-total" data-person={share.name} className="inline-flex items-center gap-2 text-sm tabular-nums">
            <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: people.find(p => p.id === share.personId)?.color ?? 'var(--color-control)' }} />
            <span className="text-text-secondary">{share.name}</span>{' '}
            {/* Keyed by amount, so a change replays the bump */}
            <span key={share.total} className="inline-block animate-bump font-semibold">{formatMoney(share.total, currency)}</span>
          </span>
        ))}
        <Progress value={assignedCount} max={items.length || 1} aria-label="Items assigned" getValueLabel={() => assignedLabel} className="flex basis-full items-center gap-3">
          <ProgressTrack className="h-1 flex-1 overflow-hidden rounded-full bg-raised">
            <ProgressIndicator className="h-full rounded-full bg-gold transition-[width] duration-300 ease-soft motion-reduce:transition-none" />
          </ProgressTrack>
          <span aria-hidden="true" className="text-xs text-text-muted tabular-nums">{assignedLabel}</span>
        </Progress>
      </div>

      <div className="mb-4 flex gap-2">
        <Toggle
          pressed={isSplitEqually}
          onPressedChange={splitEqually}
          className={buttonClass('secondary', 'sm', 'flex-1 data-pressed:border-gold data-pressed:text-gold')}
        >
          <Users aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
          Split everything equally
        </Toggle>
        <Button variant="quiet" size="sm" className="w-20" onClick={cleared ? undoClear : clearAll} disabled={!cleared && assignedCount === 0}>
          {cleared ? 'Undo' : 'Clear'}
        </Button>
      </div>

      <ul className="flex flex-col gap-3">
        {items.map(item => {
          const allAssigned = people.length > 0 && people.every(p => item.assignedTo.includes(p.id))
          const isUnassigned = item.assignedTo.length === 0

          return (
            <li key={item.id} ref={el => { itemCardRefs.current[item.id] = el }}>
              <div
                role="group"
                aria-label={`${item.name}${isUnassigned ? ' — not assigned to anyone yet' : ''}`}
                className={cn('rounded-2xl border bg-surface p-4 transition-colors duration-300', isUnassigned ? 'border-dashed border-control' : 'border-border')}
              >
                <div className="flex items-baseline gap-2">
                  <span className="min-w-0 font-medium break-words">{item.name}</span>
                  <span aria-hidden="true" className="leader" />
                  <span className="shrink-0 font-semibold tabular-nums">{formatMoney(item.price, currency)}</span>
                </div>
                {/* Always one line, so card height never shifts as people are tapped */}
                <p className={cn('mt-1 flex items-center gap-2 text-xs', isUnassigned ? 'text-warn' : 'text-text-muted')}>
                  {item.confidence !== undefined && item.confidence < 0.8 && (
                    <span className="inline-flex items-center gap-1 text-warn" title={`Scan confidence: ${Math.round(item.confidence * 100)}%`}>
                      <TriangleAlert aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
                      Check price ·
                    </span>
                  )}
                  {isUnassigned
                    ? 'Not assigned yet'
                    : item.assignedTo.length > 1
                      ? `${formatMoney(item.price / item.assignedTo.length, currency)} each`
                      : 'Not shared'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Toggle
                    pressed={allAssigned}
                    onPressedChange={() => assignAll(item.id)}
                    aria-label={`Assign ${item.name} to everyone`}
                    className={cn(CHIP, 'border-control text-text-primary hover:bg-raised data-pressed:border-text-primary data-pressed:bg-text-primary data-pressed:text-ink data-pressed:hover:bg-text-primary')}
                  >
                    Everyone
                  </Toggle>

                  {people.map(person => {
                    const selected = item.assignedTo.includes(person.id)
                    const color = person.color ?? 'var(--color-gold)'

                    return (
                      <Toggle
                        key={person.id}
                        pressed={selected}
                        onPressedChange={() => toggleAssign(item.id, person.id)}
                        aria-label={`${person.name} — ${item.name}`}
                        className={cn(CHIP, PERSON_CHIP)}
                        style={{ '--person': color } as CSSProperties}
                      >
                        {selected
                          ? <Check aria-hidden="true" className="size-4 animate-pop" strokeWidth={2} />
                          : <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: color }} />}
                        {person.name}
                      </Toggle>
                    )
                  })}
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      {!canContinue && (
        <div className="sticky bottom-0 z-10 -mx-5 mt-3 flex items-center justify-between gap-3 border-t border-border bg-bg px-5 py-2">
          <p role="status" className="text-sm text-warn">
            {unassigned.length} item{unassigned.length !== 1 ? 's' : ''} still need{unassigned.length === 1 ? 's' : ''} to be assigned
          </p>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Go to next unassigned item"
            onClick={() => itemCardRefs.current[unassigned[0].id]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          >
            <ArrowDown aria-hidden="true" className="size-4" strokeWidth={1.5} />
            Next
          </Button>
        </div>
      )}
    </div>
  )
}
