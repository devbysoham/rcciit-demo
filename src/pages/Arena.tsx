import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { apiFetch } from '../lib/api'
import { formatRelativeDate } from '../lib/constants'
import { Icon } from '../components/Icons'
import { Card, DemoBadge, EmptyState, ErrorState, PageHeader, Pill, SectionTitle, Skeleton } from './_ui'

interface AssessmentSummary {
  id: string
  slug: string
  title: string
  description: string
  kind: string
  difficulty: string
  topic: string
  timeLimitSec: number | null
  passingScore: number
  isDemoData: boolean
  questionCount: number
  totalPoints: number
  userStats: { attemptsCount: number; bestScore: number; maxScore: number; passed: boolean } | null
}

interface Question {
  id: string
  kind: string
  prompt: string
  starterCode: string | null
  language: string | null
  points: number
  options: Array<{ id: string; label: string }>
}

interface ReviewItem {
  questionId: string
  isCorrect: boolean | null
  pointsAwarded: number
  maxPoints: number
  feedback: string
  explanation: string | null
}

type AnswerDraft = { selectedOptionId?: string; selectedOptionIds?: string[]; text?: string; code?: string }

export default function Arena() {
  const [searchParams, setSearchParams] = useSearchParams()
  const slug = searchParams.get('assessment')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['arena', 'assessments'],
    queryFn: () => apiFetch<{ assessments: AssessmentSummary[] }>('/api/arena/assessments'),
  })

  const { data: history } = useQuery({
    queryKey: ['arena', 'history'],
    queryFn: () =>
      apiFetch<{ attempts: Array<{ id: string; score: number | null; maxScore: number; passed: boolean | null; submittedAt: string | null; assessment: { title: string; topic: string } }> }>(
        '/api/arena/history',
      ),
  })

  const { data: leaderboard } = useQuery({
    queryKey: ['arena', 'leaderboard'],
    queryFn: () =>
      apiFetch<{ leaderboard: Array<{ userId: string; displayName: string; handle: string; avgPct: number; assessmentsCount: number }> }>(
        '/api/arena/leaderboard',
      ),
  })

  if (slug) return <AttemptRunner slug={slug} onExit={() => { searchParams.delete('assessment'); setSearchParams(searchParams, { replace: true }) }} />

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (error || !data) return <ErrorState message="Could not load assessments." onRetry={() => void refetch()} />

  return (
    <div>
      <PageHeader
        eyebrow="Assessment"
        title="Challenge Arena"
        description="Every answer is graded on the server. Scores you earn here are the only thing that writes verified skill proficiency."
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          {data.assessments.length === 0 ? (
            <EmptyState icon="arena" title="No assessments published" body="Run the seed script to load the demo assessment." />
          ) : (
            data.assessments.map((assessment) => (
              <Card key={assessment.id}>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold">{assessment.title}</h3>
                      <Pill tone="violet">{assessment.difficulty}</Pill>
                      <Pill tone="cyan">{assessment.topic}</Pill>
                      {assessment.isDemoData && <DemoBadge />}
                    </div>
                    <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                      {assessment.description}
                    </p>
                    <p className="mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {assessment.questionCount} questions · {assessment.totalPoints} points · pass at {assessment.passingScore}%
                      {assessment.timeLimitSec ? ` · ${Math.round(assessment.timeLimitSec / 60)} min limit` : ' · untimed'}
                    </p>
                    {assessment.userStats && (
                      <p className="mt-1.5 text-xs font-semibold" style={{ color: assessment.userStats.passed ? 'var(--accent-emerald)' : 'var(--accent-amber)' }}>
                        Best {Math.round((assessment.userStats.bestScore / Math.max(assessment.userStats.maxScore, 1)) * 100)}% over{' '}
                        {assessment.userStats.attemptsCount} attempt(s)
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => { searchParams.set('assessment', assessment.slug); setSearchParams(searchParams) }}
                    className="shrink-0 rounded-xl px-4 py-2.5 text-sm font-bold text-white"
                    style={{ background: 'var(--accent-violet)' }}
                  >
                    {assessment.userStats ? 'Retake' : 'Start'}
                  </button>
                </div>
              </Card>
            ))
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <SectionTitle>Your history</SectionTitle>
            {(history?.attempts.length ?? 0) === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                No submissions yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {history?.attempts.map((attempt) => (
                  <li key={attempt.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{attempt.assessment.title}</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {attempt.submittedAt ? formatRelativeDate(attempt.submittedAt) : 'in progress'}
                      </p>
                    </div>
                    <span
                      className="shrink-0 text-xs font-bold"
                      style={{ color: attempt.passed ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}
                    >
                      {Math.round(((attempt.score ?? 0) / Math.max(attempt.maxScore, 1)) * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <SectionTitle>Leaderboard</SectionTitle>
            {(leaderboard?.leaderboard.length ?? 0) === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                No ranked submissions yet.
              </p>
            ) : (
              <ol className="space-y-2">
                {leaderboard?.leaderboard.map((row, index) => (
                  <li key={row.userId} className="flex items-center gap-2.5 text-xs">
                    <span className="w-4 font-bold" style={{ color: 'var(--text-muted)' }}>
                      {index + 1}
                    </span>
                    <span className="flex-1 truncate font-semibold">{row.displayName}</span>
                    <span className="font-bold" style={{ color: 'var(--accent-cyan)' }}>
                      {row.avgPct}%
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function AttemptRunner({ slug, onExit }: { slug: string; onExit: () => void }) {
  const queryClient = useQueryClient()
  const [answers, setAnswers] = useState<Record<string, AnswerDraft>>({})
  const [review, setReview] = useState<{ percentage: number; review: ReviewItem[]; passed: boolean } | null>(null)
  const [remaining, setRemaining] = useState<number | null>(null)
  const idempotencyKey = useMemo(() => `${slug}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, [slug])

  const { data, isLoading, error } = useQuery({
    queryKey: ['arena', 'assessment', slug],
    queryFn: () =>
      apiFetch<{ assessment: { id: string; title: string; description: string; passingScore: number; timeLimitSec: number | null; questions: Question[] } }>(
        `/api/arena/assessments/${slug}`,
      ),
  })

  const startAttempt = useMutation({
    mutationFn: () => apiFetch<{ attempt: { id: string; expiresAt: string | null } }>(`/api/arena/assessments/${slug}/attempts`, { method: 'POST' }),
  })

  const submit = useMutation({
    mutationFn: (attemptId: string) =>
      apiFetch<{ attempt: { score: number; maxScore: number; passed: boolean }; percentage: number; review: ReviewItem[] }>(
        `/api/arena/attempts/${attemptId}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey,
            answers: Object.entries(answers).map(([questionId, draft]) => ({ questionId, ...draft })),
          }),
        },
      ),
    onSuccess: (res) => {
      setReview({ percentage: res.percentage, review: res.review, passed: res.attempt.passed })
      void queryClient.invalidateQueries({ queryKey: ['arena'] })
      void queryClient.invalidateQueries({ queryKey: ['skills'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const attemptId = startAttempt.data?.attempt.id
  const expiresAt = startAttempt.data?.attempt.expiresAt

  useEffect(() => {
    if (!expiresAt) return
    const tick = () => setRemaining(Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)))
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [expiresAt])

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (error || !data) return <ErrorState message="Could not load that assessment." />

  const { assessment } = data

  return (
    <div>
      <PageHeader
        eyebrow="Challenge Arena"
        title={assessment.title}
        description={assessment.description}
        actions={
          <div className="flex items-center gap-2">
            {remaining !== null && (
              <span
                className="glass-panel rounded-xl px-3 py-2 text-sm font-bold tabular-nums"
                style={{ color: remaining < 60 ? 'var(--accent-rose)' : 'var(--text-primary)' }}
              >
                {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
              </span>
            )}
            <button onClick={onExit} className="surface-card rounded-xl px-3.5 py-2 text-xs font-bold">
              Back
            </button>
          </div>
        }
      />

      {!attemptId && !review && (
        <Card>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {assessment.questions.length} questions. Answers are graded on the server after you submit, and explanations
            are revealed then — not before.
          </p>
          <button
            onClick={() => startAttempt.mutate()}
            disabled={startAttempt.isPending}
            className="mt-4 rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            style={{ background: 'var(--accent-violet)' }}
          >
            {startAttempt.isPending ? 'Starting…' : 'Begin attempt'}
          </button>
          {startAttempt.error && (
            <p className="mt-3 text-xs" style={{ color: 'var(--accent-rose)' }}>
              {startAttempt.error instanceof Error ? startAttempt.error.message : 'Could not start.'}
            </p>
          )}
        </Card>
      )}

      {attemptId && !review && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit.mutate(attemptId)
          }}
          className="space-y-4"
        >
          {assessment.questions.map((question, index) => (
            <Card key={question.id}>
              <div className="mb-3 flex items-start justify-between gap-3">
                <p className="font-semibold">
                  <span style={{ color: 'var(--text-muted)' }}>{index + 1}. </span>
                  {question.prompt}
                </p>
                <Pill tone="neutral">{question.points} pts</Pill>
              </div>

              {question.kind === 'single_choice' &&
                question.options.map((option) => (
                  <label key={option.id} className="mb-2 flex cursor-pointer items-center gap-2.5 rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                    <input
                      type="radio"
                      name={question.id}
                      checked={answers[question.id]?.selectedOptionId === option.id}
                      onChange={() => setAnswers((prev) => ({ ...prev, [question.id]: { selectedOptionId: option.id } }))}
                    />
                    <span className="text-sm">{option.label}</span>
                  </label>
                ))}

              {question.kind === 'multi_choice' &&
                question.options.map((option) => {
                  const picked = answers[question.id]?.selectedOptionIds ?? []
                  return (
                    <label key={option.id} className="mb-2 flex cursor-pointer items-center gap-2.5 rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                      <input
                        type="checkbox"
                        checked={picked.includes(option.id)}
                        onChange={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [question.id]: {
                              selectedOptionIds: picked.includes(option.id)
                                ? picked.filter((id) => id !== option.id)
                                : [...picked, option.id],
                            },
                          }))
                        }
                      />
                      <span className="text-sm">{option.label}</span>
                    </label>
                  )
                })}

              {question.kind === 'short_answer' && (
                <textarea
                  rows={3}
                  value={answers[question.id]?.text ?? ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [question.id]: { text: e.target.value } }))}
                  className="w-full resize-none rounded-xl p-3 text-sm outline-none"
                  style={{ background: 'var(--bg-elevated)' }}
                  placeholder="Write your answer…"
                />
              )}

              {question.kind === 'code' && (
                <textarea
                  rows={10}
                  value={answers[question.id]?.code ?? question.starterCode ?? ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [question.id]: { code: e.target.value } }))}
                  className="w-full resize-none rounded-xl p-3 font-mono text-xs outline-none"
                  style={{ background: 'var(--code-bg)', color: '#e2e8f0' }}
                  spellCheck={false}
                />
              )}
            </Card>
          ))}

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={submit.isPending || Object.keys(answers).length === 0}
              className="rounded-xl px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              style={{ background: 'var(--accent-violet)' }}
            >
              {submit.isPending ? 'Grading…' : 'Submit for grading'}
            </button>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {Object.keys(answers).length} of {assessment.questions.length} answered
            </span>
          </div>
          {submit.error && <ErrorState message={submit.error instanceof Error ? submit.error.message : 'Submission failed.'} />}
        </form>
      )}

      {review && (
        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-4">
              <div
                className="grid size-16 place-items-center rounded-2xl text-xl font-extrabold"
                style={{
                  background: review.passed ? 'rgba(16,185,129,0.15)' : 'rgba(244,63,94,0.12)',
                  color: review.passed ? 'var(--accent-emerald)' : 'var(--accent-rose)',
                }}
              >
                {review.percentage}%
              </div>
              <div>
                <p className="font-extrabold">{review.passed ? 'Passed' : 'Not passed'}</p>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Graded on the server. Verified skill readings have been written to your Skill Genome.
                </p>
              </div>
            </div>
          </Card>

          {assessment.questions.map((question, index) => {
            const item = review.review.find((r) => r.questionId === question.id)
            return (
              <Card key={question.id}>
                <div className="mb-2 flex items-start justify-between gap-3">
                  <p className="font-semibold">
                    <span style={{ color: 'var(--text-muted)' }}>{index + 1}. </span>
                    {question.prompt}
                  </p>
                  <span
                    className="flex shrink-0 items-center gap-1 text-xs font-bold"
                    style={{ color: item?.isCorrect ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}
                  >
                    <Icon name={item?.isCorrect ? 'check' : 'close'} className="size-3.5" />
                    {item?.pointsAwarded}/{item?.maxPoints}
                  </span>
                </div>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {item?.feedback}
                </p>
                {item?.explanation && (
                  <p className="mt-2 rounded-xl p-3 text-xs leading-relaxed" style={{ background: 'var(--bg-elevated)' }}>
                    {item.explanation}
                  </p>
                )}
              </Card>
            )
          })}

          <button onClick={onExit} className="surface-card rounded-xl px-4 py-2.5 text-sm font-bold">
            Back to Arena
          </button>
        </div>
      )}
    </div>
  )
}
