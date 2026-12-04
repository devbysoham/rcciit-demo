import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../lib/api'
import { formatMinutes } from '../lib/constants'
import { WeeklyActivityChart, type WeeklyPoint } from '../components/Visualizations'
import { Card, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, SectionTitle, Skeleton } from './_ui'

interface AnalyticsPayload {
  stats: {
    streakDays: number
    weeklyMinutes: number
    weeklyTargetMinutes: number
    activeCoursesCount: number
    completedCoursesCount: number
    completedLessonsCount: number
    assessmentsCompletedCount: number
    averageAssessmentScore: number | null
    projectsCount: number
    conversationsCount: number
  }
  weeklySeries: WeeklyPoint[]
  attemptsHistory: Array<{ id: string; title: string; topic: string; score: number | null; maxScore: number; passed: boolean | null; submittedAt: string | null }>
  skillGenome: {
    skills: Array<{ slug: string; name: string; category: string; proficiency: number; assessedProficiency: number | null }>
    assessedCount: number
    estimatedCount: number
  }
}

export default function Analytics() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => apiFetch<AnalyticsPayload>('/api/analytics'),
  })

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (error || !data) return <ErrorState message="Could not load analytics." onRetry={() => void refetch()} />

  const { stats } = data
  const targetPct = stats.weeklyTargetMinutes > 0 ? (stats.weeklyMinutes / stats.weeklyTargetMinutes) * 100 : 0
  const byCategory = new Map<string, { total: number; count: number }>()
  for (const skill of data.skillGenome.skills) {
    const entry = byCategory.get(skill.category) ?? { total: 0, count: 0 }
    entry.total += skill.proficiency
    entry.count += 1
    byCategory.set(skill.category, entry)
  }

  const hasData = stats.completedLessonsCount > 0 || stats.assessmentsCompletedCount > 0 || stats.weeklyMinutes > 0

  return (
    <div>
      <PageHeader
        eyebrow="Measurement"
        title="Analytics"
        description="Computed from your activity, lesson progress and graded attempts. Nothing here is estimated or filled in."
      />

      {!hasData ? (
        <EmptyState
          icon="analytics"
          title="No data to analyse yet"
          body="Complete a lesson, schedule a study mission or submit an assessment, and the numbers appear here."
        />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Weekly study time', formatMinutes(stats.weeklyMinutes), `of ${formatMinutes(stats.weeklyTargetMinutes)} target`],
              ['Current streak', `${stats.streakDays}d`, 'consecutive active days'],
              ['Average score', stats.averageAssessmentScore === null ? '—' : `${stats.averageAssessmentScore}%`, `${stats.assessmentsCompletedCount} assessments`],
              ['Lessons complete', String(stats.completedLessonsCount), `${stats.activeCoursesCount} active paths`],
            ].map(([label, value, hint]) => (
              <Card key={label}>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{label}</p>
                <p className="mt-1 text-2xl font-extrabold">{value}</p>
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>{hint}</p>
              </Card>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <SectionTitle>Last 7 days</SectionTitle>
              <WeeklyActivityChart series={data.weeklySeries} />
              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-xs">
                  <span style={{ color: 'var(--text-secondary)' }}>Weekly target</span>
                  <span className="font-bold">{Math.round(targetPct)}%</span>
                </div>
                <ProgressBar percent={targetPct} />
              </div>
            </Card>

            <Card>
              <SectionTitle>Proficiency by domain</SectionTitle>
              <ul className="space-y-3">
                {[...byCategory.entries()].map(([category, entry]) => {
                  const avg = Math.round(entry.total / entry.count)
                  return (
                    <li key={category}>
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="font-semibold capitalize">{category.replace('-', ' ')}</span>
                        <span className="font-bold tabular-nums">{avg}%</span>
                      </div>
                      <ProgressBar percent={avg} />
                    </li>
                  )
                })}
              </ul>
              <p className="mt-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {data.skillGenome.assessedCount} verified · {data.skillGenome.estimatedCount} estimated
              </p>
            </Card>
          </div>

          <Card>
            <SectionTitle>Assessment history</SectionTitle>
            {data.attemptsHistory.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>No submitted assessments yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {data.attemptsHistory.map((attempt) => {
                  const pct = Math.round(((attempt.score ?? 0) / Math.max(attempt.maxScore, 1)) * 100)
                  return (
                    <li key={attempt.id} className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{attempt.title}</p>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{attempt.topic}</p>
                      </div>
                      <div className="w-32"><ProgressBar percent={pct} color={attempt.passed ? 'var(--accent-emerald)' : 'var(--accent-rose)'} /></div>
                      <span className="w-10 shrink-0 text-right text-xs font-bold tabular-nums">{pct}%</span>
                      <Pill tone={attempt.passed ? 'emerald' : 'rose'}>{attempt.passed ? 'pass' : 'fail'}</Pill>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
