import Link from 'next/link'
import type { Session } from '@/lib/types'
import { formatMoney } from '@/lib/money'

export function SplitList({ sessions }: { sessions: Session[] }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
      {sessions.map(session => (
        <li key={session.id}>
          <Link href={`/history?id=${session.id}`} className="block px-4 py-3 transition-colors hover:bg-raised focus-visible:-outline-offset-2 active:bg-hover">
            <div className="flex items-baseline justify-between gap-3 font-medium">
              <span className="min-w-0 break-words">{session.label ?? 'Your split'}</span>
              <span className="shrink-0 tabular-nums">{formatMoney(session.total, session.currency)}</span>
            </div>
            <p className="mt-1 text-xs text-text-muted">
              {new Date(session.createdAt).toLocaleDateString()} · {session.people.length} people
            </p>
          </Link>
        </li>
      ))}
    </ul>
  )
}
