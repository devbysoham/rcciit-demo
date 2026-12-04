import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../lib/api'
import { formatRelativeDate } from '../lib/constants'
import { Icon } from '../components/Icons'
import { Card, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, SectionTitle, Skeleton } from './_ui'

interface Milestone { id: string; title: string; status: string; position: number }
interface Note { id: string; kind: string; title: string | null; body: string; createdAt: string }
interface Project {
  id: string
  title: string
  summary: string | null
  description: string | null
  stack: string
  status: string
  repoUrl: string | null
  liveUrl: string | null
  visibility: string
  updatedAt: string
  user: { displayName: string; handle: string; avatarColor: string }
  milestones: Milestone[]
  notes: Note[]
}

const STATUSES = ['planning', 'building', 'shipped', 'archived']

export default function ProjectLab() {
  const queryClient = useQueryClient()
  const [scope, setScope] = useState<'mine' | 'portfolio'>('mine')
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState({ title: '', summary: '', stack: '', repoUrl: '', visibility: 'private' })
  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [noteBody, setNoteBody] = useState('')
  const [noteKind, setNoteKind] = useState('note')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['projects', scope],
    queryFn: () => apiFetch<{ projects: Project[] }>(`/api/projects?scope=${scope}`),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['projects'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const createProject = useMutation({
    mutationFn: () =>
      apiFetch<{ project: Project }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ ...form, repoUrl: form.repoUrl || undefined }),
      }),
    onSuccess: () => {
      setCreating(false)
      setForm({ title: '', summary: '', stack: '', repoUrl: '', visibility: 'private' })
      invalidate()
    },
  })

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: invalidate,
  })

  const addMilestone = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      apiFetch(`/api/projects/${id}/milestones`, { method: 'POST', body: JSON.stringify({ title }) }),
    onSuccess: () => { setMilestoneTitle(''); invalidate() },
  })

  const toggleMilestone = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/projects/milestones/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: invalidate,
  })

  const addNote = useMutation({
    mutationFn: ({ id }: { id: string }) =>
      apiFetch(`/api/projects/${id}/notes`, { method: 'POST', body: JSON.stringify({ kind: noteKind, body: noteBody }) }),
    onSuccess: () => { setNoteBody(''); invalidate() },
  })

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (error || !data) return <ErrorState message="Could not load projects." onRetry={() => void refetch()} />

  return (
    <div>
      <PageHeader
        eyebrow="Build"
        title="Project Lab"
        description="Track what you are building. Repository URLs are stored as links only — nothing here inspects their contents."
        actions={
          <>
            <div className="surface-card flex rounded-xl p-1">
              {(['mine', 'portfolio'] as const).map((value) => (
                <button
                  key={value}
                  onClick={() => setScope(value)}
                  className="rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition"
                  style={{ background: scope === value ? 'var(--accent-violet)' : 'transparent', color: scope === value ? '#fff' : 'var(--text-secondary)' }}
                >
                  {value}
                </button>
              ))}
            </div>
            <button
              onClick={() => setCreating((v) => !v)}
              className="flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
              style={{ background: 'var(--accent-violet)' }}
            >
              <Icon name="plus" className="size-3.5" /> New
            </button>
          </>
        }
      />

      {creating && (
        <Card className="mb-5">
          <form
            onSubmit={(e) => { e.preventDefault(); createProject.mutate() }}
            className="grid gap-3 sm:grid-cols-2"
          >
            <input required minLength={2} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Project title" className="rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }} />
            <input value={form.stack} onChange={(e) => setForm({ ...form, stack: e.target.value })} placeholder="Stack (comma separated)" className="rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }} />
            <input value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="One-line summary" className="rounded-xl px-3 py-2 text-sm outline-none sm:col-span-2" style={{ background: 'var(--bg-elevated)' }} />
            <input type="url" value={form.repoUrl} onChange={(e) => setForm({ ...form, repoUrl: e.target.value })} placeholder="https://github.com/..." className="rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }} />
            <select value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })} className="rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }}>
              <option value="private">Private</option>
              <option value="network">Visible to network</option>
              <option value="public">Public</option>
            </select>
            <button type="submit" disabled={createProject.isPending} className="rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2" style={{ background: 'var(--accent-violet)' }}>
              {createProject.isPending ? 'Creating…' : 'Create project'}
            </button>
            {createProject.error && <p className="text-xs sm:col-span-2" style={{ color: 'var(--accent-rose)' }}>{createProject.error instanceof Error ? createProject.error.message : 'Failed.'}</p>}
          </form>
        </Card>
      )}

      {data.projects.length === 0 ? (
        <EmptyState icon="projects" title="No projects yet" body="Create a project to track milestones, challenges and solutions as you build." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.projects.map((project) => {
            const done = project.milestones.filter((m) => m.status === 'done').length
            const open = openId === project.id
            return (
              <Card key={project.id}>
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-extrabold">{project.title}</h3>
                    {project.summary && <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>{project.summary}</p>}
                  </div>
                  <select
                    value={project.status}
                    onChange={(e) => updateStatus.mutate({ id: project.id, status: e.target.value })}
                    className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold outline-none"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>

                <div className="mb-3 flex flex-wrap gap-1.5">
                  {project.stack.split(',').map((s) => s.trim()).filter(Boolean).map((tech) => (
                    <Pill key={tech} tone="cyan">{tech}</Pill>
                  ))}
                </div>

                {project.milestones.length > 0 && (
                  <>
                    <div className="mb-1.5 flex justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span>{done}/{project.milestones.length} milestones</span>
                      <span>{formatRelativeDate(project.updatedAt)}</span>
                    </div>
                    <ProgressBar percent={(done / project.milestones.length) * 100} />
                  </>
                )}

                <button onClick={() => setOpenId(open ? null : project.id)} className="mt-3 text-xs font-bold" style={{ color: 'var(--accent-cyan)' }}>
                  {open ? 'Close' : 'Open project'}
                </button>

                {open && (
                  <div className="mt-4 space-y-4 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div>
                      <SectionTitle>Milestones</SectionTitle>
                      <ul className="mb-2 space-y-1.5">
                        {project.milestones.map((milestone) => (
                          <li key={milestone.id} className="flex items-center gap-2.5">
                            <button
                              onClick={() => toggleMilestone.mutate({ id: milestone.id, status: milestone.status === 'done' ? 'pending' : 'done' })}
                              className="grid size-4 place-items-center rounded border"
                              style={{ borderColor: milestone.status === 'done' ? 'var(--accent-emerald)' : 'var(--border-subtle)', background: milestone.status === 'done' ? 'var(--accent-emerald)' : 'transparent' }}
                              aria-label={`Toggle ${milestone.title}`}
                            >
                              {milestone.status === 'done' && <Icon name="check" className="size-2.5 text-white" />}
                            </button>
                            <span className="text-xs" style={{ textDecoration: milestone.status === 'done' ? 'line-through' : 'none' }}>{milestone.title}</span>
                          </li>
                        ))}
                      </ul>
                      <form onSubmit={(e) => { e.preventDefault(); if (milestoneTitle.trim()) addMilestone.mutate({ id: project.id, title: milestoneTitle }) }} className="flex gap-2">
                        <input value={milestoneTitle} onChange={(e) => setMilestoneTitle(e.target.value)} placeholder="Add milestone" className="flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none" style={{ background: 'var(--bg-elevated)' }} />
                        <button type="submit" className="rounded-lg px-2.5 py-1.5 text-xs font-bold" style={{ background: 'var(--bg-hover)' }}>Add</button>
                      </form>
                    </div>

                    <div>
                      <SectionTitle>Log</SectionTitle>
                      <ul className="mb-2 space-y-2">
                        {project.notes.map((note) => (
                          <li key={note.id} className="rounded-xl p-2.5 text-xs" style={{ background: 'var(--bg-elevated)' }}>
                            <Pill tone={note.kind === 'challenge' ? 'rose' : note.kind === 'solution' ? 'emerald' : 'neutral'}>{note.kind}</Pill>
                            <p className="mt-1.5" style={{ color: 'var(--text-secondary)' }}>{note.body}</p>
                          </li>
                        ))}
                      </ul>
                      <form onSubmit={(e) => { e.preventDefault(); if (noteBody.trim()) addNote.mutate({ id: project.id }) }} className="space-y-2">
                        <select value={noteKind} onChange={(e) => setNoteKind(e.target.value)} className="rounded-lg px-2 py-1 text-[11px] outline-none" style={{ background: 'var(--bg-elevated)' }}>
                          <option value="note">Note</option>
                          <option value="challenge">Challenge</option>
                          <option value="solution">Solution</option>
                        </select>
                        <textarea value={noteBody} onChange={(e) => setNoteBody(e.target.value)} rows={2} placeholder="What happened?" className="w-full resize-none rounded-lg px-2.5 py-1.5 text-xs outline-none" style={{ background: 'var(--bg-elevated)' }} />
                        <button type="submit" className="rounded-lg px-2.5 py-1.5 text-xs font-bold" style={{ background: 'var(--bg-hover)' }}>Add entry</button>
                      </form>
                    </div>

                    {project.repoUrl && (
                      <a href={project.repoUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: 'var(--accent-cyan)' }}>
                        Repository <Icon name="arrowRight" className="size-3" />
                      </a>
                    )}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
