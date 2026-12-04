import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { apiFetch } from '../lib/api'
import { Icon, type IconName } from './Icons'

interface SearchResponse {
  courses: Array<{ id: string; slug: string; title: string; track: string; difficulty: string }>
  prompts: Array<{ id: string; question: string; subject: string; difficulty: string }>
  assessments: Array<{ id: string; slug: string; title: string; topic: string; difficulty: string }>
  projects: Array<{ id: string; title: string; status: string; stack: string }>
  discussions: Array<{ id: string; title: string; category: string }>
}

const NAV_COMMANDS: Array<{ label: string; to: string; icon: IconName; group: string }> = [
  { label: 'Command Center', to: '/', icon: 'command', group: 'Workspaces' },
  { label: 'Learning Paths & Roadmaps', to: '/paths', icon: 'paths', group: 'Workspaces' },
  { label: 'AI Tech Mentor', to: '/mentor', icon: 'mentor', group: 'Workspaces' },
  { label: 'Skill Genome', to: '/skills', icon: 'genome', group: 'Workspaces' },
  { label: 'Challenge Arena', to: '/arena', icon: 'arena', group: 'Workspaces' },
  { label: 'Project Lab', to: '/projects', icon: 'projects', group: 'Workspaces' },
  { label: 'Developer Network', to: '/network', icon: 'network', group: 'Workspaces' },
  { label: 'Mission Calendar', to: '/calendar', icon: 'calendar', group: 'Workspaces' },
  { label: 'Analytics', to: '/analytics', icon: 'analytics', group: 'Workspaces' },
  { label: 'Settings', to: '/settings', icon: 'settings', group: 'Workspaces' },
]

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  const { resolvedTheme, setThemeLocal } = useAuth()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResponse | null>(null)
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    if (!open) {
      setQuery('')
      setResults(null)
      return
    }
    const trimmed = query.trim()
    if (!trimmed) {
      setResults(null)
      return
    }
    const timer = window.setTimeout(async () => {
      setSearching(true)
      try {
        const res = await apiFetch<SearchResponse>(`/api/search?q=${encodeURIComponent(trimmed)}`)
        setResults(res)
      } catch {
        setResults(null)
      } finally {
        setSearching(false)
      }
    }, 180)
    return () => window.clearTimeout(timer)
  }, [open, query])

  if (!open) return null

  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  const toggleTheme = async () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark'
    setThemeLocal(next)
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ theme: next }),
      })
    } catch {
      // ignore if offline
    }
    onClose()
  }

  const filteredNav = NAV_COMMANDS.filter((item) =>
    item.label.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="surface-card w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-strong)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <Icon name="search" className="size-4 text-[var(--accent-cyan)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
            }}
            placeholder="Search courses, AI questions, challenges, projects, or jump to workspace..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          <kbd className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {filteredNav.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Navigation
              </p>
              <div className="grid gap-1 sm:grid-cols-2">
                {filteredNav.map((item) => (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => go(item.to)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                  >
                    <Icon name={item.icon} className="size-4 text-[var(--accent-violet)]" />
                    <span className="font-medium">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!query.trim() && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Quick Actions
              </p>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon name={resolvedTheme === 'dark' ? 'sun' : 'moon'} className="size-4 text-[var(--accent-cyan)]" />
                    Switch to {resolvedTheme === 'dark' ? 'Light' : 'Dark'} Theme
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">Theme</span>
                </button>
                <button
                  type="button"
                  onClick={() => go('/mentor')}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon name="sparkles" className="size-4 text-[var(--accent-violet)]" />
                    Start new AI Tech Mentor session
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">Mentor</span>
                </button>
              </div>
            </div>
          )}

          {searching && (
            <p className="px-2 py-2 text-xs text-[var(--text-muted)]">Searching platform records...</p>
          )}

          {results && (
            <div className="space-y-3">
              {results.prompts.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Suggested AI Questions
                  </p>
                  {results.prompts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        go(
                          `/mentor?prompt=${encodeURIComponent(p.question)}&subject=${encodeURIComponent(p.subject)}&difficulty=${encodeURIComponent(p.difficulty)}`,
                        )
                      }
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate">{p.question}</span>
                      <span className="ml-3 shrink-0 rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        {p.difficulty}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.courses.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Courses
                  </p>
                  {results.courses.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => go(`/paths?course=${encodeURIComponent(c.slug)}`)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--bg-hover)]"
                    >
                      <span>{c.title}</span>
                      <span className="text-xs text-[var(--text-muted)]">{c.track}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.assessments.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Challenge Arena
                  </p>
                  {results.assessments.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => go(`/arena?assessment=${encodeURIComponent(a.slug)}`)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--bg-hover)]"
                    >
                      <span>{a.title}</span>
                      <span className="text-xs text-[var(--text-muted)]">{a.difficulty}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.projects.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Projects
                  </p>
                  {results.projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => go(`/projects?id=${encodeURIComponent(p.id)}`)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--bg-hover)]"
                    >
                      <span>{p.title}</span>
                      <span className="text-xs text-[var(--text-muted)]">{p.status}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.discussions.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Developer Network
                  </p>
                  {results.discussions.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => go(`/network?thread=${encodeURIComponent(d.id)}`)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--bg-hover)]"
                    >
                      <span className="truncate">{d.title}</span>
                      <span className="text-xs text-[var(--text-muted)]">{d.category}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
