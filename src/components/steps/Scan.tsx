'use client'

import { useRef, useState, useEffect, useImperativeHandle, type Ref, type RefObject } from 'react'
import { Camera, Image as ImageIcon, Keyboard, TriangleAlert } from 'lucide-react'
import type { ScanResult } from '@/lib/types'
import { resizeImage, dataUrlToBase64 } from '@/lib/imageUtils'
import { Button, buttonClass } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PageTitle } from '@/components/ui/Screen'

interface Props {
  initialFile?: File
  onFileSelect?: (file: File) => void
  onDone: (result: ScanResult) => void
  onManualEntry?: () => void
  ref?: Ref<{ submit: () => void }>
  onReadyChange?: (ready: boolean) => void
  // Items already on the split: a new scan would replace them, so it asks first
  itemCount?: number
}

export function Scan({ initialFile, onFileSelect, onDone, onManualEntry, ref, onReadyChange, itemCount = 0 }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const onDoneRef = useRef(onDone)
  useEffect(() => { onDoneRef.current = onDone })

  const [selectedFile, setSelectedFile] = useState<File | null>(initialFile ?? null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [status, setStatus] = useState<'idle' | 'scanning' | 'error'>('idle')
  const [failure, setFailure] = useState({ title: '', message: '' })

  // Hold the scan result until the animation has finished its full sweep
  const [pendingResult, setPendingResult] = useState<ScanResult | null>(null)
  const [animDone, setAnimDone] = useState(false)
  // Bumped per scan: a result from an earlier photo is dropped, and the scan
  // line remounts so its sweep (which gates navigation) runs again
  const [scanRun, setScanRun] = useState(0)
  const scanRunRef = useRef(0)

  // Navigate only once both the API result AND the animation are ready
  useEffect(() => {
    if (pendingResult && animDone) {
      onDoneRef.current(pendingResult)
    }
  }, [pendingResult, animDone])

  useEffect(() => {
    onReadyChange?.(!!selectedFile && status !== 'scanning')
  }, [selectedFile, status, onReadyChange])

  // Create/revoke object URL whenever selectedFile changes.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect --
       URL.createObjectURL allocates a browser resource that must be revoked on
       cleanup, so the URL belongs in an effect rather than in render. */
    if (!selectedFile) { setPreviewUrl(null); return }
    const url = URL.createObjectURL(selectedFile)
    setPreviewUrl(url)
    /* eslint-enable react-hooks/set-state-in-effect */
    return () => URL.revokeObjectURL(url)
  }, [selectedFile])

  // Picking a photo is the decision to scan it, so there's no second tap.
  // Retake and Gallery stay available if the photo turns out to be wrong.
  function handleFileSelect(file: File) {
    setSelectedFile(file)
    onFileSelect?.(file)
    handleScan(file)
  }

  async function handleScan(file: File) {
    const run = ++scanRunRef.current
    setScanRun(run)
    setStatus('scanning')
    setPendingResult(null)
    setAnimDone(false)
    // What to say if the step about to run fails; thrown messages are too technical to show
    let problem = { title: 'Could not read receipt', message: 'Try another photo, or enter the items manually.' }
    try {
      const dataUrl = await resizeImage(file)
      const base64 = dataUrlToBase64(dataUrl)

      const form = new FormData()
      form.append('image', base64)

      problem = { title: 'Can’t reach the scanner', message: 'Check your connection and try again, or enter the items manually.' }
      const res = await fetch(process.env.NEXT_PUBLIC_SCAN_API_URL || '/api/scan', { method: 'POST', body: form })
      problem = { title: 'Scanning didn’t work', message: 'Try again, or enter the items manually.' }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        // Only 422 means the photo itself is the trouble
        problem = res.status === 422
          ? { title: 'Could not read receipt', message: 'Try a sharper, well-lit photo of the whole receipt, or enter the items manually.' }
          : { ...problem, message: body.error ?? problem.message }
        throw new Error(problem.message)
      }
      const result: ScanResult = await res.json()
      if (run !== scanRunRef.current) return
      setPendingResult(result)
    } catch {
      if (run !== scanRunRef.current) return
      setStatus('error')
      setFailure(problem)
    }
  }

  // Declared after handleScan; no deps, so submit() always sees the current file and status
  useImperativeHandle(ref, () => ({
    submit: () => { if (selectedFile && (status === 'idle' || status === 'error')) handleScan(selectedFile) },
  }))

  // A button that opens a file input, asking first when items would be replaced
  const pickButton = (input: RefObject<HTMLInputElement | null>, className: string, content: React.ReactNode) =>
    // Mid-scan the running one already replaces them, so asking again would be a false promise
    itemCount > 0 && status !== 'scanning' ? (
      <ConfirmDialog
        trigger={content}
        triggerClassName={className}
        title="Replace your items?"
        description={`A new scan replaces the ${itemCount} ${itemCount === 1 ? 'item' : 'items'} you have, and who had what.`}
        confirmLabel="Replace"
        cancelLabel="Keep items"
        onConfirm={() => input.current?.click()}
      />
    ) : (
      <button type="button" className={className} onClick={() => input.current?.click()}>{content}</button>
    )

  // Picking a new photo from here replaces any scan still running
  const retakeButtons = (
    <div className="grid grid-cols-2 gap-2">
      {pickButton(cameraRef, buttonClass('secondary'), <>
        <Camera aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
        Retake
      </>)}
      {pickButton(galleryRef, buttonClass('secondary'), <>
        <ImageIcon aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
        Gallery
      </>)}
    </div>
  )

  // Not offered while scanning, so a late scan result can't overwrite typed items
  const manualEntryButton = onManualEntry && (
    <Button variant="quiet" fullWidth onClick={onManualEntry}>
      <Keyboard aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
      Enter items manually
    </Button>
  )

  return (
    <div>
      <PageTitle title="Scan the receipt">Lay it flat and fit the whole check in the frame</PageTitle>

      {/* Two separate inputs — capture forces camera; no capture goes to gallery */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); e.target.value = '' }} />
      <input ref={galleryRef} type="file" accept="image/*" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); e.target.value = '' }} />

      {/* No file selected yet */}
      {status === 'idle' && !selectedFile && (
        <div className="flex flex-col gap-3">
          {pickButton(cameraRef, 'group flex w-full flex-col items-center gap-4 rounded-2xl border border-dashed border-control bg-surface py-16 transition-colors hover:border-gold hover:bg-raised active:bg-raised', <>
            <span className="grid size-16 place-items-center rounded-full bg-gold text-ink transition-transform group-active:scale-95">
              <Camera aria-hidden="true" className="size-7" strokeWidth={1.5} />
            </span>
            <span className="font-medium">Take a photo</span>
          </>)}
          {pickButton(galleryRef, buttonClass('secondary', undefined, 'w-full'), <>
            <ImageIcon aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
            Choose from gallery
          </>)}
          {manualEntryButton}
        </div>
      )}

      {/* File selected — show preview */}
      {status === 'idle' && selectedFile && (
        <div className="flex flex-col gap-3">
          {previewUrl && (
            <div className="overflow-hidden rounded-2xl border border-border bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob: URL; next/image can't optimize it */}
              <img src={previewUrl} alt="Receipt preview" className="max-h-72 w-full object-contain" />
            </div>
          )}
          <p className="truncate px-2 text-center text-xs text-text-muted">{selectedFile.name}</p>
          {retakeButtons}
          {manualEntryButton}
        </div>
      )}

      {/* Scanning — receipt dims, single slow scan line sweeps top→bottom */}
      {status === 'scanning' && (
        <div className="flex flex-col gap-3">
          {previewUrl && (
            <div className="relative overflow-hidden rounded-2xl border border-border bg-surface" style={{ minHeight: 120 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob: URL; next/image can't optimize it */}
              <img src={previewUrl} alt="Receipt preview" className="max-h-72 w-full object-contain opacity-50" />
              {/* Thin scan line — linear, single pass, navigates only after this fires */}
              <div
                key={scanRun}
                className="animate-scan-line-once pointer-events-none absolute right-0 left-0 h-0.5 bg-gold"
                onAnimationEnd={() => setAnimDone(true)}
              />
            </div>
          )}
          {/* Indeterminate progress bar */}
          <div className="relative h-1 overflow-hidden rounded-full bg-raised">
            <div className="animate-progress-bar absolute top-0 bottom-0 left-0 w-1/3 rounded-full bg-gold" />
          </div>
          <p role="status" className="text-center text-sm text-text-secondary">
            {pendingResult ? 'Almost done…' : 'Reading receipt…'}
          </p>
          {retakeButtons}
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col gap-3">
          {previewUrl && (
            <div className="overflow-hidden rounded-2xl border border-border bg-surface opacity-60">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob: URL; next/image can't optimize it */}
              <img src={previewUrl} alt="Receipt preview" className="max-h-48 w-full object-contain" />
            </div>
          )}
          <div role="alert" className="flex gap-3 rounded-2xl border border-danger bg-surface p-4">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-danger" strokeWidth={1.5} />
            <div>
              <p className="font-medium">{failure.title}</p>
              <p className="mt-1 text-sm text-text-secondary">{failure.message}</p>
            </div>
          </div>
          {retakeButtons}
          {manualEntryButton}
        </div>
      )}
    </div>
  )
}
