'use client'

import { useState, type MouseEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { useSavedGroups } from '@/lib/savedGroups'
import { useDraft } from '@/lib/draft'
import { DiscardDraftPrompt } from '@/components/DiscardDraftPrompt'
import { GroupList } from '@/components/GroupList'
import { buttonClass } from '@/components/ui/Button'
import { ActionBar, BackButton, PageTitle } from '@/components/ui/Screen'

export default function GroupsPage() {
  const router = useRouter()
  const groups = useSavedGroups()
  const [exiting, setExiting] = useState(false)
  const draft = useDraft()
  // A group tap held back until the user agrees to discard their draft
  const [pendingHref, setPendingHref] = useState<string | null>(null)

  function handleBack() {
    setExiting(true)
    setTimeout(() => router.push('/'), 200)
  }

  function holdIfDraft(event: MouseEvent, href: string) {
    if (!draft) return
    event.preventDefault()
    setPendingHref(href)
  }

  return (
    // The exit slides right; main clips it so a phone can't widen the page to fit
    <main className="mx-auto flex min-h-dvh max-w-md flex-col overflow-x-clip">
      <div className={`flex-1 px-5 pt-3 pb-8 ${exiting ? 'animate-page-exit' : 'animate-page-enter'}`}>
        <div className="mb-3 flex min-h-11 items-center">
          <BackButton onClick={handleBack} />
        </div>

        <PageTitle title="Groups">{groups.length > 0 ? 'Tap a group to start a split with it' : undefined}</PageTitle>

        {groups.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-control p-4 text-sm text-text-muted">
            Save the people you eat with often and start a split in one tap
          </p>
        ) : (
          <GroupList groups={groups} onPick={holdIfDraft} />
        )}
      </div>

      <ActionBar>
        <Link href="/groups/edit?id=new" className={buttonClass('primary', 'md', 'w-full')}>
          <Plus aria-hidden="true" className="size-[18px]" strokeWidth={2} />
          New group
        </Link>
      </ActionBar>

      {draft && pendingHref && <DiscardDraftPrompt href={pendingHref} onCancel={() => setPendingHref(null)} />}
    </main>
  )
}
