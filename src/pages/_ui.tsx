import type { ReactNode } from 'react'
import { Icon, type IconName } from '../components/Icons'

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && (
          <p
            className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em]"
            style={{ color: 'var(--accent-cyan)' }}
          >
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight md:text-[1.75rem]">{title}</h1>
        {description && (
          <p className="mt-1.5 max-w-2xl text-sm" style={{ color: 'var(--text-secondary)' }}>
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Card({
  children,
  className = '',
  padded = true,
}: {
  children: ReactNode
  className?: string
  padded?: boolean
}) {
  return (
    <section className={`surface-card rounded-2xl ${padded ? 'p-5' : ''} ${className}`}>
      {children}
    </section>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-sm font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--text-secondary)' }}>
        {children}
      </h2>
      {action}
    </div>
  )
}

export function EmptyState({
  icon = 'sparkles',
  title,
  body,
  action,
}: {
  icon?: IconName
  title: string
  body: string
  action?: ReactNode
}) {
  return (
    <div
      className="flex flex-col items-center rounded-2xl border border-dashed px-6 py-12 text-center"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div
        className="mb-3 grid size-11 place-items-center rounded-xl"
        style={{ background: 'var(--bg-hover)', color: 'var(--accent-violet)' }}
      >
        <Icon name={icon} className="size-5" />
      </div>
      <p className="font-bold">{title}</p>
      <p className="mt-1.5 max-w-sm text-sm" style={{ color: 'var(--text-secondary)' }}>
        {body}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      className="rounded-2xl border px-5 py-4 text-sm"
      style={{ borderColor: 'rgba(244,63,94,0.35)', background: 'rgba(244,63,94,0.08)' }}
    >
      <p className="font-semibold" style={{ color: 'var(--accent-rose)' }}>
        Something went wrong
      </p>
      <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
        {message}
      </p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 text-xs font-bold underline">
          Try again
        </button>
      )}
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl ${className}`}
      style={{ background: 'var(--bg-elevated)' }}
    />
  )
}

export function Pill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'violet' | 'cyan' | 'emerald' | 'amber' | 'rose'
}) {
  const colors: Record<string, string> = {
    neutral: 'var(--text-muted)',
    violet: 'var(--accent-violet)',
    cyan: 'var(--accent-cyan)',
    emerald: 'var(--accent-emerald)',
    amber: 'var(--accent-amber)',
    rose: 'var(--accent-rose)',
  }
  const color = colors[tone]
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
      style={{ color, background: 'color-mix(in srgb, currentColor 14%, transparent)' }}
    >
      {children}
    </span>
  )
}

export function DemoBadge({ label = 'Demo data' }: { label?: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
      style={{ color: 'var(--accent-amber)', background: 'rgba(245,158,11,0.12)' }}
      title="Seeded sample content, not your own record"
    >
      <Icon name="shield" className="size-3" />
      {label}
    </span>
  )
}

export function ProgressBar({ percent, color }: { percent: number; color?: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--bg-elevated)' }}>
      <div
        className="h-full rounded-full transition-all"
        style={{
          width: `${Math.max(0, Math.min(100, percent))}%`,
          background: color ?? 'linear-gradient(90deg, var(--accent-violet), var(--accent-cyan))',
        }}
      />
    </div>
  )
}
