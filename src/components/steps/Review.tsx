'use client'

import { useState, useImperativeHandle, useEffect, useRef, useId, type Ref, type FocusEvent } from 'react'
import { flushSync } from 'react-dom'
import { v4 as uuidv4 } from 'uuid'
import { ArrowUp, Plus, TriangleAlert } from 'lucide-react'
import type { Item } from '@/lib/types'
import { Textarea } from '@ui-sdk/react/textarea'
import { Input, inputClass } from '@/components/ui/Input'
import { removeWithExit } from '@/lib/removeWithExit'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { PageTitle } from '@/components/ui/Screen'
import { cn } from '@/lib/cn'
import { currencySymbol, formatMoney, normalizeCurrency, parseAmount, DEFAULT_CURRENCY } from '@/lib/money'

interface ItemInput {
  id: string
  name: string
  priceStr: string
  assignedTo: string[]
  confidence?: number
}

function blankItem(): ItemInput {
  return { id: uuidv4(), name: '', priceStr: '', assignedTo: [] }
}

// An untouched row (the starter row, or one added by mistake) is ignored.
function isEmptyRow(item: ItemInput): boolean {
  return !item.name.trim() && !item.priceStr.trim()
}

// Zero shows as an empty box with a 0.00 hint, so typing never lands after
// a leftover "0.00".
function toMoneyInput(amount: number): string {
  return amount ? amount.toFixed(2) : ''
}

// Selecting on focus means typing replaces the amount instead of appending
function selectAll(e: FocusEvent<HTMLInputElement>) {
  e.currentTarget.select()
}

// Zero is a free item and a negative price a discount; only an empty or
// unreadable box means there is no price.
function hasPrice(item: ItemInput): boolean {
  return Number.isFinite(parseAmount(item.priceStr))
}

function isComplete(item: ItemInput): boolean {
  return Boolean(item.name.trim()) && hasPrice(item)
}

function isLowConfidence(item: ItemInput): boolean {
  return item.confidence !== undefined && item.confidence < 0.8
}

// Currencies offered in the override. The detected one is added if missing.
const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'MXN', 'KRW']

export interface ReviewResult {
  items: Item[]
  tax: number
  tip: number
  total: number
  label?: string
  currency: string
}

interface Props {
  items: Item[]
  tax: number
  tip: number
  // Subtotal printed on the receipt; 0 or absent when there isn't one to check against
  receiptSubtotal?: number
  label?: string
  currency?: string
  onDone: (result: ReviewResult) => void
  // Fires on every edit so the saved draft survives a refresh mid-typing
  onEdit?: (result: ReviewResult) => void
  ref?: Ref<{ submit: () => void }>
  onReadyChange?: (ready: boolean) => void
}

export function Review({ items: initialItems, tax: initTax, tip: initTip, receiptSubtotal, label: initLabel, currency: initCurrency, onDone, onEdit, ref, onReadyChange }: Props) {
  const [items, setItems] = useState<ItemInput[]>(() =>
    initialItems.map(i => ({
      id: i.id,
      name: i.name,
      priceStr: i.priceMissing ? '' : i.price.toFixed(2),
      assignedTo: i.assignedTo,
      confidence: i.confidence,
    }))
  )
  // Namespaced so two Review instances on one page can't collide on ids
  // as generic as "tax" and "total".
  const uid = useId()
  const itemRowRefs = useRef<Record<string, HTMLLIElement | null>>({})
  const [tax, setTax] = useState(toMoneyInput(initTax))
  const [tip, setTip] = useState(toMoneyInput(initTip))
  const [label, setLabel] = useState(initLabel ?? '')
  // Kept after closing, so the sheet still has its content while it slides away
  const [editingId, setEditingId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [isNewItem, setIsNewItem] = useState(false)
  const rowButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const [deleted, setDeleted] = useState<ItemInput | null>(null)
  const deletedRef = useRef(false)
  // The last item deleted and where it sat, offered back until another is opened
  const [removed, setRemoved] = useState<{ item: ItemInput; index: number } | null>(null)
  const [currency, setCurrency] = useState(normalizeCurrency(initCurrency) ?? DEFAULT_CURRENCY)

  // Total is always derived — no editable state, so tip/tax/items can never diverge from total
  const itemsSum = items.reduce((sum, i) => sum + (parseAmount(i.priceStr) || 0), 0)
  const computedTotal = itemsSum + Math.max(0, parseAmount(tax) || 0) + Math.max(0, parseAmount(tip) || 0)

  // A missed or misread line is the costliest scan error, and the subtotal is
  // what exposes it. It only warns: the receipt itself may be the one that's off.
  const subtotalMismatch = !!receiptSubtotal && Math.abs(itemsSum - receiptSubtotal) >= 0.005

  const hasLowConfidence = items.some(isLowConfidence)
  const symbol = currencySymbol(currency)

  // Tax and tip are never negative; item prices can be (discount lines)
  function formatCurrency(val: string, allowNegative = false): string {
    const num = parseAmount(val)
    if (isNaN(num)) return val
    return (allowNegative ? num : Math.max(0, num)).toFixed(2)
  }

  function updateItem(id: string, field: 'name' | 'priceStr', value: string) {
    setItems(prev => prev.map(item =>
      item.id === id
        ? { ...item, [field]: value, ...(field === 'priceStr' ? { confidence: undefined } : {}) }
        : item
    ))
  }

  function formatItem(id: string) {
    setItems(prev => prev.map(item => item.id === id ? { ...item, priceStr: formatCurrency(item.priceStr, true) } : item))
  }

  function removeItem(id: string) {
    setItems(prev => prev.filter(item => item.id !== id))
  }

  function openItem(id: string, isNew = false) {
    deletedRef.current = false
    setDeleted(null)
    setRemoved(null)
    setEditingId(id)
    setIsNewItem(isNew)
    setSheetOpen(true)
  }

  function addItem() {
    const item = blankItem()
    setItems(prev => [...prev, item])
    openItem(item.id, true)
  }

  function deleteItem(id: string) {
    const index = items.findIndex(i => i.id === id)
    const item = items[index]
    deletedRef.current = true
    setDeleted(item ?? null)
    setSheetOpen(false)
    removeWithExit(itemRowRefs.current[id], () => {
      removeItem(id)
      if (item && !isEmptyRow(item)) setRemoved({ item, index })
    })
  }

  function undoDelete() {
    if (!removed) return
    // Rendered at once, so focus can follow the row back as the Undo button goes
    flushSync(() => {
      setItems(prev => [...prev.slice(0, removed.index), removed.item, ...prev.slice(removed.index)])
      setRemoved(null)
    })
    rowButtonRefs.current[removed.item.id]?.focus()
  }

  function focusNextReviewInput(currentEl: HTMLElement) {
    const all = Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-review-input]'))
    const idx = all.indexOf(currentEl as HTMLInputElement)
    if (idx >= 0 && idx < all.length - 1) {
      all[idx + 1].focus()
      all[idx + 1].select()
    }
  }

  // Continuing takes complete rows only (anything else blocks it). The saved
  // draft takes every row with something in it, so an item still waiting on
  // its price survives a refresh or a trip Back; it is saved as 0, marked missing.
  function currentResult(onlyComplete = true): ReviewResult {
    const rows = onlyComplete ? items.filter(isComplete) : items.filter(i => !isEmptyRow(i))
    return {
      items: rows.map(i => ({ id: i.id, name: i.name, price: parseAmount(i.priceStr) || 0, priceMissing: !hasPrice(i) || undefined, assignedTo: i.assignedTo, confidence: i.confidence })),
      tax: Math.max(0, parseAmount(tax) || 0),
      tip: Math.max(0, parseAmount(tip) || 0),
      total: computedTotal,
      label: label.trim() || undefined,
      currency,
    }
  }

  function handleDone() {
    if (!canContinue) return
    onDone(currentResult())
  }

  // A half-filled row means the scan missed something. Silently dropping it
  // would quietly remove money from the split, so it blocks instead.
  const incomplete = items.filter(i => !isEmptyRow(i) && !isComplete(i))
  const missingPrice = incomplete.filter(i => !hasPrice(i)).length
  const missingName = incomplete.length - missingPrice
  const canContinue = incomplete.length === 0 && items.some(isComplete)

  // No deps: rebuilt each render so submit() always sees the current items
  useImperativeHandle(ref, () => ({ submit: handleDone }))

  useEffect(() => {
    onReadyChange?.(canContinue)
  }, [canContinue, onReadyChange])

  const onEditRef = useRef(onEdit)
  useEffect(() => { onEditRef.current = onEdit })

  // Keep the parent's draft in step with what's typed, so a refresh keeps it
  useEffect(() => {
    onEditRef.current?.(currentResult(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- currentResult reads exactly these
  }, [items, tax, tip, computedTotal, label, currency])

  // A row nothing was typed into isn't listed, so abandoning "Add item" leaves no trace
  const listed = items.filter(i => !isEmptyRow(i))
  const editing = items.find(i => i.id === editingId) ?? deleted
  // Empty, or only the start of "-5" or ".50", isn't a mistake yet
  const badPrice = !!editing && !hasPrice(editing) && !/^-?\.?$/.test(editing.priceStr.trim())

  return (
    <div>
      <PageTitle title="Review items">{listed.length ? 'Tap an item to fix it' : 'Add what was on the bill'}</PageTitle>

      {hasLowConfidence && (
        <p role="status" className="mb-4 flex gap-3 rounded-2xl border border-warn bg-surface p-4 text-sm">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-warn" strokeWidth={1.5} />
          Some prices were hard to read. Check the marked items against the receipt.
        </p>
      )}

      <div className="mb-6">
        <label htmlFor={`${uid}-restaurant`} className="mb-2 block text-sm text-text-secondary">Restaurant</label>
        <Input
          id={`${uid}-restaurant`}
          value={label}
          onChange={e => setLabel(e.target.value)}
          placeholder="Restaurant name (optional)"
        />
      </div>

      <h2 className="mb-2 text-sm font-medium text-text-secondary">Items</h2>
      {listed.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {listed.map(item => (
            <li key={item.id} ref={el => { itemRowRefs.current[item.id] = el }} className="animate-rise">
              <button
                type="button"
                ref={el => { rowButtonRefs.current[item.id] = el }}
                onClick={() => openItem(item.id)}
                className="flex min-h-16 w-full items-center gap-3 py-3 pr-2 pl-4 text-left transition-colors hover:bg-raised focus-visible:-outline-offset-2 active:bg-hover"
              >
                <span className="min-w-0 grow">
                  <span className={cn('block wrap-break-word', !item.name.trim() && 'text-danger')}>{item.name.trim() || 'Add name'}</span>
                  {isLowConfidence(item) && (
                    <span className="mt-1 flex items-center gap-1.5 text-xs text-warn" title={`Scan confidence: ${Math.round(item.confidence! * 100)}%`}>
                      <TriangleAlert aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
                      <span>Check this price<span className="sr-only">, low scan confidence</span></span>
                    </span>
                  )}
                </span>
                {/* Colour only where it means something: money off, doubtful, or missing */}
                <span
                  className={cn(
                    'shrink-0 rounded-md px-2 py-0.5 font-medium tabular-nums',
                    !hasPrice(item) ? 'bg-danger/15 text-danger'
                      : isLowConfidence(item) ? 'bg-warn/15 text-warn'
                      : parseAmount(item.priceStr) < 0 && 'bg-success/15 text-success'
                  )}
                >
                  {hasPrice(item) ? formatMoney(parseAmount(item.priceStr), currency) : 'Add price'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div role="status">
        {removed && (
          <div className="mt-2 flex animate-rise items-center justify-between gap-3 pl-4">
            <p className="min-w-0 truncate text-sm text-text-secondary">Deleted {removed.item.name.trim() || 'item'}</p>
            <Button variant="quiet" size="sm" className="text-gold!" onClick={undoDelete}>Undo</Button>
          </div>
        )}
      </div>

      <Button ref={addButtonRef} variant="secondary" fullWidth className="mt-3" onClick={addItem}>
        <Plus aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
        Add item
      </Button>

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={isNewItem ? 'New item' : 'Edit item'}
        initialFocus="[data-item-name]"
        finalFocus={() => (!deletedRef.current && rowButtonRefs.current[editingId ?? '']) || addButtonRef.current}
      >
        {editing && (
          <>
            <label htmlFor={`${uid}-item-name`} className="mt-4 mb-2 block text-sm text-text-secondary">Name</label>
            {/* Wraps so a long name stays readable, but is still one line of text */}
            <Textarea
              id={`${uid}-item-name`}
              autoResize
              rows={1}
              enterKeyHint="next"
              className={cn(inputClass, 'block w-full resize-none py-3.25 leading-5 wrap-break-word')}
              value={editing.name}
              onChange={e => updateItem(editing.id, 'name', e.target.value.replace(/[\r\n]+/g, ' '))}
              onKeyDown={e => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                e.preventDefault()
                focusNextReviewInput(e.currentTarget)
              }}
              placeholder="Item name"
              aria-label="Item name"
              aria-invalid={!isEmptyRow(editing) && !editing.name.trim()}
              data-item-name
              data-review-input
            />
            <label htmlFor={`${uid}-item-price`} className="mt-4 mb-2 block text-sm text-text-secondary">Price ({symbol})</label>
            <Input
              id={`${uid}-item-price`}
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              placeholder="0.00"
              className={cn('tabular-nums', isLowConfidence(editing) && 'border-warn')}
              value={editing.priceStr}
              aria-label={editing.name.trim() ? `Price for ${editing.name.trim()}` : 'Item price'}
              aria-invalid={!isEmptyRow(editing) && !hasPrice(editing)}
              aria-describedby={badPrice ? `${uid}-item-error`
                : isLowConfidence(editing) ? `${uid}-item-check` : undefined}
              onChange={e => updateItem(editing.id, 'priceStr', e.target.value)}
              onFocus={selectAll}
              onBlur={() => formatItem(editing.id)}
              onKeyDown={e => {
                if (e.key !== 'Enter') return
                // Otherwise the same keypress also presses whatever takes focus next
                e.preventDefault()
                formatItem(editing.id)
                setSheetOpen(false)
              }}
              data-review-input
            />
            {badPrice && (
              <p id={`${uid}-item-error`} className="mt-2 text-xs text-danger">Enter a number, like 12.50</p>
            )}
            {isLowConfidence(editing) && (
              <p id={`${uid}-item-check`} className="mt-2 text-xs text-warn">Check this price against the receipt</p>
            )}
            {/* Only Done is filled, so it's where the eye goes */}
            <div className="mt-6 flex items-center justify-between gap-3">
              <Button variant="quiet" className="text-danger! hover:text-danger!" onClick={() => deleteItem(editing.id)}>Delete item</Button>
              <Button className="min-w-32" onClick={() => { formatItem(editing.id); setSheetOpen(false) }}>Done</Button>
            </div>
          </>
        )}
      </Sheet>

      <div role="status" data-testid="nothing-to-continue">
        {!canContinue && incomplete.length === 0 && (
          <p className="mt-3 animate-rise text-center text-sm text-text-muted">Add at least one item with a name and price</p>
        )}
      </div>

      {incomplete.length > 0 && (
        <div className="animate-rise mt-4 flex flex-col items-center gap-3 rounded-2xl border border-danger bg-surface p-4">
          <p role="status" className="text-sm text-danger">
            {[
              missingPrice > 0 && `${missingPrice} item${missingPrice !== 1 ? 's' : ''} need${missingPrice === 1 ? 's' : ''} a price`,
              missingName > 0 && `${missingName} item${missingName !== 1 ? 's' : ''} need${missingName === 1 ? 's' : ''} a name`,
            ].filter(Boolean).join(' · ')}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => itemRowRefs.current[incomplete[0].id]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          >
            <ArrowUp aria-hidden="true" className="size-4" strokeWidth={1.5} />
            Go to item
          </Button>
        </div>
      )}

      {subtotalMismatch && (
        <p role="status" data-testid="subtotal-mismatch" className="animate-rise mt-4 flex gap-3 rounded-2xl border border-warn bg-surface p-4 text-sm">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-warn" strokeWidth={1.5} />
          <span>Items add up to {formatMoney(itemsSum, currency)}, but the receipt&apos;s subtotal is {formatMoney(receiptSubtotal, currency)}. An item may be missing or misread.</span>
        </p>
      )}

      <h2 className="mt-6 mb-2 text-sm font-medium text-text-secondary">Totals</h2>
      {/* Same rows as the item list, so amounts line up down the screen */}
      <div className="divide-y divide-border rounded-2xl border border-border bg-surface">
        {([
          { name: 'Tax', value: tax, set: setTax, onEnter: focusNextReviewInput },
          { name: 'Tip', value: tip, set: setTip, onEnter: (el: HTMLElement) => el.blur() },
        ] as const).map(({ name, value, set, onEnter }) => (
          <div key={name} className="flex min-h-16 items-center gap-3 pr-2 pl-4">
            <label htmlFor={`${uid}-${name}`} className="flex grow items-center self-stretch">{name}</label>
            {/* Tinted rather than boxed: enough to show it can be typed in */}
            {/* A label, so a tap anywhere on the box reaches the field */}
            <label className="flex h-11 items-center rounded-md border border-transparent bg-raised px-2 font-medium focus-within:border-gold">
              <span aria-hidden="true">{symbol}</span>
              <input
                id={`${uid}-${name}`}
                type="text"
                inputMode="decimal"
                enterKeyHint={name === 'Tax' ? 'next' : 'done'}
                placeholder="0.00"
                className="box-content bg-transparent text-right tabular-nums outline-none placeholder:text-text-secondary"
                // A point or comma is about half a digit wide; empty fits the 0.00 hint
                style={{ width: `${(value || '0.00').length - 0.5 * (value || '0.00').replace(/[^.,]/g, '').length}ch` }}
                value={value}
                onChange={e => set(e.target.value)}
                onFocus={selectAll}
                onBlur={() => set(formatCurrency(value))}
                onKeyDown={e => { if (e.key === 'Enter') onEnter(e.currentTarget) }}
                data-review-input
              />
            </label>
          </div>
        ))}
        <div className="flex min-h-16 items-center justify-between gap-3 pr-2 pl-4">
          <label htmlFor={`${uid}-total`} className="font-medium">Total</label>
          <output id={`${uid}-total`} className="px-2 text-lg font-semibold tabular-nums">{formatMoney(computedTotal, currency)}</output>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end gap-3">
        <label htmlFor={`${uid}-currency`} className="text-sm text-text-secondary">Currency</label>
        <select
          id={`${uid}-currency`}
          value={currency}
          onChange={e => setCurrency(e.target.value)}
          className="min-h-11 rounded-[10px] border border-control bg-raised px-3 text-sm text-text-primary"
        >
          {[...new Set([currency, ...CURRENCIES])].map(code => (
            <option key={code} value={code}>{code}</option>
          ))}
        </select>
      </div>
    </div>
  )
}
