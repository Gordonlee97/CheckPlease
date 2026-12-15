'use client'

import { useState, useImperativeHandle, useRef, useEffect, type CSSProperties, type Ref } from 'react'
import { Toggle } from '@ui-sdk/react/toggle'
import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress'
import { Check, TriangleAlert, Users } from 'lucide-react'
import type { Item, Person } from '@/lib/types'
import { Button, buttonClass } from '@/components/ui/Button'
import { PageTitle } from '@/components/ui/Screen'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/money'
import { computeSplit } from '@/lib/splitting'

const CHIP = 'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]'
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
}

export function Assign({ people, items: initialItems, tax, tip, total, currency, onDone, onEdit, ref }: Props) {
  const [items, setItems] = useState<Item[]>(initialItems)
  const itemCardRefs = useRef<Record<string, HTMLLIElement | null>>({})

  const totalsRef = useRef<HTMLDivElement>(null)

  // To just below the pinned totals: centred, a tall card's name could end up under them
  function showItem(itemId: string) {
    const card = itemCardRefs.current[itemId]
    if (!card) return
    card.style.scrollMarginTop = `${(totalsRef.current?.offsetHeight ?? 0) + 8}px`
    card.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // What Clear or Split equally overwrote, offered back until the next change
  const [undo, setUndo] = useState<Item[] | null>(null)

  function toggleAssign(itemId: string, personId: string) {
    setUndo(null)
    setItems(prev => prev.map(item => {
      if (item.id !== itemId) return item
      const assigned = item.assignedTo.includes(personId)
        ? item.assignedTo.filter(id => id !== personId)
        : [...item.assignedTo, personId]
      return { ...item, assignedTo: assigned }
    }))
  }

  function assignAll(itemId: string) {
    setUndo(null)
    setItems(prev => prev.map(item => {
      if (item.id !== itemId) return item
      const allAssigned = allIds.every(id => item.assignedTo.includes(id))
      return { ...item, assignedTo: allAssigned ? [] : allIds }
    }))
  }

  function splitEqually() {
    if (isSplitEqually) return
    // With nothing assigned there's nothing new to lose, so keep what Clear held
    setUndo(items.some(i => i.assignedTo.length > 0) ? items : undo)
    setItems(prev => prev.map(item => ({ ...item, assignedTo: allIds })))
  }

  function applyUndo() {
    if (undo) setItems(undo)
    setUndo(null)
  }

  function clearAll() {
    setUndo(items)
    setItems(prev => prev.map(item => ({ ...item, assignedTo: [] })))
    const firstId = items[0]?.id
    if (firstId) {
      setTimeout(() => showItem(firstId), 0)
    }
  }

  const allIds = people.map(p => p.id)
  const isSplitEqually = people.length > 0 && items.every(item =>
    allIds.length === item.assignedTo.length && allIds.every(id => item.assignedTo.includes(id))
  )

  // Same maths as the Totals screen, so the figures match it once all is assigned
  const runningTotals = computeSplit(people, items, tax, tip, total, currency)

  const unassigned = items.filter(i => i.assignedTo.length === 0)
  const assignedCount = items.length - unassigned.length
  const assignedLabel = `${assignedCount} of ${items.length} items assigned`

  // No deps: rebuilt each render so submit() always sees the current items.
  // With items still unassigned it goes to the first of them instead of moving on.
  useImperativeHandle(ref, () => ({
    submit: () => {
      if (unassigned.length === 0) return onDone(items)
      showItem(unassigned[0].id)
    },
  }))

  const onEditRef = useRef(onEdit)
  useEffect(() => { onEditRef.current = onEdit })

  useEffect(() => {
    onEditRef.current?.(items)
  }, [items])

  return (
    <div>
      <PageTitle title="Who had what?" />

      {/* Pinned while the list scrolls. Equal columns that wrap, so everyone is in
          view and a changing amount can never push a name onto a new line. The
          height is capped so a very big table can't cover the items */}
      <div ref={totalsRef} role="group" aria-label="Running totals" className="sticky top-0 z-10 -mx-5 mb-3 border-b border-border bg-bg">
        {/* Columns fit the bill total, the most anyone can owe, so they never
            overflow and don't move while items are assigned */}
        <div
          className="grid max-h-[40dvh] grid-cols-[repeat(auto-fit,minmax(max(4.5rem,var(--amount)),1fr))] gap-x-3 gap-y-2 overflow-y-auto px-5 py-3"
          style={{ '--amount': `${formatMoney(total, currency).length}ch` } as CSSProperties}
        >
          {runningTotals.map(share => (
            <div key={share.personId} data-testid="running-total" data-person={share.name} className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs text-text-secondary">
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: people.find(p => p.id === share.personId)?.color ?? 'var(--color-control)' }} />
                <span className="truncate">{share.name}</span>
              </p>
              {/* Keyed by their items and how many share each, so a change there replays the bump
                  and a cent of tax or tip rounding doesn't */}
              <p key={items.filter(i => i.assignedTo.includes(share.personId)).map(i => `${i.id}/${i.assignedTo.length}`).join()} className="animate-bump text-base font-semibold whitespace-nowrap tabular-nums">{formatMoney(share.total, currency)}</p>
            </div>
          ))}
        </div>
        <Progress value={assignedCount} max={items.length || 1} aria-label="Items assigned" getValueLabel={() => assignedLabel}>
          <ProgressTrack className="block h-0.5 bg-raised">
            <ProgressIndicator className="h-full bg-gold transition-[width] duration-300 ease-soft motion-reduce:transition-none" />
          </ProgressTrack>
        </Progress>
      </div>

      <div className="mb-3 flex justify-end">
        <Toggle
          pressed={isSplitEqually}
          onPressedChange={splitEqually}
          className={buttonClass('quiet', 'sm', 'data-pressed:text-gold')}
        >
          <Users aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
          Split equally
        </Toggle>
        <Button variant="quiet" size="sm" onClick={undo ? applyUndo : clearAll} disabled={!undo && assignedCount === 0}>
          {undo ? 'Undo' : 'Clear'}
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
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-medium break-words">{item.name}</span>
                  <span className="flex shrink-0 items-baseline gap-1.5">
                    {item.confidence !== undefined && item.confidence < 0.8 && (
                      <span role="img" aria-label="Check price" title={`Scan confidence: ${Math.round(item.confidence * 100)}%`} className="self-center text-warn">
                        <TriangleAlert aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
                      </span>
                    )}
                    <span className="font-semibold tabular-nums">{formatMoney(item.price, currency)}</span>
                  </span>
                </div>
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
                        {/* One slot for both marks, so tapping never changes the width */}
                        <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center">
                          {selected
                            ? <Check className="size-4 animate-pop" strokeWidth={2} />
                            : <span className="size-2 rounded-full" style={{ backgroundColor: color }} />}
                        </span>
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

      {/* The page's bottom button shows this count; a new button label isn't read out */}
      <p role="status" className="sr-only">
        {unassigned.length > 0 ? `${unassigned.length} left to assign` : 'All items assigned'}
      </p>
    </div>
  )
}
