'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { v4 as uuidv4 } from 'uuid'
import type { Person, Item, ScanResult, Step } from '@/lib/types'
import { saveSession } from '@/lib/storage'
import { recordNames } from '@/lib/savedNames'
import { getSavedGroup } from '@/lib/savedGroups'
import { getDraft, saveDraft, clearDraft, withPeople } from '@/lib/draft'
import { useShareActions } from '@/hooks/useShareActions'
import { AddPeople } from '@/components/steps/AddPeople'
import { Scan } from '@/components/steps/Scan'
import { Review, type ReviewResult } from '@/components/steps/Review'
import { Assign } from '@/components/steps/Assign'
import { SummaryView } from '@/components/steps/SummaryView'
import { ProgressBar } from '@/components/ProgressBar'
import { computeSplit } from '@/lib/splitting'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button, buttonClass } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ActionBar, BackButton, Toast } from '@/components/ui/Screen'
import { ShareButtons } from '@/components/ShareButtons'

const STEP_ORDER: Step[] = ['people', 'scan', 'review', 'assign', 'summary']

const STEP_BTN_LABEL: Record<Step, string> = {
  people: "That's everyone",
  scan: 'Scan receipt',
  review: 'Assign items',
  assign: 'See totals',
  summary: 'Done',
}

interface NextButtonProps {
  label: string
  disabled: boolean
  onClick: () => void
  // Points down the page, at what still needs doing, rather than on to the next step
  jump?: boolean
}

function NextButton({ label, disabled, onClick, jump }: NextButtonProps) {
  const Icon = jump ? ArrowDown : ArrowRight
  return (
    <Button
      variant={jump ? 'secondary' : 'primary'}
      fullWidth
      onClick={() => onClick()}
      disabled={disabled}
      aria-label={jump ? `${label}, go to the next one` : undefined}
    >
      {label}
      <Icon aria-hidden="true" className="size-[18px]" strokeWidth={2} />
    </Button>
  )
}

interface StepHandle {
  submit: () => void
}

interface Draft {
  people: Person[]
  items: Item[]
  subtotal: number
  tax: number
  tip: number
  total: number
  receiptSubtotal?: number
  label?: string
  currency?: string
}

const EMPTY_DRAFT: Draft = { people: [], items: [], subtotal: 0, tax: 0, tip: 0, total: 0 }

export default function NewSplitPage() {
  const router = useRouter()
  const [step, setStep] = useState<Step>('people')
  const [navDirection, setNavDirection] = useState<'forward' | 'back'>('forward')
  const [completedSteps, setCompletedSteps] = useState<Set<Step>>(new Set())
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [addPeopleKey, setAddPeopleKey] = useState(0)
  const [sessionId, setSessionId] = useState(() => uuidv4())
  const [createdAt, setCreatedAt] = useState(() => new Date().toISOString())
  const [scannedFile, setScannedFile] = useState<File | null>(null)
  const [canProceed, setCanProceed] = useState(false)
  // Saving to history on Done: a ref so two quick taps can't both start a save
  const savingRef = useRef(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  // Nothing is persisted until the stored draft (if any) has been consumed,
  // so an empty first render can't wipe it.
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect --
       Seeds the draft once from ?resume, ?group= and localStorage; none of
       those are available during prerender, so this can't move into render. */
    const params = new URLSearchParams(window.location.search)

    if (params.get('resume')) {
      const saved = getDraft()
      if (saved) {
        setSessionId(saved.sessionId)
        setCreatedAt(saved.createdAt)
        setDraft({
          people: saved.people,
          items: saved.items,
          subtotal: saved.subtotal,
          tax: saved.tax,
          tip: saved.tip,
          total: saved.total,
          receiptSubtotal: saved.receiptSubtotal,
          label: saved.label,
          currency: saved.currency,
        })
        setCompletedSteps(new Set(saved.completedSteps))
        setStep(saved.step)
        setAddPeopleKey(k => k + 1)
        setHydrated(true)
        return
      }
    }

    // Starting fresh: the home screen already confirmed discarding any draft
    clearDraft()

    const groupId = params.get('group')
    if (groupId) {
      const group = getSavedGroup(groupId)
      if (group) {
        const people = group.people.map(gp => ({
          id: uuidv4(),
          name: gp.name,
          color: gp.color,
          venmoHandle: gp.venmoHandle,
        }))
        setDraft(d => withPeople(d, people))
        setCanProceed(people.length >= 2)
        setAddPeopleKey(k => k + 1) // remount AddPeople with new initialPeople
      }
    }
    setHydrated(true)
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [])

  // Keep the stored draft in step with what's on screen
  useEffect(() => {
    if (!hydrated || step === 'summary') return
    // Nothing entered (or everything removed): there's nothing to resume, so
    // the last saved draft mustn't linger behind "Resume split"
    if (draft.people.length === 0 && draft.items.length === 0) {
      clearDraft()
      return
    }
    saveDraft({
      sessionId,
      createdAt,
      savedAt: new Date().toISOString(),
      step,
      completedSteps: [...completedSteps],
      ...draft,
    })
  }, [hydrated, sessionId, createdAt, step, completedSteps, draft])
  const stepRef = useRef<StepHandle>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  function navigate(toStep: Step) {
    const currentIdx = STEP_ORDER.indexOf(step)
    const toIdx = STEP_ORDER.indexOf(toStep)
    setNavDirection(toIdx >= currentIdx ? 'forward' : 'back')

    // Pre-compute readiness so the button never flashes disabled on arrival (#7)
    setCanProceed(
      toStep === 'summary' ||
      (toStep === 'people' && draft.people.length >= 2) ||
      (toStep === 'scan' && !!scannedFile) ||
      (toStep === 'review' && draft.items.some(i => i.name.trim() && !i.priceMissing))
    )

    // Navigating back: un-complete the target step and everything forward (#5)
    if (toIdx < currentIdx) {
      setCompletedSteps(prev => {
        const next = new Set(prev)
        STEP_ORDER.slice(toIdx).forEach(s => next.delete(s))
        return next
      })
    }

    scrollRef.current?.scrollTo({ top: 0 })
    setStep(toStep)
  }

  function goBack() {
    const idx = STEP_ORDER.indexOf(step)
    if (idx > 0) navigate(STEP_ORDER[idx - 1])
  }

  function markCompleted(s: Step) {
    setCompletedSteps(prev => new Set([...prev, s]))
  }

  function handlePeopleDone(people: Person[]) {
    recordNames(people.map(p => p.name))
    setDraft(d => withPeople(d, people))
    markCompleted('people')
    navigate('scan')
  }

  function handleScanDone(result: ScanResult) {
    const items: Item[] = result.items.map(i => ({
      id: uuidv4(),
      name: i.name,
      price: i.price,
      priceMissing: i.priceMissing,
      assignedTo: [],
      confidence: i.confidence,
    }))
    setDraft(d => ({
      ...d,
      items,
      subtotal: result.subtotal,
      tax: result.tax,
      tip: result.tip,
      total: result.total,
      receiptSubtotal: result.subtotal,
      label: result.label,
      currency: result.currency,
    }))
    markCompleted('scan')
    navigate('review')
  }

  function handleManualEntry() {
    // Items already in the draft (scanned, then came back) are kept for editing on Review
    markCompleted('scan')
    navigate('review')
  }

  function handleReviewDone(result: ReviewResult) {
    applyReview(result)
    markCompleted('review')
    navigate('assign')
  }

  function applyReview({ items, tax, tip, total, label, currency }: ReviewResult) {
    setDraft(d => ({
      ...d,
      items, tax, tip, total,
      subtotal: items.reduce((sum, i) => sum + i.price, 0),
      label, // Review starts from d.label, so undefined here means the user cleared it
      currency,
    }))
  }

  function handleAssignDone(items: Item[]) {
    setDraft(d => ({ ...d, items }))
    markCompleted('assign')
    navigate('summary')
  }

  function handleDiscard() {
    clearDraft()
    router.push('/')
  }

  async function handleSummaryDone() {
    const session = {
      id: sessionId,
      createdAt,
      label: draft.label,
      currency: draft.currency,
      people: draft.people,
      items: draft.items,
      subtotal: draft.subtotal,
      tax: draft.tax,
      tip: draft.tip,
      total: draft.total,
    }
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setSaveError(false)
    try {
      await saveSession(session)
    } catch (err) {
      // Storage can be full or blocked. The draft is untouched, so nothing is
      // lost: say so and let Done be tried again.
      console.error('[summary] saving to history failed:', err)
      savingRef.current = false
      setSaving(false)
      setSaveError(true)
      return
    }
    clearDraft() // it lives in history now
    router.push('/')
  }

  const session = {
    id: sessionId,
    createdAt,
    label: draft.label,
    currency: draft.currency,
    people: draft.people,
    items: draft.items,
    subtotal: draft.subtotal,
    tax: draft.tax,
    tip: draft.tip,
    total: draft.total,
  }
  const shares = step === 'summary'
    ? computeSplit(draft.people, draft.items, draft.tax, draft.tip, draft.total, draft.currency)
    : []
  const { toast, toastId, sharing, shareLink, copyText } = useShareActions(session, shares)

  const leftToAssign = step === 'assign' ? draft.items.filter(i => i.assignedTo.length === 0).length : 0

  let actions: React.ReactNode = null
  if (step === 'summary') {
    actions = (
      <>
        <ShareButtons sharing={sharing} onShare={shareLink} onCopy={copyText} />
        {saveError && (
          <p role="alert" className="text-center text-sm text-danger">
            Couldn&apos;t save this split to history. It&apos;s still here — share it, or tap Done to try again.
          </p>
        )}
        <Button variant="secondary" fullWidth onClick={() => { handleSummaryDone() }} disabled={saving}>Done</Button>
      </>
    )
  } else if (step === 'scan' && draft.items.length > 0) {
    // Back on Scan with items already read: moving on keeps them (and any
    // edits). Rescanning would wipe them and spend a paid scan, so that only
    // happens through an explicit Retake or Gallery.
    actions = (
      <NextButton
        label={scannedFile && !canProceed ? 'Scanning…' : 'Review items'}
        disabled={!!scannedFile && !canProceed}
        onClick={handleManualEntry}
      />
    )
  } else if (step !== 'scan' || canProceed || !!scannedFile) {
    actions = (
      <>
        {step === 'people' && !canProceed && (
          <p className="text-center text-sm text-text-muted">Add at least 2 people</p>
        )}
        <NextButton
          label={leftToAssign > 0 ? `${leftToAssign} left to assign`
            : step === 'scan' && !canProceed && scannedFile ? 'Scanning…'
            : STEP_BTN_LABEL[step]}
          disabled={step !== 'assign' && !canProceed}
          jump={leftToAssign > 0}
          onClick={() => stepRef.current?.submit()}
        />
      </>
    )
  }

  return (
    <main className="mx-auto flex h-dvh max-w-md flex-col">
      <div className="shrink-0 px-5 pt-3 pb-2">
        <div className="mb-1 flex min-h-11 items-center justify-between">
          {step !== 'people' ? <BackButton onClick={goBack} /> : <span />}
          <ConfirmDialog
            trigger="Cancel"
            triggerClassName={buttonClass('quiet', 'sm', '-mr-3')}
            title="Discard this split?"
            description="Everything you’ve entered for it will be removed."
            confirmLabel="Discard"
            cancelLabel="Keep editing"
            onConfirm={handleDiscard}
          />
        </div>

        <ProgressBar current={step} completed={completedSteps} onNavigate={navigate} />
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-x-clip overflow-y-auto px-5">
        <div key={step} className={cn('pt-4 pb-6', navDirection === 'forward' ? 'animate-slide-from-right' : 'animate-slide-from-left')}>
          {step === 'people' && (
            <AddPeople
              key={addPeopleKey}
              initialPeople={draft.people}
              onDone={handlePeopleDone}
              onEdit={people => setDraft(d => withPeople(d, people))}
              ref={stepRef}
              onReadyChange={setCanProceed}
            />
          )}
          {step === 'scan' && (
            <Scan
              initialFile={scannedFile ?? undefined}
              onFileSelect={setScannedFile}
              onDone={handleScanDone}
              onManualEntry={handleManualEntry}
              ref={stepRef}
              onReadyChange={setCanProceed}
              itemCount={draft.items.length}
            />
          )}
          {step === 'review' && (
            <Review
              items={draft.items}
              tax={draft.tax}
              tip={draft.tip}
              receiptSubtotal={draft.receiptSubtotal}
              label={draft.label}
              currency={draft.currency}
              onDone={handleReviewDone}
              onEdit={applyReview}
              ref={stepRef}
              onReadyChange={setCanProceed}
            />
          )}
          {step === 'assign' && (
            <Assign
              people={draft.people}
              items={draft.items}
              tax={draft.tax}
              tip={draft.tip}
              total={draft.total}
              currency={draft.currency}
              onDone={handleAssignDone}
              onEdit={items => setDraft(d => ({ ...d, items }))}
              ref={stepRef}
            />
          )}
          {step === 'summary' && (
            <SummaryView
              session={session}
              shares={shares}
              onDone={handleSummaryDone}
              ref={stepRef}
              onReadyChange={setCanProceed}
            />
          )}
        </div>
      </div>

      {/* Below the scroller, never inside the sliding wrapper: a transform would unpin it */}
      {actions && <ActionBar>{actions}</ActionBar>}

      <Toast message={toast} id={toastId} />
    </main>
  )
}
