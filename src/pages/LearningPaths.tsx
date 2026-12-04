import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { apiFetch } from '../lib/api'
import { Icon } from '../components/Icons'
import { Card, DemoBadge, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, Skeleton } from './_ui'

interface Lesson {
  id: string
  title: string
  summary: string | null
  kind: string
  minutes: number
  position: number
  completed: boolean
}

interface Course {
  id: string
  slug: string
  title: string
  subtitle: string | null
  description: string
  track: string
  difficulty: string
  accentColor: string
  estimatedHours: number
  isDemoData: boolean
  enrolled: boolean
  progressPct: number
  completedLessonsCount: number
  totalLessonsCount: number
  lessons: Lesson[]
}

interface Goal {
  id: string
  title: string
  careerTrack: string
  weeklyHours: number
  preference: string
  status: string
  milestones: Array<{ id: string; title: string; description: string | null; stage: number; status: string }>
}

export default function LearningPaths() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') === 'roadmap' ? 'roadmap' : 'paths'
  const expanded = searchParams.get('course')
  const [track, setTrack] = useState('')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['courses', track],
    queryFn: () => apiFetch<{ courses: Course[] }>(`/api/courses${track ? `?track=${track}` : ''}`),
  })

  const { data: roadmaps } = useQuery({
    queryKey: ['roadmaps'],
    queryFn: () => apiFetch<{ goals: Goal[] }>('/api/roadmaps'),
  })

  const enroll = useMutation({
    mutationFn: (courseId: string) => apiFetch(`/api/courses/${courseId}/enroll`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const completeLesson = useMutation({
    mutationFn: ({ lessonId, minutes }: { lessonId: string; minutes: number }) =>
      apiFetch(`/api/courses/lessons/${lessonId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ minutes }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const setTab = (next: string) => {
    if (next === 'paths') searchParams.delete('tab')
    else searchParams.set('tab', next)
    setSearchParams(searchParams, { replace: true })
  }

  const toggleCourse = (slug: string) => {
    if (expanded === slug) searchParams.delete('course')
    else searchParams.set('course', slug)
    setSearchParams(searchParams, { replace: true })
  }

  const tracks = [...new Set((data?.courses ?? []).map((c) => c.track))]

  return (
    <div>
      <PageHeader
        eyebrow="Curriculum"
        title="Learning Paths"
        description="Structured technical tracks. Lesson completion records study time; it does not by itself raise a skill score."
        actions={
          <div className="surface-card flex rounded-xl p-1">
            {(['paths', 'roadmap'] as const).map((value) => (
              <button
                key={value}
                onClick={() => setTab(value)}
                className="rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition"
                style={{
                  background: tab === value ? 'var(--accent-violet)' : 'transparent',
                  color: tab === value ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {value}
              </button>
            ))}
          </div>
        }
      />

      {tab === 'paths' && (
        <>
          <div className="mb-5 flex flex-wrap gap-2">
            <button
              onClick={() => setTrack('')}
              className="rounded-lg px-3 py-1.5 text-xs font-bold transition"
              style={{
                background: track === '' ? 'var(--accent-violet)' : 'var(--bg-elevated)',
                color: track === '' ? '#fff' : 'var(--text-secondary)',
              }}
            >
              All tracks
            </button>
            {tracks.map((t) => (
              <button
                key={t}
                onClick={() => setTrack(t === track ? '' : t)}
                className="rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition"
                style={{
                  background: track === t ? 'var(--accent-violet)' : 'var(--bg-elevated)',
                  color: track === t ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {t.replace('-', ' ')}
              </button>
            ))}
          </div>

          {isLoading && (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-52" />
              ))}
            </div>
          )}

          {error && <ErrorState message="Could not load learning paths." onRetry={() => void refetch()} />}

          {data && data.courses.length === 0 && (
            <EmptyState icon="paths" title="No paths published" body="Run the seed script to load the demo curriculum." />
          )}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data?.courses.map((course) => (
              <Card key={course.id} padded={false} className="overflow-hidden">
                <div className="relative h-24 p-4" style={{ background: course.accentColor }}>
                  <div className="flex items-start justify-between">
                    <span className="rounded-full bg-black/25 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      {course.track.replace('-', ' ')}
                    </span>
                    {course.isDemoData && <DemoBadge />}
                  </div>
                </div>
                <div className="p-4">
                  <div className="mb-1 flex items-center gap-2">
                    <h3 className="font-extrabold leading-snug">{course.title}</h3>
                    <Pill tone="violet">{course.difficulty}</Pill>
                  </div>
                  <p className="mb-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {course.subtitle ?? course.description}
                  </p>

                  <div className="mb-1.5 flex justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    <span>
                      {course.completedLessonsCount} of {course.totalLessonsCount} lessons
                    </span>
                    <span>{course.estimatedHours}h</span>
                  </div>
                  <ProgressBar percent={course.progressPct} />

                  <div className="mt-4 flex gap-2">
                    {course.enrolled ? (
                      <button
                        onClick={() => toggleCourse(course.slug)}
                        className="flex-1 rounded-xl py-2 text-xs font-bold"
                        style={{ background: 'var(--bg-elevated)' }}
                      >
                        {expanded === course.slug ? 'Hide lessons' : 'View lessons'}
                      </button>
                    ) : (
                      <button
                        onClick={() => enroll.mutate(course.id)}
                        disabled={enroll.isPending}
                        className="flex-1 rounded-xl py-2 text-xs font-bold text-white disabled:opacity-50"
                        style={{ background: 'var(--accent-violet)' }}
                      >
                        {enroll.isPending ? 'Joining…' : 'Join path'}
                      </button>
                    )}
                  </div>

                  {expanded === course.slug && (
                    <ul className="mt-4 space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
                      {course.lessons.map((lesson) => (
                        <li key={lesson.id} className="flex items-center gap-2.5">
                          <button
                            onClick={() => completeLesson.mutate({ lessonId: lesson.id, minutes: lesson.minutes })}
                            disabled={lesson.completed || completeLesson.isPending}
                            className="grid size-5 shrink-0 place-items-center rounded-md border transition"
                            style={{
                              borderColor: lesson.completed ? 'var(--accent-emerald)' : 'var(--border-subtle)',
                              background: lesson.completed ? 'var(--accent-emerald)' : 'transparent',
                            }}
                            aria-label={lesson.completed ? `${lesson.title} complete` : `Mark ${lesson.title} complete`}
                          >
                            {lesson.completed && <Icon name="check" className="size-3 text-white" />}
                          </button>
                          <span
                            className="flex-1 truncate text-xs"
                            style={{
                              color: lesson.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                              textDecoration: lesson.completed ? 'line-through' : 'none',
                            }}
                          >
                            {lesson.title}
                          </span>
                          <span className="shrink-0 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {lesson.minutes}m
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {tab === 'roadmap' && <RoadmapTab goals={roadmaps?.goals ?? []} />}
    </div>
  )
}

function RoadmapTab({ goals }: { goals: Goal[] }) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [careerTrack, setCareerTrack] = useState('')
  const [weeklyHours, setWeeklyHours] = useState(8)
  const [preference, setPreference] = useState('balanced')

  const createGoal = useMutation({
    mutationFn: () =>
      apiFetch('/api/roadmaps', {
        method: 'POST',
        body: JSON.stringify({ title, careerTrack, weeklyHours, preference, targetStack: '' }),
      }),
    onSuccess: () => {
      setTitle('')
      setCareerTrack('')
      void queryClient.invalidateQueries({ queryKey: ['roadmaps'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const setMilestoneStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/roadmaps/milestones/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['roadmaps'] }),
  })

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        {goals.length === 0 ? (
          <EmptyState
            icon="paths"
            title="No roadmap yet"
            body="Define a career goal and your weekly hours. Milestones are generated from the stages your goal requires."
          />
        ) : (
          goals.map((goal) => (
            <Card key={goal.id}>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold">{goal.title}</h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {goal.careerTrack} · {goal.weeklyHours}h/week · {goal.preference.replace('_', ' ')}
                  </p>
                </div>
                <Pill tone={goal.status === 'active' ? 'emerald' : 'neutral'}>{goal.status}</Pill>
              </div>
              <ol className="space-y-2">
                {goal.milestones.map((milestone) => (
                  <li key={milestone.id} className="flex items-start gap-3 rounded-xl p-2.5" style={{ background: 'var(--bg-elevated)' }}>
                    <button
                      onClick={() =>
                        setMilestoneStatus.mutate({
                          id: milestone.id,
                          status: milestone.status === 'done' ? 'pending' : 'done',
                        })
                      }
                      className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border"
                      style={{
                        borderColor: milestone.status === 'done' ? 'var(--accent-emerald)' : 'var(--border-subtle)',
                        background: milestone.status === 'done' ? 'var(--accent-emerald)' : 'transparent',
                      }}
                      aria-label={`Toggle ${milestone.title}`}
                    >
                      {milestone.status === 'done' && <Icon name="check" className="size-3 text-white" />}
                    </button>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{milestone.title}</p>
                      {milestone.description && (
                        <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {milestone.description}
                        </p>
                      )}
                      <p className="mt-1 text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                        Stage {milestone.stage}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          ))
        )}
      </div>

      <Card>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--text-secondary)' }}>
          New goal
        </h3>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            createGoal.mutate()
          }}
          className="space-y-3"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            minLength={3}
            placeholder="Goal title"
            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
            style={{ background: 'var(--bg-elevated)' }}
          />
          <input
            value={careerTrack}
            onChange={(e) => setCareerTrack(e.target.value)}
            required
            placeholder="Career track (e.g. Backend Engineer)"
            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
            style={{ background: 'var(--bg-elevated)' }}
          />
          <label className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
            Weekly hours: <span className="font-bold">{weeklyHours}</span>
            <input
              type="range"
              min={1}
              max={40}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Number(e.target.value))}
              className="mt-1 w-full"
            />
          </label>
          <select
            value={preference}
            onChange={(e) => setPreference(e.target.value)}
            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <option value="theory">Theory first</option>
            <option value="balanced">Balanced</option>
            <option value="hands_on">Hands on</option>
          </select>
          <button
            type="submit"
            disabled={createGoal.isPending}
            className="w-full rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50"
            style={{ background: 'var(--accent-violet)' }}
          >
            {createGoal.isPending ? 'Creating…' : 'Create roadmap'}
          </button>
          {createGoal.error && (
            <p className="text-xs" style={{ color: 'var(--accent-rose)' }}>
              {createGoal.error instanceof Error ? createGoal.error.message : 'Could not create that goal.'}
            </p>
          )}
        </form>
      </Card>
    </div>
  )
}
