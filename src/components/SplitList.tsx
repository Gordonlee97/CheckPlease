import Link from 'next/link'
import type { Session } from '@/lib/types'
import { formatMoney } from '@/lib/money'
import { Leader } from '@/components/ui/Receipt'

export function SplitList({ sessions }: { sessions: Session[] }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
      {sessions.map(session => (
        <li key={session.id}>
          <Link href={`/history?id=${session.id}`} className="block px-4 py-3 transition-colors hover:bg-raised focus-visible:-outline-offset-2 active:bg-hover">
            <Leader
              className="font-medium"
              label={session.label ?? 'Unknown restaurant'}
              value={formatMoney(session.total, session.currency)}
            />
            <p className="mt-1 text-xs text-text-muted">
              {new Date(session.createdAt).toLocaleDateString()} · {session.people.length} people
            </p>
          </Link>
        </li>
      ))}
    </ul>
  )
}
