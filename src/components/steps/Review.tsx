'use client'

import { useState, useImperativeHandle, useEffect, useRef, useId, type Ref, type FocusEvent, type ComponentProps } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { ArrowUp, Plus, TriangleAlert, X } from 'lucide-react'
import type { Item } from '@/lib/types'
import { Textarea } from '@ui-sdk/react/textarea'
import { Input, inputClass } from '@/components/ui/Input'
import { removeWithExit } from '@/lib/removeWithExit'
import { Button } from '@/components/ui/Button'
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

// A negative price is a discount or comp line, which lowers the bill; only a
// missing or zero price means the scan didn't read an amount.
function hasPrice(item: ItemInput): boolean {
  const price = parseAmount(item.priceStr)
  return Number.isFinite(price) && price !== 0
}

function isComplete(item: ItemInput): boolean {
  return Boolean(item.name.trim()) && hasPrice(item)
}

function isLowConfidence(item: ItemInput): boolean {
  return item.confidence !== undefined && item.confidence < 0.8
}

// Currencies offered in the override. The detected one is added if missing.
const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'MXN', 'KRW']

function MoneyField({ symbol, className, ...props }: ComponentProps<'input'> & { symbol: string }) {
  return (
    <div className="flex w-28 shrink-0 items-center gap-1">
      <span className="shrink-0 text-sm text-text-muted">{symbol}</span>
      <Input type="text" inputMode="decimal" placeholder="0.00" className={cn('min-w-0 text-right tabular-nums', className)} {...props} />
    </div>
  )
}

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
    initialItems.length === 0
      // Manual entry (or a scan that found nothing): give them a row to type into
      ? [blankItem()]
      : initialItems.map(i => ({
          id: i.id,
          name: i.name,
          priceStr: toMoneyInput(i.price),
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
  // The row "Add item" just created, so it can take focus as it mounts
  const [addedItemId, setAddedItemId] = useState<string | null>(null)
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

  function addItem() {
    const item = blankItem()
    setItems(prev => [...prev, item])
    setAddedItemId(item.id)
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
  // its price survives a refresh or a trip Back; its price is saved as 0.
  function currentResult(onlyComplete = true): ReviewResult {
    const rows = onlyComplete ? items.filter(isComplete) : items.filter(i => !isEmptyRow(i))
    return {
      items: rows.map(i => ({ id: i.id, name: i.name, price: parseAmount(i.priceStr) || 0, assignedTo: i.assignedTo, confidence: i.confidence })),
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

  return (
    <div>
      <PageTitle title="Review items">Fix any mistakes before assigning</PageTitle>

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
      <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
        {items.map(item => (
          <li key={item.id} ref={el => { itemRowRefs.current[item.id] = el }} className="animate-rise py-3 pr-1 pl-3">
            <div className="flex flex-wrap items-center justify-end gap-2 min-[360px]:flex-nowrap">
              {/* Wraps so a long name stays readable, but is still one line of text */}
              <Textarea
                autoResize
                rows={1}
                enterKeyHint="next"
                className={cn(inputClass, 'block min-w-0 grow basis-full resize-none py-3.25 leading-5 wrap-break-word min-[360px]:basis-0')}
                value={item.name}
                onChange={e => updateItem(item.id, 'name', e.target.value.replace(/[\r\n]+/g, ' '))}
                onKeyDown={e => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                  e.preventDefault()
                  focusNextReviewInput(e.currentTarget)
                }}
                placeholder="Item name"
                autoFocus={item.id === addedItemId}
                aria-label="Item name"
                aria-invalid={!isEmptyRow(item) && !item.name.trim()}
                data-review-input
              />
              <MoneyField
                symbol={symbol}
                className={cn(isLowConfidence(item) && 'border-warn')}
                value={item.priceStr}
                aria-label={item.name.trim() ? `Price for ${item.name.trim()}` : 'Item price'}
                aria-invalid={!isEmptyRow(item) && !hasPrice(item)}
                onChange={e => updateItem(item.id, 'priceStr', e.target.value)}
                onFocus={selectAll}
                onBlur={() => formatItem(item.id)}
                onKeyDown={e => {
                  if (e.key !== 'Enter') return
                  // Otherwise the same keypress types into the next name field
                  e.preventDefault()
                  formatItem(item.id)
                  focusNextReviewInput(e.currentTarget)
                }}
                data-review-input
              />
              <button
                type="button"
                onClick={e => removeWithExit(e.currentTarget.closest('li'), () => removeItem(item.id))}
                className="grid h-11 w-9 shrink-0 place-items-center rounded-[10px] text-text-muted transition-colors hover:bg-raised hover:text-text-primary"
                aria-label="Remove item"
              >
                <X aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
              </button>
            </div>
            {isLowConfidence(item) && (
              <p className="mt-2 flex items-center gap-2 text-xs text-warn" title={`Scan confidence: ${Math.round(item.confidence! * 100)}%`}>
                <TriangleAlert aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
                <span>Check this price<span className="sr-only">, low scan confidence</span></span>
              </p>
            )}
          </li>
        ))}
      </ul>

      <Button variant="secondary" fullWidth className="mt-3" onClick={addItem}>
        <Plus aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
        Add item
      </Button>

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
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-3">
        {([
          { name: 'Tax', value: tax, set: setTax, onEnter: focusNextReviewInput },
          { name: 'Tip', value: tip, set: setTip, onEnter: (el: HTMLElement) => el.blur() },
        ] as const).map(({ name, value, set, onEnter }) => (
          <div key={name} className="flex items-center gap-2">
            <label htmlFor={`${uid}-${name}`} className="text-sm">{name}</label>
            <span aria-hidden="true" className="leader" />
            <MoneyField
              symbol={symbol}
              id={`${uid}-${name}`}
              value={value}
              onChange={e => set(e.target.value)}
              onFocus={selectAll}
              onBlur={() => set(formatCurrency(value))}
              onKeyDown={e => { if (e.key === 'Enter') onEnter(e.currentTarget) }}
              data-review-input
            />
          </div>
        ))}
        <div className="flex items-center gap-2 border-t border-dashed border-control pt-3">
          <label htmlFor={`${uid}-total`} className="font-medium">Total</label>
          <span aria-hidden="true" className="leader" />
          <MoneyField symbol={symbol} id={`${uid}-total`} readOnly value={computedTotal.toFixed(2)} className="cursor-default border-transparent bg-transparent font-semibold read-only:text-text-primary!" />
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
