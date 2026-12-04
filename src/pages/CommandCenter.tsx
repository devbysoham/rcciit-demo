import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiFetch } from '../lib/api'
import { formatMinutes, formatRelativeDate } from '../lib/constants'
import { Icon, type IconName } from '../components/Icons'
import { WeeklyActivityChart, type WeeklyPoint } from '../components/Visualizations'
import { useAuth } from '../context/AuthContext'
import { Card, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, SectionTitle, Skeleton } from './_ui'

interface DashboardPayload {
  stats: {
    streakDays: number
    weeklyMinutes: number
    weeklyTargetMinutes: number
    activeCoursesCount: number
    completedLessonsCount: number
    assessmentsCompletedCount: number
    averageAssessmentScore: number | null
    projectsCount: number
    conversationsCount: number
  }
  weeklySeries: WeeklyPoint[]
  activePaths: Array<{
    id: string
    slug: string
    title: string
    track: string
    difficulty: string
    accentColor: string
    totalLessons: number
    completedLessons: number
    progressPct: number
    nextLesson: { id: string; title: string } | null
  }>
  recentActivity: Array<{ id: string; kind: string; title: string; detail: string | null; minutes: number; occurredAt: string }>
  upcomingTasks: Array<{ id: string; title: string; scheduledFor: string; durationMin: number; kind: string }>
  recommendedChallenges: Array<{ id: string; slug: string; title: string; topic: string; difficulty: string }>
  recommendations: Array<{ id: string; kind: string; title: string; reason: string; href: string; cta: string }>
  recentProjects: Array<{ id: string; title: string; status: string; stack: string[]; milestonesDone: number; milestonesTotal: number }>
  skillSnapshot: Array<{ slug: string; name: string; proficiency: number; assessedProficiency: number | null; confidence: string }>
  attemptsHistory: Array<{ id: string; title: string; score: number | null; maxScore: number; passed: boolean | null; submittedAt: string | null }>
}

const greeting = () => {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

function Stat({ icon, value, label, hint }: { icon: IconName; value: string; label: string; hint?: string }) {
  return (
    <Card className="flex items-center gap-3.5">
      <div
        className="grid size-10 shrink-0 place-items-center rounded-xl"
        style={{ background: 'var(--bg-hover)', color: 'var(--accent-violet)' }}
      >
        <Icon name={icon} className="size-[18px]" />
      </div>
      <div className="min-w-0">
        <p className="text-xl font-extrabold leading-none">{value}</p>
        <p className="mt-1 truncate text-xs" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </p>
        {hint && (
          <p className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {hint}
          </p>
        )}
      </div>
    </Card>
  )
}

export default function CommandCenter() {
  const { user } = useAuth()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardPayload>('/api/dashboard'),
  })

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (error || !data) {
    return <ErrorState message={error instanceof Error ? error.message : 'Dashboard unavailable.'} onRetry={() => void refetch()} />
  }

  const { stats } = data
  const nothingYet =
    data.activePaths.length === 0 &&
    data.recentActivity.length === 0 &&
    stats.assessmentsCompletedCount === 0

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        title={`${greeting()}, ${user?.displayName.split(' ')[0] ?? 'engineer'}`}
        description="Your operating picture: what is measured, what is next, and what the evidence says."
        actions={
          <div className="glass-panel flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold">
            <Icon name="flame" className="size-4" style={{ color: 'var(--accent-amber)' }} />
            <span>{stats.streakDays}</span>
            <span style={{ color: 'var(--text-muted)' }}>day streak</span>
          </div>
        }
      />

      {nothingYet && (
        <Card className="border-dashed">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-bold">Nothing measured yet</p>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Every number on this page comes from your own records, so it stays at zero until you do
                something. Start with one of these.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/paths"
                className="rounded-xl px-3.5 py-2 text-xs font-bold text-white"
                style={{ background: 'var(--accent-violet)' }}
              >
                Join a path
              </Link>
              <Link to="/arena" className="surface-card rounded-xl px-3.5 py-2 text-xs font-bold">
                Take a baseline
              </Link>
              <Link to="/mentor" className="surface-card rounded-xl px-3.5 py-2 text-xs font-bold">
                Ask the Mentor
              </Link>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon="clock"
          value={formatMinutes(stats.weeklyMinutes)}
          label="Studied this week"
          hint={`Target ${formatMinutes(stats.weeklyTargetMinutes)}`}
        />
        <Stat icon="paths" value={String(stats.activeCoursesCount)} label="Active learning paths" hint={`${stats.completedLessonsCount} lessons complete`} />
        <Stat
          icon="arena"
          value={stats.averageAssessmentScore === null ? '—' : `${stats.averageAssessmentScore}%`}
          label="Average assessment score"
          hint={`${stats.assessmentsCompletedCount} submitted`}
        />
        <Stat icon="mentor" value={String(stats.conversationsCount)} label="Mentor sessions" hint={`${stats.projectsCount} projects`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Card>
            <SectionTitle>Weekly performance</SectionTitle>
            <WeeklyActivityChart series={data.weeklySeries} />
          </Card>

          <Card>
            <SectionTitle
              action={
                <Link to="/paths" className="text-xs font-bold" style={{ color: 'var(--accent-cyan)' }}>
                  All paths
                </Link>
              }
            >
              Active learning paths
            </SectionTitle>
            {data.activePaths.length === 0 ? (
              <EmptyState
                icon="paths"
                title="No active paths"
                body="Enrol in a track and its lessons start counting toward your weekly time and skill evidence."
                action={
                  <Link to="/paths" className="text-xs font-bold" style={{ color: 'var(--accent-cyan)' }}>
                    Browse learning paths →
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-3.5">
                {data.activePaths.map((path) => (
                  <li key={path.id}>
                    <Link to={`/paths?course=${path.slug}`} className="block rounded-xl p-3 transition hover:bg-[var(--bg-hover)]">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ background: path.accentColor }} />
                          <span className="truncate text-sm font-bold">{path.title}</span>
                          <Pill tone="violet">{path.difficulty}</Pill>
                        </div>
                        <span className="shrink-0 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                          {path.completedLessons}/{path.totalLessons}
                        </span>
                      </div>
                      <ProgressBar percent={path.progressPct} />
                      {path.nextLesson && (
                        <p className="mt-2 truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                          Next: {path.nextLesson.title}
                        </p>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <SectionTitle>Skill progression</SectionTitle>
            {data.skillSnapshot.filter((s) => s.proficiency > 0).length === 0 ? (
              <EmptyState
                icon="genome"
                title="No skill evidence yet"
                body="Proficiency is only written by assessments and graded work — completing a lesson does not raise a score."
                action={
                  <Link to="/arena" className="text-xs font-bold" style={{ color: 'var(--accent-cyan)' }}>
                    Take an assessment →
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-3">
                {data.skillSnapshot.map((skill) => (
                  <li key={skill.slug}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold">{skill.name}</span>
                      <span className="flex items-center gap-2">
                        <Pill tone={skill.assessedProficiency !== null ? 'emerald' : 'amber'}>
                          {skill.assessedProficiency !== null ? 'assessed' : skill.confidence}
                        </Pill>
                        <span className="font-bold tabular-nums">{skill.proficiency}%</span>
                      </span>
                    </div>
                    <ProgressBar
                      percent={skill.proficiency}
                      color={skill.assessedProficiency !== null ? 'var(--accent-emerald)' : 'var(--accent-amber)'}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <SectionTitle>Recommended next</SectionTitle>
            {data.recommendations.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Nothing to suggest right now.
              </p>
            ) : (
              <ul className="space-y-3">
                {data.recommendations.map((rec) => (
                  <li key={rec.id} className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
                    <p className="text-sm font-bold">{rec.title}</p>
                    <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {rec.reason}
                    </p>
                    <Link
                      to={rec.href}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-bold"
                      style={{ color: 'var(--accent-cyan)' }}
                    >
                      {rec.cta} <Icon name="arrowRight" className="size-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <SectionTitle
              action={
                <Link to="/calendar" className="text-xs font-bold" style={{ color: 'var(--accent-cyan)' }}>
                  Calendar
                </Link>
              }
            >
              Upcoming
            </SectionTitle>
            {data.upcomingTasks.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                No scheduled missions.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {data.upcomingTasks.map((task) => (
                  <li key={task.id} className="flex items-center gap-3">
                    <div
                      className="grid size-10 shrink-0 place-items-center rounded-xl text-center"
                      style={{ background: 'var(--bg-hover)', color: 'var(--accent-violet)' }}
                    >
                      <span className="text-sm font-extrabold leading-none">
                        {new Date(task.scheduledFor).getDate()}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{task.title}</p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {formatRelativeDate(task.scheduledFor)} · {task.durationMin} min
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <SectionTitle>Recent activity</SectionTitle>
            {data.recentActivity.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                No activity recorded yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {data.recentActivity.map((event) => (
                  <li key={event.id} className="flex gap-3">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ background: 'var(--accent-cyan)' }} />
                    <div className="min-w-0">
                      <p className="truncate text-sm">{event.title}</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {formatRelativeDate(event.occurredAt)}
                        {event.minutes > 0 && ` · ${event.minutes} min`}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
