import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../lib/api'
import { formatRelativeDate } from '../lib/constants'
import { Icon } from '../components/Icons'
import { Card, EmptyState, ErrorState, PageHeader, Pill, SectionTitle, Skeleton } from './_ui'

interface Mission { id: string; title: string; kind: string; scheduledFor: string; durationMin: number; notes: string | null; status: string }
interface ProjectMilestone { id: string; title: string; dueAt: string | null; status: string; project: { id: string; title: string } }
interface ActivityRow { id: string; title: string; minutes: number; occurredAt: string }

export default function MissionCalendar() {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState('study')
  const [when, setWhen] = useState(() => new Date(Date.now() + 3600_000).toISOString().slice(0, 16))
  const [durationMin, setDurationMin] = useState(45)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['calendar'],
    queryFn: () => apiFetch<{ missions: Mission[]; projectMilestones: ProjectMilestone[]; recentSessions: ActivityRow[] }>('/api/calendar'),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['calendar'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const createMission = useMutation({
    mutationFn: () =>
      apiFetch('/api/calendar/missions', {
        method: 'POST',
        body: JSON.stringify({ title, kind, scheduledFor: new Date(when).toISOString(), durationMin }),
      }),
    onSuccess: () => { setTitle(''); invalidate() },
  })

  const patchMission = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/calendar/missions/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: invalidate,
  })

  const removeMission = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/calendar/missions/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (error || !data) return <ErrorState message="Could not load the calendar." onRetry={() => void refetch()} />

  const upcoming = data.missions.filter((m) => m.status === 'scheduled')
  const past = data.missions.filter((m) => m.status !== 'scheduled')

  return (
    <div>
      <PageHeader eyebrow="Schedule" title="Mission Calendar" description="Plan study blocks. Completing a mission records real study minutes against your weekly total." />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Card>
            <SectionTitle>Scheduled</SectionTitle>
            {upcoming.length === 0 ? (
              <EmptyState icon="calendar" title="Nothing scheduled" body="Add a study mission and it will appear on your Command Center." />
            ) : (
              <ul className="space-y-2.5">
                {upcoming.map((mission) => (
                  <li key={mission.id} className="flex items-center gap-3 rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
                    <div className="grid size-11 shrink-0 place-items-center rounded-xl" style={{ background: 'var(--bg-hover)', color: 'var(--accent-violet)' }}>
                      <span className="text-sm font-extrabold">{new Date(mission.scheduledFor).getDate()}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{mission.title}</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {formatRelativeDate(mission.scheduledFor)} · {mission.durationMin} min · {mission.kind}
                      </p>
                    </div>
                    <button onClick={() => patchMission.mutate({ id: mission.id, status: 'completed' })} className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold" style={{ background: 'var(--accent-emerald)', color: '#04120c' }}>
                      Done
                    </button>
                    <button onClick={() => removeMission.mutate(mission.id)} aria-label="Delete mission">
                      <Icon name="close" className="size-3.5" style={{ color: 'var(--text-muted)' }} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {data.projectMilestones.length > 0 && (
            <Card>
              <SectionTitle>Project deadlines</SectionTitle>
              <ul className="space-y-2">
                {data.projectMilestones.map((milestone) => (
                  <li key={milestone.id} className="flex items-center justify-between text-sm">
                    <span>{milestone.title} <span style={{ color: 'var(--text-muted)' }}>· {milestone.project.title}</span></span>
                    <Pill tone={milestone.status === 'done' ? 'emerald' : 'amber'}>{milestone.status}</Pill>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {past.length > 0 && (
            <Card>
              <SectionTitle>Completed</SectionTitle>
              <ul className="space-y-1.5">
                {past.map((mission) => (
                  <li key={mission.id} className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span>{mission.title}</span>
                    <Pill tone={mission.status === 'completed' ? 'emerald' : 'neutral'}>{mission.status}</Pill>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <SectionTitle>New mission</SectionTitle>
            <form onSubmit={(e) => { e.preventDefault(); createMission.mutate() }} className="space-y-3">
              <input required minLength={2} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What will you work on?" className="w-full rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }} />
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="w-full rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }} />
              <select value={kind} onChange={(e) => setKind(e.target.value)} className="w-full rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }}>
                <option value="study">Study</option>
                <option value="practice">Practice</option>
                <option value="project">Project</option>
                <option value="review">Review</option>
              </select>
              <label className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
                Duration: <span className="font-bold">{durationMin} min</span>
                <input type="range" min={10} max={240} step={5} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))} className="mt-1 w-full" />
              </label>
              <button type="submit" disabled={createMission.isPending} className="w-full rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50" style={{ background: 'var(--accent-violet)' }}>
                {createMission.isPending ? 'Scheduling…' : 'Schedule mission'}
              </button>
              {createMission.error && <p className="text-xs" style={{ color: 'var(--accent-rose)' }}>{createMission.error instanceof Error ? createMission.error.message : 'Failed.'}</p>}
            </form>
          </Card>

          <Card>
            <SectionTitle>Recent sessions</SectionTitle>
            {data.recentSessions.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>No recorded sessions.</p>
            ) : (
              <ul className="space-y-2">
                {data.recentSessions.map((row) => (
                  <li key={row.id} className="text-xs">
                    <p className="truncate">{row.title}</p>
                    <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {formatRelativeDate(row.occurredAt)}{row.minutes > 0 && ` · ${row.minutes} min`}
                    </p>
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
