'use client'

import { Suspense, useState, useEffect, useRef } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { v4 as uuidv4 } from 'uuid'
import { ChevronLeft, Plus, Trash2 } from 'lucide-react'
import { getSavedGroup, saveGroup, deleteGroup, type GroupPerson } from '@/lib/savedGroups'
import { nextPersonColor } from '@/lib/personColors'
import { cleanVenmoHandle } from '@/lib/userSettings'
import { Button, buttonClass } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { PageLoading } from '@/components/ui/PageLoading'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ActionBar, BackButton, PageTitle } from '@/components/ui/Screen'
import { PersonRow } from '@/components/PersonRow'

interface EditablePerson extends GroupPerson {
  key: string
}

// What Save would write, as one string, to tell whether anything has changed
function snapshot(name: string, people: GroupPerson[]): string {
  return JSON.stringify([name.trim(), people.map(p => [p.name, p.color, p.venmoHandle ?? ''])])
}

function GroupEditorContent() {
  const searchParams = useSearchParams()
  const id = searchParams.get('id') ?? 'new'
  const isNew = id === 'new'
  const router = useRouter()

  const [groupName, setGroupName] = useState('')
  const [people, setPeople] = useState<EditablePerson[]>([])
  const [newName, setNewName] = useState('')
  // The name already listed that was just typed again
  const [duplicate, setDuplicate] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const [exiting, setExiting] = useState(false)
  const [loaded, setLoaded] = useState(() => snapshot('', []))

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect --
       Seeds the editable form once from localStorage, which is empty during
       prerender; later edits are local state, not a live subscription. */
    if (!isNew) {
      const group = getSavedGroup(id)
      if (group) {
        setGroupName(group.name)
        setPeople(group.people.map(p => ({ ...p, key: uuidv4() })))
        setLoaded(snapshot(group.name, group.people))
      }
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [id, isNew])

  const taken = (name: string) => people.some(p => p.name.toLowerCase() === name.toLowerCase())

  function addPerson() {
    const trimmed = newName.trim()
    if (!trimmed) return
    const existing = people.find(p => p.name.toLowerCase() === trimmed.toLowerCase())
    if (existing) return setDuplicate(existing.name)
    setPeople(prev => [...prev, {
      key: uuidv4(),
      name: trimmed,
      color: nextPersonColor(prev.map(p => p.color)),
    }])
    setNewName('')
    // Tapping Add takes focus, which closes a phone's keyboard
    nameInputRef.current?.focus()
  }

  function removePerson(key: string) {
    setDuplicate('')
    setPeople(prev => prev.filter(p => p.key !== key))
  }

  function updateVenmo(key: string, raw: string) {
    const handle = cleanVenmoHandle(raw)
    setPeople(prev => prev.map(p => p.key === key ? { ...p, venmoHandle: handle || undefined } : p))
  }

  function exit() {
    setExiting(true)
    setTimeout(() => router.push('/'), 200)
  }

  function handleSave() {
    const trimmedName = groupName.trim()
    if (!trimmedName || people.length < 1) return
    // A name typed but not yet added is still meant to be in the group
    const pending = newName.trim()
    const toSave = pending && !taken(pending)
      ? [...people, { key: uuidv4(), name: pending, color: nextPersonColor(people.map(p => p.color)) }]
      : people
    saveGroup({
      id: isNew ? undefined : id,
      name: trimmedName,
      people: toSave.map(({ key, ...rest }) => { void key; return rest }),
    })
    exit()
  }

  function handleDelete() {
    if (!isNew) deleteGroup(id)
    exit()
  }

  const canSave = groupName.trim().length > 0 && people.length >= 1
  // A typed name Save would skip as a duplicate isn't a change
  const dirty = (newName.trim() !== '' && !taken(newName.trim())) || snapshot(groupName, people) !== loaded

  return (
    // The exit slides right; main clips it so a phone can't widen the page to fit
    <main className="mx-auto flex min-h-dvh max-w-md flex-col overflow-x-clip">
      <div className={`flex-1 px-5 pt-3 pb-8 ${exiting ? 'animate-page-exit' : 'animate-page-enter'}`}>
        <div className="mb-3 flex min-h-11 items-center justify-between">
          {dirty ? (
            <ConfirmDialog
              trigger={<><ChevronLeft aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />Back</>}
              triggerClassName={buttonClass('quiet', 'sm', '-ml-3')}
              title="Discard changes?"
              description="Your edits to this group haven’t been saved."
              confirmLabel="Discard"
              cancelLabel="Keep editing"
              onConfirm={exit}
            />
          ) : (
            <BackButton onClick={exit} />
          )}
          {!isNew && (
            <ConfirmDialog
              trigger={<><Trash2 aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />Delete group</>}
              triggerClassName={buttonClass('quiet', 'sm', '-mr-3')}
              title="Delete this group?"
              description="Past splits stay in your history."
              confirmLabel="Delete"
              onConfirm={handleDelete}
            />
          )}
        </div>

        <PageTitle title={isNew ? 'New group' : 'Edit group'} />

        <div className="mb-6">
          <label htmlFor="group-name" className="mb-2 block text-sm text-text-secondary">Group name</label>
          <Input
            id="group-name"
            placeholder="e.g. Roommates, Work crew…"
            value={groupName}
            onChange={e => setGroupName(e.target.value)}
            autoFocus={isNew}
          />
        </div>

        <label htmlFor="group-person" className="mb-2 block text-sm text-text-secondary">People</label>
        <div className="mb-3 flex gap-2">
          <Input
            id="group-person"
            ref={nameInputRef}
            placeholder="Name"
            value={newName}
            onChange={e => { setNewName(e.target.value); setDuplicate('') }}
            onKeyDown={e => { if (e.key === 'Enter') addPerson() }}
          />
          <Button variant="secondary" onClick={() => addPerson()} className="shrink-0">
            <Plus aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
            Add
          </Button>
        </div>
        {/* Always present so the message is read out when it lands */}
        <p role="status" className={duplicate ? 'mb-3 text-sm text-warn' : undefined}>{duplicate && `${duplicate} is already on the list`}</p>

        {people.length > 0 && (
          <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
            {people.map(person => (
              <PersonRow
                key={person.key}
                name={person.name}
                color={person.color}
                venmoHandle={person.venmoHandle}
                onVenmoChange={raw => updateVenmo(person.key, raw)}
                onRemove={() => removePerson(person.key)}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Outside the sliding wrapper: a transform would unpin it */}
      <ActionBar>
        <Button fullWidth onClick={() => handleSave()} disabled={!canSave}>
          Save group
        </Button>
      </ActionBar>
    </main>
  )
}

export default function GroupEditorPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading group…" />}>
      <GroupEditorContent />
    </Suspense>
  )
}
