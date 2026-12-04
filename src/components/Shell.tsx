import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext'
import { apiFetch } from '../lib/api'
import { formatRelativeDate, initialsOf } from '../lib/constants'
import { CommandPalette } from './CommandPalette'
import { Icon, type IconName } from './Icons'

const NAV_ITEMS: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/', label: 'Command Center', icon: 'command' },
  { to: '/paths', label: 'Learning Paths', icon: 'paths' },
  { to: '/mentor', label: 'AI Tech Mentor', icon: 'mentor' },
  { to: '/skills', label: 'Skill Genome', icon: 'genome' },
  { to: '/arena', label: 'Challenge Arena', icon: 'arena' },
  { to: '/projects', label: 'Project Lab', icon: 'projects' },
  { to: '/network', label: 'Developer Network', icon: 'network' },
  { to: '/calendar', label: 'Mission Calendar', icon: 'calendar' },
  { to: '/analytics', label: 'Analytics', icon: 'analytics' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]

interface NotificationItem {
  id: string
  kind: string
  title: string
  body: string | null
  href: string | null
  readAt: string | null
  createdAt: string
}

export function Shell({ children }: { children: ReactNode }) {
  const { user, logout, resolvedTheme, setThemeLocal } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const { data: aiStatus } = useQuery({
    queryKey: ['mentor', 'status'],
    queryFn: () => apiFetch<{ isLive: boolean; provider: string; model: string }>('/api/mentor/status'),
    staleTime: 120_000,
  })

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),
    refetchInterval: 45_000,
  })

  const toggleTheme = async () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark'
    setThemeLocal(next)
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ theme: next }),
      })
    } catch {
      // ignore
    }
  }

  const markRead = async (id: string, href: string | null) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' })
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    } catch {
      // ignore
    }
    setNotifOpen(false)
    if (href) navigate(href)
  }

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' })
    await queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }

  const navContent = (
    <>
      <div className="flex items-center gap-3 px-2 py-1">
        <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#7c5cff] via-[#5b6cff] to-[#22d3ee] text-white shadow-sm">
          <Icon name="genome" className="size-5" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-base font-extrabold tracking-tight">Learnly</span>
            <span className="rounded bg-[var(--accent-violet)]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-cyan)]">
              2.0
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">Technical Learning OS</p>
        </div>
      </div>

      <nav className="mt-6 flex-1 space-y-1 overflow-y-auto pr-1">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'border border-[var(--border-strong)] bg-[var(--accent-violet)]/12 text-[var(--text-primary)]'
                  : 'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`
            }
          >
            <Icon name={item.icon} className="size-4 shrink-0 text-[var(--accent-cyan)]" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
        <div className="mb-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--text-muted)]">AI Mentor Engine</span>
            <span
              className={`inline-flex items-center gap-1 font-mono font-semibold ${
                aiStatus?.isLive ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  aiStatus?.isLive ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {aiStatus?.isLive ? 'LIVE' : 'DEMO'}
            </span>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-secondary)]">
            {aiStatus?.model ?? 'loading...'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition hover:bg-rose-500/10 hover:text-rose-400"
        >
          <Icon name="logout" className="size-4" />
          Sign out
        </button>
      </div>
    </>
  )

  return (
    <div className="os-grid-bg min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Rail */}
      <aside className="glass-panel fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[var(--border-subtle)] px-4 py-5 lg:flex">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="glass-panel flex h-full w-72 flex-col border-r border-[var(--border-subtle)] px-4 py-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                aria-label="Close menu"
              >
                <Icon name="close" className="size-5" />
              </button>
            </div>
            {navContent}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {/* Top Bar */}
        <header className="glass-panel sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] lg:hidden"
              aria-label="Open navigation"
            >
              <Icon name="menu" className="size-4" />
            </button>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-1.5 text-sm text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] sm:w-80"
            >
              <Icon name="search" className="size-4 text-[var(--text-muted)]" />
              <span className="hidden flex-1 text-left sm:inline">
                Search courses, mentor prompts, arena...
              </span>
              <span className="sm:hidden">Search</span>
              <kbd className="hidden rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] sm:inline">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleTheme()}
              className="rounded-xl border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle theme"
            >
              <Icon name={resolvedTheme === 'dark' ? 'sun' : 'moon'} className="size-4" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative rounded-xl border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                aria-label="Notifications"
              >
                <Icon name="bell" className="size-4" />
                {(notifData?.unreadCount ?? 0) > 0 && (
                  <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[var(--accent-violet)] text-[10px] font-bold text-white">
                    {notifData!.unreadCount > 9 ? '9+' : notifData!.unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="surface-card absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-[var(--border-strong)] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => void markAllRead()}
                      className="text-xs font-medium text-[var(--accent-cyan)] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 space-y-1.5 overflow-y-auto">
                    {(notifData?.notifications ?? []).length === 0 ? (
                      <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                        No notifications yet.
                      </p>
                    ) : (
                      notifData!.notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => void markRead(n.id, n.href)}
                          className={`w-full rounded-xl p-2.5 text-left transition hover:bg-[var(--bg-hover)] ${
                            n.readAt ? 'opacity-65' : 'border border-[var(--border-subtle)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">
                              {n.title}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)]">
                              {formatRelativeDate(n.createdAt)}
                            </span>
                          </div>
                          {n.body && (
                            <p className="mt-1 text-xs text-[var(--text-secondary)]">{n.body}</p>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 py-1 pl-1.5 pr-3 transition hover:border-[var(--border-strong)]"
            >
              <div
                className="grid size-7 place-items-center rounded-lg text-xs font-bold text-white"
                style={{ backgroundColor: user?.avatarColor ?? '#7c5cff' }}
              >
                {initialsOf(user?.displayName ?? 'U')}
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold leading-none">{user?.displayName}</p>
                <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                  @{user?.handle} · {user?.role}
                </p>
              </div>
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-6 pb-20 sm:px-6 lg:pb-8">{children}</main>
      </div>

      {/* Compact Mobile Bottom Bar for primary 5 routes */}
      <nav className="glass-panel fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-[var(--border-subtle)] py-1.5 lg:hidden">
        {NAV_ITEMS.slice(0, 5).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                isActive ? 'text-[var(--accent-cyan)]' : 'text-[var(--text-muted)]'
              }`
            }
          >
            <Icon name={item.icon} className="size-4" />
            <span>{item.label.split(' ')[0]}</span>
          </NavLink>
        ))}
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}
