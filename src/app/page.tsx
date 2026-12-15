'use client'

import { useEffect, useState, type FormEvent, type MouseEvent } from 'react'
import Link from 'next/link'
import { DrawerClose } from '@ui-sdk/react/drawer'
import { AtSign, Check, ChevronRight, Plus } from 'lucide-react'
import { listSessions } from '@/lib/storage'
import { useSavedGroups } from '@/lib/savedGroups'
import { useDraft } from '@/lib/draft'
import { useMyVenmoHandle, setMyVenmoHandle, cleanVenmoHandle, VENMO_HANDLE } from '@/lib/userSettings'
import type { Session } from '@/lib/types'
import { Button, buttonClass } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Receipt } from '@/components/ui/Receipt'
import { ActionBar } from '@/components/ui/Screen'
import { Sheet } from '@/components/ui/Sheet'
import { DiscardDraftPrompt } from '@/components/DiscardDraftPrompt'
import { GroupList } from '@/components/GroupList'
import { SplitList } from '@/components/SplitList'

const GROUPS_ON_HOME = 3
const SPLITS_ON_HOME = 3

const HOW_IT_WORKS = ['Add who’s at the table', 'Photograph the receipt', 'Tap who had what']

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours !== 1 ? 's' : ''} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days !== 1 ? 's' : ''} ago`
}

function VenmoSetting() {
  const handle = useMyVenmoHandle() ?? ''
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)

  function toggle(next: boolean) {
    if (next) {
      setValue(handle ? `@${handle}` : '')
      setInvalid(false)
    }
    setOpen(next)
  }

  function save(event: FormEvent) {
    event.preventDefault()
    const cleaned = cleanVenmoHandle(value)
    // Empty is allowed: it removes the handle
    if (cleaned && !VENMO_HANDLE.test(cleaned)) return setInvalid(true)
    setMyVenmoHandle(value)
    setOpen(false)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={toggle}
      triggerClassName={buttonClass('secondary', 'sm', 'min-w-0')}
      trigger={<>
        {handle
          ? <AtSign aria-hidden="true" className="size-4 shrink-0 text-text-muted" strokeWidth={1.5} />
          : <Plus aria-hidden="true" className="size-4 shrink-0 max-[379px]:hidden" strokeWidth={1.5} />}
        {handle && <span className="sr-only">Your Venmo: </span>}
        {/* On the narrowest phones "your" and the plus go, so the label isn't cut off */}
        <span className="truncate">{handle || <>Add <span className="max-[379px]:hidden">your </span>Venmo</>}</span>
      </>}
      title="Your Venmo"
      description="Goes in the links and totals you share, so friends can pay you"
      initialFocus="#my-venmo"
    >
      <form onSubmit={save} className="mt-4">
        <label htmlFor="my-venmo" className="mb-2 block text-sm text-text-secondary">Venmo handle</label>
        <Input
          id="my-venmo"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="@yourhandle"
          value={value}
          onChange={e => { setValue(e.target.value); setInvalid(false) }}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'my-venmo-error' : undefined}
        />
        {invalid && (
          <p id="my-venmo-error" role="alert" className="mt-2 text-sm text-danger">
            Use your Venmo username: letters, numbers, - and _ only
          </p>
        )}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <DrawerClose className={buttonClass('secondary')}>Cancel</DrawerClose>
          <Button type="submit">Save</Button>
        </div>
      </form>
    </Sheet>
  )
}

function SectionHeading({ title, href, action }: { title: string; href?: string; action: string }) {
  return (
    <div className="mb-2 flex min-h-11 items-center justify-between">
      <h2 className="text-sm font-medium text-text-secondary">{title}</h2>
      {href && <Link href={href} className={buttonClass('quiet', 'sm', '-mr-3')}>{action}</Link>}
    </div>
  )
}

export default function Home() {
  const [sessions, setSessions] = useState<Session[]>([])
  const groups = useSavedGroups()
  const draft = useDraft()
  // A link into /new held back until the user agrees to discard their draft
  const [pendingHref, setPendingHref] = useState<string | null>(null)

  useEffect(() => {
    // Async IndexedDB read: nothing to hand useSyncExternalStore synchronously
    listSessions().then(setSessions)
  }, [])

  function holdIfDraft(event: MouseEvent, href: string) {
    if (!draft) return
    event.preventDefault()
    setPendingHref(href)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <main className="flex-1 px-5 pt-5 pb-8">
        <header className="mb-8 flex min-h-11 items-center justify-between gap-3">
          <div className="flex shrink-0 items-center gap-2">
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-full border-2 border-gold text-gold">
              <Check className="size-3.5" strokeWidth={3} />
            </span>
            <p className="font-display text-xl">CheckPlease</p>
          </div>
          <VenmoSetting />
        </header>

        <h1 className="mb-8 font-display text-[32px] leading-[1.15] text-balance">Split the check by what each person had</h1>

        {/* Unfinished split — offered, never resumed behind the user's back */}
        {draft && (
          <Link href="/new?resume=1" className="mb-8 flex items-center gap-3 rounded-2xl border border-gold bg-surface p-4 transition-colors hover:bg-raised active:bg-hover">
            <div className="min-w-0 flex-1">
              <p className="font-medium">Resume split</p>
              <p className="mt-1 truncate text-sm text-text-secondary">
                {[
                  draft.label,
                  draft.people.map(p => p.name).join(', ') || 'No one added yet',
                  draft.items.length > 0 && `${draft.items.length} item${draft.items.length !== 1 ? 's' : ''}`,
                ].filter(Boolean).join(' · ')}
              </p>
              <p className="mt-1 text-xs text-text-muted">Saved {timeAgo(draft.savedAt)}</p>
            </div>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-gold" strokeWidth={1.5} />
          </Link>
        )}

        {sessions.length === 0 && (
          <Receipt className="mb-8">
            <h2 className="font-display text-xl">How it works</h2>
            <ol className="mt-3 divide-y divide-dashed divide-ink/25">
              {HOW_IT_WORKS.map((step, i) => (
                <li key={step} className="flex items-baseline gap-3 py-3 text-sm">
                  <span className="w-4 shrink-0 text-ink-soft tabular-nums">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-ink-soft">Tax and tip are shared in proportion to what each person ordered</p>
          </Receipt>
        )}

        {sessions.length > 0 && (
          <section className="mb-6">
            <SectionHeading title="Recent splits" href={sessions.length > SPLITS_ON_HOME ? '/splits' : undefined} action="All splits" />
            <SplitList sessions={sessions.slice(0, SPLITS_ON_HOME)} />
          </section>
        )}

        <section>
          <SectionHeading title="Groups" href="/groups/edit?id=new" action="New group" />
          {groups.length > 0 ? (
            <>
              <GroupList groups={groups.slice(0, GROUPS_ON_HOME)} onPick={holdIfDraft} />
              {groups.length > GROUPS_ON_HOME && (
                <Link href="/groups" className={buttonClass('quiet', 'sm', 'mt-2 w-full')}>All groups</Link>
              )}
            </>
          ) : (
            <p className="rounded-2xl border border-dashed border-control p-4 text-sm text-text-muted">
              Save the people you eat with often and start a split in one tap
            </p>
          )}
        </section>
      </main>

      <ActionBar>
        {draft ? (
          <Button fullWidth onClick={() => setPendingHref('/new')}>
            <Plus aria-hidden="true" className="size-[18px]" strokeWidth={2} />
            New split
          </Button>
        ) : (
          <Link href="/new" className={buttonClass('primary', 'md', 'w-full')}>
            <Plus aria-hidden="true" className="size-[18px]" strokeWidth={2} />
            New split
          </Link>
        )}
      </ActionBar>

      {draft && pendingHref && <DiscardDraftPrompt href={pendingHref} onCancel={() => setPendingHref(null)} />}
    </div>
  )
}
