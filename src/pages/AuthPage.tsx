import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Icon } from '../components/Icons'

export function AuthPage() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [handle, setHandle] = useState('')
  const [headline, setHeadline] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register({ email, password, displayName, handle, headline })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setBusy(false)
    }
  }

  const demoSignIn = async (demoEmail: string) => {
    setError('')
    setBusy(true)
    try {
      await login(demoEmail, 'LearnlyDemo2026!')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="os-grid-bg flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-10 text-[var(--text-primary)]">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl lg:grid-cols-[1.05fr_1fr]">
        {/* Brand Panel */}
        <div className="flex flex-col justify-between border-b border-[var(--border-subtle)] bg-gradient-to-br from-[#0e1429] via-[#0b1022] to-[#081320] p-8 text-slate-100 lg:border-b-0 lg:border-r">
          <div>
            <div className="flex items-center gap-3">
              <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-[#7c5cff] to-[#22d3ee] text-white">
                <Icon name="genome" className="size-5" />
              </div>
              <div>
                <p className="text-lg font-extrabold tracking-tight">Learnly 2.0</p>
                <p className="font-mono text-[11px] text-cyan-300">DEVELOPER LEARNING OS</p>
              </div>
            </div>

            <h1 className="mt-8 text-3xl font-extrabold leading-tight tracking-tight">
              Master systems, AI, and engineering from first principles.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              An integrated technical ecosystem combining streaming AI mentorship, verified Skill
              Genome telemetry, server-graded Challenge Arena labs, and real project portfolios.
            </p>
          </div>

          <div className="mt-8 space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Demo Environment Accounts
            </p>
            <p className="text-xs text-slate-300">
              Explore seeded telemetry immediately or create a fresh student account with zero
              fabricated progress:
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void demoSignIn('alex@learnly.dev')}
                className="rounded-xl border border-violet-400/40 bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-100 transition hover:bg-violet-500/30 disabled:opacity-50"
              >
                Demo Student (Alex Morgan)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void demoSignIn('maya@learnly.dev')}
                className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25 disabled:opacity-50"
              >
                Demo Mentor (Dr. Maya Lin)
              </button>
            </div>
          </div>
        </div>

        {/* Auth Form */}
        <div className="p-8">
          <div className="mb-6 flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError('')
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'login'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError('')
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'register'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
              {error}
            </div>
          )}

          <form onSubmit={submit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Display Name
                    <input
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ada Lovelace"
                      className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-violet)]"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Handle
                    <input
                      required
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="adal"
                      className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-violet)]"
                    />
                  </label>
                </div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Focus / Headline (optional)
                  <input
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Distributed Systems & AI Track"
                    className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-violet)]"
                  />
                </label>
              </>
            )}

            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.dev"
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-violet)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Password
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-violet)]"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#5b6cff] py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
            >
              {busy
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign in to Command Center'
                  : 'Create Technical Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
