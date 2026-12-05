import { cn } from '@/lib/cn'

export function Receipt({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('receipt', className)}>{children}</div>
}

export function Leader({ label, value, className }: { label: React.ReactNode; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-baseline gap-2', className)}>
      <span className="min-w-0 break-words">{label}</span>
      <span aria-hidden="true" className="leader" />
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  )
}
