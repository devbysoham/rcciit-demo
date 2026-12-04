import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../lib/api'
import { formatRelativeDate, initialsOf } from '../lib/constants'
import { Icon } from '../components/Icons'
import { Card, EmptyState, ErrorState, PageHeader, Pill, SectionTitle, Skeleton } from './_ui'

const CATEGORIES = ['all', 'help', 'showcase', 'career', 'theory', 'tooling']

interface Author { id: string; displayName: string; handle: string; role: string; avatarColor: string; headline: string | null }
interface Discussion {
  id: string
  title: string
  body: string
  category: string
  tags: string
  status: string
  score: number
  createdAt: string
  author: Author
  _count: { comments: number }
}
interface Comment { id: string; body: string; score: number; isAccepted: boolean; createdAt: string; author: Author }

export default function Network() {
  const queryClient = useQueryClient()
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [composing, setComposing] = useState(false)
  const [form, setForm] = useState({ title: '', body: '', category: 'help', tags: '' })
  const [reply, setReply] = useState('')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['network', category, search],
    queryFn: () => {
      const p = new URLSearchParams({ category })
      if (search) p.set('q', search)
      return apiFetch<{ discussions: Discussion[]; pagination: { total: number } }>(`/api/network/discussions?${p}`)
    },
  })

  const { data: thread } = useQuery({
    queryKey: ['network', 'discussion', openId],
    queryFn: () => apiFetch<{ discussion: Discussion & { comments: Comment[] } }>(`/api/network/discussions/${openId}`),
    enabled: Boolean(openId),
  })

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['network'] })

  const createDiscussion = useMutation({
    mutationFn: () => apiFetch('/api/network/discussions', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => { setComposing(false); setForm({ title: '', body: '', category: 'help', tags: '' }); invalidate() },
  })

  const addComment = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/network/discussions/${id}/comments`, { method: 'POST', body: JSON.stringify({ body: reply }) }),
    onSuccess: () => { setReply(''); invalidate() },
  })

  const react = useMutation({
    mutationFn: (payload: { discussionId?: string; commentId?: string; kind: string }) =>
      apiFetch('/api/network/react', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: invalidate,
  })

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (error || !data) return <ErrorState message="Could not load discussions." onRetry={() => void refetch()} />

  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Developer Network"
        description="Technical questions and answers. Posting and moderation are authorised on the server."
        actions={
          <button onClick={() => setComposing((v) => !v)} className="flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white" style={{ background: 'var(--accent-violet)' }}>
            <Icon name="plus" className="size-3.5" /> Ask
          </button>
        }
      />

      {composing && (
        <Card className="mb-5">
          <form onSubmit={(e) => { e.preventDefault(); createDiscussion.mutate() }} className="space-y-3">
            <input required minLength={5} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Title (at least 5 characters)" className="w-full rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }} />
            <textarea required minLength={10} rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Describe the problem, what you tried, and what you expected." className="w-full resize-none rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }} />
            <div className="flex flex-wrap gap-2">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }}>
                {CATEGORIES.filter((c) => c !== 'all').map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="tags, comma, separated" className="flex-1 rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--bg-elevated)' }} />
            </div>
            <button type="submit" disabled={createDiscussion.isPending} className="rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50" style={{ background: 'var(--accent-violet)' }}>
              {createDiscussion.isPending ? 'Posting…' : 'Post question'}
            </button>
            {createDiscussion.error && <p className="text-xs" style={{ color: 'var(--accent-rose)' }}>{createDiscussion.error instanceof Error ? createDiscussion.error.message : 'Failed.'}</p>}
          </form>
        </Card>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {CATEGORIES.map((c) => (
          <button key={c} onClick={() => setCategory(c)} className="rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition" style={{ background: category === c ? 'var(--accent-violet)' : 'var(--bg-elevated)', color: category === c ? '#fff' : 'var(--text-secondary)' }}>
            {c}
          </button>
        ))}
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search discussions" className="ml-auto rounded-lg px-3 py-1.5 text-xs outline-none" style={{ background: 'var(--bg-elevated)' }} />
      </div>

      {data.discussions.length === 0 ? (
        <EmptyState icon="network" title="No discussions yet" body="Be the first to ask a technical question here." />
      ) : (
        <div className="space-y-3">
          {data.discussions.map((discussion) => (
            <Card key={discussion.id}>
              <div className="flex gap-3.5">
                <div className="grid size-9 shrink-0 place-items-center rounded-xl text-xs font-bold text-white" style={{ background: discussion.author.avatarColor }}>
                  {initialsOf(discussion.author.displayName)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">{discussion.title}</h3>
                    <Pill tone="cyan">{discussion.category}</Pill>
                    {discussion.status === 'answered' && <Pill tone="emerald">answered</Pill>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm" style={{ color: 'var(--text-secondary)' }}>{discussion.body}</p>
                  <div className="mt-2.5 flex items-center gap-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    <span>{discussion.author.displayName}</span>
                    <span>{formatRelativeDate(discussion.createdAt)}</span>
                    <button onClick={() => react.mutate({ discussionId: discussion.id, kind: 'up' })} className="flex items-center gap-1 font-bold">
                      <Icon name="thumbsUp" className="size-3" /> {discussion.score}
                    </button>
                    <button onClick={() => setOpenId(openId === discussion.id ? null : discussion.id)} className="font-bold" style={{ color: 'var(--accent-cyan)' }}>
                      {discussion._count.comments} replies
                    </button>
                  </div>

                  {openId === discussion.id && thread && (
                    <div className="mt-4 space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
                      <SectionTitle>Replies</SectionTitle>
                      {thread.discussion.comments.length === 0 && (
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>No replies yet.</p>
                      )}
                      {thread.discussion.comments.map((comment) => (
                        <div key={comment.id} className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)' }}>
                          <div className="mb-1 flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>{comment.author.displayName}</span>
                            <span>{formatRelativeDate(comment.createdAt)}</span>
                            {comment.isAccepted && <Pill tone="emerald">accepted</Pill>}
                          </div>
                          <p className="text-sm">{comment.body}</p>
                        </div>
                      ))}
                      <form onSubmit={(e) => { e.preventDefault(); if (reply.trim()) addComment.mutate(discussion.id) }} className="flex gap-2">
                        <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply" className="flex-1 rounded-lg px-3 py-2 text-xs outline-none" style={{ background: 'var(--bg-elevated)' }} />
                        <button type="submit" className="rounded-lg px-3 py-2 text-xs font-bold text-white" style={{ background: 'var(--accent-violet)' }}>Reply</button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
