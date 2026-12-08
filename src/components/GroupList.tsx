import Link from 'next/link'
import type { MouseEvent } from 'react'
import { Pencil } from 'lucide-react'
import type { SavedGroup } from '@/lib/savedGroups'
import { PersonBadge } from '@/components/PersonRow'

const BADGES_SHOWN = 4

interface Props {
  groups: SavedGroup[]
  // Tapping a group starts a split with it; the page may hold the tap back
  onPick: (event: MouseEvent, href: string) => void
}

export function GroupList({ groups, onPick }: Props) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
      {groups.map(group => (
        <li key={group.id} className="flex items-center pr-2">
          <Link
            href={`/new?group=${group.id}`}
            className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pr-2 pl-4 transition-colors hover:bg-raised focus-visible:-outline-offset-2 active:bg-hover"
            onClick={e => onPick(e, `/new?group=${group.id}`)}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{group.name}</p>
              <p className="truncate text-xs text-text-muted">{group.people.map(p => p.name).join(', ')}</p>
            </div>
            <div aria-hidden="true" className="flex shrink-0 -space-x-2">
              {group.people.slice(0, BADGES_SHOWN).map((p, i) => (
                <PersonBadge key={`${p.name}-${i}`} name={p.name} color={p.color} className="size-7 text-[11px]" />
              ))}
            </div>
          </Link>
          <Link
            href={`/groups/edit?id=${group.id}`}
            aria-label={`Edit ${group.name}`}
            className="grid size-11 shrink-0 place-items-center rounded-[10px] text-text-muted transition-colors hover:bg-raised hover:text-text-primary active:bg-hover"
          >
            <Pencil aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
          </Link>
        </li>
      ))}
    </ul>
  )
}
