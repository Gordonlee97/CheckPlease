'use client'

import { useState, useEffect, useImperativeHandle, useRef, type Ref, type FormEvent, KeyboardEvent, MouseEvent } from 'react'
import { DrawerClose } from '@ui-sdk/react/drawer'
import { v4 as uuidv4 } from 'uuid'
import { BookmarkPlus, Check, Plus, Users, X } from 'lucide-react'
import type { Person } from '@/lib/types'
import { Button, buttonClass } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Input } from '@/components/ui/Input'
import { PageTitle } from '@/components/ui/Screen'
import { PersonRow } from '@/components/PersonRow'
import { useSavedNames, forgetName } from '@/lib/savedNames'
import { getPersonColor, nextPersonColor } from '@/lib/personColors'
import { saveGroup, useSavedGroups, type SavedGroup } from '@/lib/savedGroups'
import { cleanVenmoHandle } from '@/lib/userSettings'

interface Props {
  initialPeople?: Person[]
  onDone: (people: Person[]) => void
  // Fires whenever the list changes so the saved draft survives a refresh
  onEdit?: (people: Person[]) => void
  ref?: Ref<{ submit: () => void }>
  onReadyChange?: (ready: boolean) => void
}

export function AddPeople({ initialPeople, onDone, onEdit, ref, onReadyChange }: Props) {
  const [people, setPeople] = useState<Person[]>(initialPeople ?? [])
  const [name, setName] = useState('')
  // The name already listed that was just typed again
  const [duplicate, setDuplicate] = useState('')
  const savedNames = useSavedNames()
  const [savingGroup, setSavingGroup] = useState(false)
  const [groupName, setGroupName] = useState('')
  // Names snapshot taken at save time — show "Group saved" while people still match it
  const [savedSnapshot, setSavedSnapshot] = useState<string[] | null>(null)
  const savedGroups = useSavedGroups()
  const [showGroupPicker, setShowGroupPicker] = useState(false)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const savedStatusRef = useRef<HTMLParagraphElement>(null)
  // Set by a pick or a save, which both remove the button that opened the sheet
  const pickedRef = useRef(false)

  // A name still in the box counts: tapping "That's everyone" without Add
  // would otherwise drop that person and move their share onto everyone else.
  function peopleWithPendingName(): Person[] {
    const trimmed = name.trim()
    if (!trimmed || people.some(p => p.name.toLowerCase() === trimmed.toLowerCase())) return people
    return [...people, { id: uuidv4(), name: trimmed, color: nextPersonColor(people.map(p => p.color)) }]
  }

  // No deps: rebuilt each render so submit() always sees the current people
  useImperativeHandle(ref, () => ({ submit: () => onDone(peopleWithPendingName()) }))

  useEffect(() => {
    onReadyChange?.(people.length >= 2)
  }, [people.length, onReadyChange])

  const onEditRef = useRef(onEdit)
  useEffect(() => { onEditRef.current = onEdit })

  useEffect(() => {
    onEditRef.current?.(people)
  }, [people])

  const currentNames = people.map(p => p.name)
  const groupSavedVisible = savedSnapshot !== null &&
    savedSnapshot.length === currentNames.length &&
    savedSnapshot.every((n, i) => currentNames[i] === n)

  const suggestions = name.trim().length > 0
    ? savedNames
        .filter(s =>
          s.name.toLowerCase().startsWith(name.trim().toLowerCase()) &&
          !people.some(p => p.name.toLowerCase() === s.name.toLowerCase())
        )
        .slice(0, 5)
    : []

  function addPerson(personName?: string) {
    const trimmed = (personName ?? name).trim()
    if (!trimmed) return
    const existing = people.find(p => p.name.toLowerCase() === trimmed.toLowerCase())
    if (existing) return setDuplicate(existing.name)
    const color = nextPersonColor(people.map(p => p.color))
    setPeople(p => [...p, { id: uuidv4(), name: trimmed, color }])
    setName('')
    setDuplicate('')
    setShowGroupPicker(false)
    // Tapping Add or a suggestion takes focus, which closes a phone's keyboard
    nameInputRef.current?.focus()
  }

  function removePerson(id: string) {
    setPeople(p => p.filter(person => person.id !== id))
    setDuplicate('')
  }

  function updateVenmo(id: string, raw: string) {
    const handle = cleanVenmoHandle(raw)
    setPeople(prev => prev.map(p => p.id === id ? { ...p, venmoHandle: handle || undefined } : p))
  }

  function loadGroup(group: SavedGroup) {
    const loaded = group.people.map((gp, i) => ({
      id: uuidv4(),
      name: gp.name,
      color: gp.color ?? getPersonColor(i),
      venmoHandle: gp.venmoHandle,
    }))
    setPeople(loaded)
    pickedRef.current = true
    setShowGroupPicker(false)
  }

  function handleKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') addPerson()
  }

  function handleForget(savedName: string, e: MouseEvent) {
    e.stopPropagation()
    forgetName(savedName) // store notifies subscribers, so the list updates itself
  }

  function confirmSaveGroup(event: FormEvent) {
    event.preventDefault()
    const trimmed = groupName.trim()
    if (!trimmed) return
    saveGroup({
      name: trimmed,
      people: people.map(p => ({ name: p.name, color: p.color ?? getPersonColor(0), venmoHandle: p.venmoHandle })),
    })
    pickedRef.current = true
    setSavingGroup(false)
    setGroupName('')
    setSavedSnapshot(currentNames.slice())
  }

  return (
    <div>
      <PageTitle title="Who’s splitting?">Add everyone at the table</PageTitle>

      <div className="flex gap-2">
        <Input
          ref={nameInputRef}
          placeholder="Name"
          aria-label="Name of someone at the table"
          value={name}
          onChange={e => { setName(e.target.value); setDuplicate('') }}
          onKeyDown={handleKey}
          autoFocus
        />
        <Button variant="secondary" onClick={() => addPerson()} className="shrink-0">
          <Plus aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
          Add
        </Button>
      </div>

      {/* Held open so the list below doesn't jump while typing */}
      <div className="mb-2 flex min-h-14 flex-wrap content-center gap-2 py-1">
        {/* Always present so the message is read out when it lands */}
        <p role="status" className="self-center text-sm text-warn empty:absolute">{duplicate && `${duplicate} is already on the list`}</p>
        {suggestions.map(s => (
          <div key={s.name} className="flex animate-rise items-center rounded-full border border-control bg-surface">
            {/* A real button, not a click-handled div: keyboard and switch
                users could not reach these suggestions before. */}
            <button
              type="button"
              onClick={() => addPerson(s.name)}
              className="min-h-11 pr-1 pl-4 text-sm transition-colors hover:text-gold active:text-gold"
              aria-label={`Add ${s.name}`}
            >
              {s.name}
            </button>
            <button
              type="button"
              onClick={e => handleForget(s.name, e)}
              className="grid size-11 place-items-center text-text-muted transition-colors hover:text-text-primary active:text-text-primary"
              aria-label={`Forget ${s.name}`}
            >
              <X aria-hidden="true" className="size-4" strokeWidth={1.5} />
            </button>
          </div>
        ))}
      </div>

      {/* Stays mounted after a pick so the sheet can slide away */}
      {savedGroups.length > 0 && (
        <Sheet
          open={showGroupPicker}
          onOpenChange={open => { pickedRef.current = false; setShowGroupPicker(open) }}
          triggerClassName={buttonClass('secondary', 'md', 'w-full')}
          trigger={people.length === 0
            ? <><Users aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />Add from group</>
            : undefined}
          title="Add from group"
          finalFocus={() => pickedRef.current ? nameInputRef.current : undefined}
        >
          <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-bg">
            {savedGroups.map(group => (
              <li key={group.id}>
                <button type="button" onClick={() => loadGroup(group)} className="min-h-16 w-full px-4 py-3 text-left transition-colors hover:bg-raised focus-visible:-outline-offset-2 active:bg-hover">
                  <span className="block font-medium">{group.name}</span>
                  <span className="block text-xs text-text-muted">{group.people.map(p => p.name).join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
          <DrawerClose className={buttonClass('quiet', 'md', 'mt-3 w-full')}>Cancel</DrawerClose>
        </Sheet>
      )}

      {people.length > 0 && (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {people.map(person => (
            <PersonRow
              key={person.id}
              name={person.name}
              color={person.color}
              venmoHandle={person.venmoHandle}
              onVenmoChange={raw => updateVenmo(person.id, raw)}
              onRemove={() => removePerson(person.id)}
            />
          ))}
        </ul>
      )}

      {groupSavedVisible && (
        <p ref={savedStatusRef} tabIndex={-1} role="status" className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-[10px] text-sm text-gold animate-fade-in-delayed">
          <Check aria-hidden="true" className="size-4" strokeWidth={2} />
          Group saved
        </p>
      )}

      {people.length >= 2 && (
        <div className="mt-3">
          <Sheet
            open={savingGroup}
            onOpenChange={open => { pickedRef.current = false; setSavingGroup(open) }}
            triggerClassName={buttonClass('quiet', 'sm', 'w-full')}
            trigger={groupSavedVisible
              ? undefined
              : <><BookmarkPlus aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />Save as group</>}
            title="Save as group"
            description={currentNames.join(', ')}
            initialFocus="#save-group-name"
            finalFocus={() => pickedRef.current ? savedStatusRef.current : undefined}
          >
            <form onSubmit={confirmSaveGroup} className="mt-4">
              <Input
                id="save-group-name"
                type="text"
                placeholder="Group name, like Roommates"
                aria-label="Group name"
                value={groupName}
                onChange={e => setGroupName(e.target.value)}
              />
              <div className="mt-6 grid grid-cols-2 gap-3">
                <DrawerClose className={buttonClass('secondary')}>Cancel</DrawerClose>
                <Button type="submit" disabled={!groupName.trim()}>Save</Button>
              </div>
            </form>
          </Sheet>
        </div>
      )}
    </div>
  )
}
