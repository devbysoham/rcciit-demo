import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../lib/api'
import { formatRelativeDate } from '../lib/constants'
import { useAuth } from '../context/AuthContext'
import { Card, ErrorState, PageHeader, Pill, SectionTitle, Skeleton } from './_ui'

interface SessionRow { id: string; userAgent: string | null; createdAt: string; lastSeenAt: string; current: boolean }

export default function Settings() {
  const { user, refreshUser, resolvedTheme, setThemeLocal } = useAuth()
  const queryClient = useQueryClient()
  const [saved, setSaved] = useState(false)
  const [form, setForm] = useState({
    displayName: user?.displayName ?? '',
    headline: user?.headline ?? '',
    bio: user?.bio ?? '',
    githubUrl: user?.githubUrl ?? '',
    websiteUrl: user?.websiteUrl ?? '',
    weeklyHours: user?.weeklyHours ?? 8,
  })

  const { data: sessions, isLoading } = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: () => apiFetch<{ sessions: SessionRow[] }>('/api/auth/sessions'),
  })

  const { data: aiStatus } = useQuery({
    queryKey: ['mentor', 'status'],
    queryFn: () => apiFetch<{ isLive: boolean; provider: string; model: string; requestsPerHour: number; setupHint: string | null }>('/api/mentor/status'),
  })

  const save = useMutation({
    mutationFn: () =>
      apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: form.displayName,
          headline: form.headline || null,
          bio: form.bio || null,
          githubUrl: form.githubUrl || null,
          websiteUrl: form.websiteUrl || null,
          weeklyHours: Number(form.weeklyHours),
        }),
      }),
    onSuccess: async () => {
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2500)
      await refreshUser()
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const revoke = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/auth/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] }),
  })

  return (
    <div>
      <PageHeader eyebrow="Account" title="Settings" description="Your profile, appearance, active sessions and AI provider configuration." />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Card>
            <SectionTitle>Profile</SectionTitle>
            <form onSubmit={(e) => { e.preventDefault(); save.mutate() }} className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs sm:col-span-1" style={{ color: 'var(--text-secondary)' }}>
                Display name
                <input value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} className="mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }} />
              </label>
              <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Weekly study hours
                <input type="number" min={1} max={80} value={form.weeklyHours} onChange={(e) => setForm({ ...form, weeklyHours: Number(e.target.value) })} className="mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }} />
              </label>
              <label className="text-xs sm:col-span-2" style={{ color: 'var(--text-secondary)' }}>
                Headline
                <input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} className="mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }} />
              </label>
              <label className="text-xs sm:col-span-2" style={{ color: 'var(--text-secondary)' }}>
                Bio
                <textarea rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="mt-1 w-full resize-none rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }} />
              </label>
              <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                GitHub URL
                <input type="url" value={form.githubUrl} onChange={(e) => setForm({ ...form, githubUrl: e.target.value })} className="mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }} />
              </label>
              <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Website
                <input type="url" value={form.websiteUrl} onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })} className="mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }} />
              </label>
              <div className="flex items-center gap-3 sm:col-span-2">
                <button type="submit" disabled={save.isPending} className="rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50" style={{ background: 'var(--accent-violet)' }}>
                  {save.isPending ? 'Saving…' : 'Save profile'}
                </button>
                {saved && <span className="text-xs font-bold" style={{ color: 'var(--accent-emerald)' }}>Saved</span>}
                {save.error && <span className="text-xs" style={{ color: 'var(--accent-rose)' }}>{save.error instanceof Error ? save.error.message : 'Failed.'}</span>}
              </div>
            </form>
          </Card>

          <Card>
            <SectionTitle>Active sessions</SectionTitle>
            {isLoading ? (
              <Skeleton className="h-20" />
            ) : (
              <ul className="space-y-2.5">
                {sessions?.sessions.map((session) => (
                  <li key={session.id} className="flex items-center gap-3 rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{session.userAgent ?? 'Unknown device'}</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Last seen {formatRelativeDate(session.lastSeenAt)}
                      </p>
                    </div>
                    {session.current ? (
                      <Pill tone="emerald">this device</Pill>
                    ) : (
                      <button onClick={() => revoke.mutate(session.id)} className="text-[11px] font-bold" style={{ color: 'var(--accent-rose)' }}>
                        Revoke
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <SectionTitle>Appearance</SectionTitle>
            <div className="flex gap-2">
              {(['dark', 'light', 'system'] as const).map((value) => (
                <button
                  key={value}
                  onClick={() => setThemeLocal(value)}
                  className="flex-1 rounded-xl py-2 text-xs font-bold capitalize transition"
                  style={{
                    background: resolvedTheme === value ? 'var(--accent-violet)' : 'var(--bg-elevated)',
                    color: resolvedTheme === value ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {value}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <SectionTitle>AI Mentor provider</SectionTitle>
            {!aiStatus ? (
              <Skeleton className="h-16" />
            ) : (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Status</span>
                  <Pill tone={aiStatus.isLive ? 'emerald' : 'amber'}>{aiStatus.isLive ? 'live' : 'demo'}</Pill>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Provider</span>
                  <span className="font-mono">{aiStatus.provider}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Model</span>
                  <span className="font-mono">{aiStatus.model}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Hourly limit</span>
                  <span className="font-mono">{aiStatus.requestsPerHour}</span>
                </div>
                {aiStatus.setupHint && (
                  <p className="mt-3 rounded-xl p-3 leading-relaxed" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                    {aiStatus.setupHint}
                  </p>
                )}
              </div>
            )}
          </Card>

          <Card>
            <SectionTitle>Account</SectionTitle>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between"><dt style={{ color: 'var(--text-secondary)' }}>Handle</dt><dd className="font-mono">@{user?.handle}</dd></div>
              <div className="flex justify-between"><dt style={{ color: 'var(--text-secondary)' }}>Role</dt><dd className="font-mono">{user?.role}</dd></div>
              <div className="flex justify-between"><dt style={{ color: 'var(--text-secondary)' }}>Member since</dt><dd>{user ? formatRelativeDate(user.createdAt) : '—'}</dd></div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  )
}
