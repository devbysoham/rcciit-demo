import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { apiFetch } from '../lib/api'
import { Icon } from './Icons'

const INITIAL_SKILLS = [
  { slug: 'programming', label: 'Programming' },
  { slug: 'algorithms', label: 'Algorithms & DSA' },
  { slug: 'frontend', label: 'Frontend' },
  { slug: 'backend', label: 'Backend' },
  { slug: 'database', label: 'Databases' },
  { slug: 'ai-ml', label: 'AI & ML' },
]

export function OnboardingModal() {
  const { user, refreshUser } = useAuth()
  const [headline, setHeadline] = useState(user?.headline ?? 'Full-Stack & Systems Engineer')
  const [careerTrack, setCareerTrack] = useState('Distributed Systems & AI Engineering')
  const [weeklyHours, setWeeklyHours] = useState(8)
  const [ratings, setRatings] = useState<Record<string, number>>({
    programming: 45,
    algorithms: 35,
    frontend: 40,
    backend: 40,
    database: 30,
    'ai-ml': 25,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  if (!user || user.onboardedAt) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await apiFetch('/api/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          headline,
          careerTrack,
          weeklyHours,
          skillRatings: Object.entries(ratings).map(([slug, proficiency]) => ({
            slug,
            proficiency,
          })),
        }),
      })
      await refreshUser()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save onboarding')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm">
      <form
        onSubmit={submit}
        className="surface-card w-full max-w-xl rounded-2xl border border-[var(--border-strong)] p-6"
      >
        <div className="flex items-center gap-2.5 text-[var(--accent-cyan)]">
          <Icon name="sparkles" className="size-5" />
          <span className="font-mono text-xs font-semibold uppercase tracking-wider">
            Initial Calibration
          </span>
        </div>
        <h2 className="mt-2 text-xl font-bold">Configure your Technical Learning OS</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Your Skill Genome starts honest — these baselines are marked as{' '}
          <span className="font-mono text-[var(--accent-cyan)]">self_reported</span> until verified
          in Challenge Arena.
        </p>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Headline / Focus
            <input
              required
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-violet)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            Weekly Study Hours
            <input
              type="number"
              min={1}
              max={80}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-violet)]"
            />
          </label>
        </div>

        <label className="mt-4 block text-xs font-medium text-[var(--text-secondary)]">
          Target Career Goal
          <input
            required
            value={careerTrack}
            onChange={(e) => setCareerTrack(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-violet)]"
          />
        </label>

        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
            Self-Reported Skill Baselines (0–100)
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {INITIAL_SKILLS.map((s) => (
              <div
                key={s.slug}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5"
              >
                <div className="flex justify-between text-xs">
                  <span>{s.label}</span>
                  <span className="font-mono text-[var(--accent-cyan)]">{ratings[s.slug]}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={ratings[s.slug]}
                  onChange={(e) =>
                    setRatings((prev) => ({ ...prev, [s.slug]: Number(e.target.value) }))
                  }
                  className="mt-1.5 w-full accent-[#7c5cff]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#5b6cff] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
          >
            {saving ? 'Initializing workspace...' : 'Launch Learnly 2.0'}
          </button>
        </div>
      </form>
    </div>
  )
}
