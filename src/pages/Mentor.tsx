import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { apiFetch, streamSsePost } from '../lib/api'
import { DIFFICULTIES, MENTOR_MODES, SUBJECTS, SUBJECT_LABEL_MAP, formatRelativeDate } from '../lib/constants'
import { Icon } from '../components/Icons'
import { MarkdownView } from '../components/MarkdownView'
import { Card, EmptyState, ErrorState, Pill, Skeleton } from './_ui'

interface AiStatus {
  isLive: boolean
  provider: string
  model: string
  requestsPerHour: number
  setupHint: string | null
}

interface MentorMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  isDemo: boolean
  provider: string | null
  model: string | null
  rating: string | null
  errorMessage: string | null
  createdAt: string
}

interface Conversation {
  id: string
  title: string
  mode: string
  subject: string
  difficulty: string
  isDemo: boolean
  updatedAt: string
  messages: MentorMessage[]
}

interface PromptItem {
  id: string
  subject: string
  difficulty: string
  question: string
  bookmarked: boolean
}

export default function Mentor() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [mode, setMode] = useState('concept')
  const [subject, setSubject] = useState('computer-science')
  const [difficulty, setDifficulty] = useState('intermediate')
  const [streamText, setStreamText] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [streamError, setStreamError] = useState('')
  const [historySearch, setHistorySearch] = useState('')
  const [promptSubject, setPromptSubject] = useState('')
  const [promptDifficulty, setPromptDifficulty] = useState('')
  const [promptSearch, setPromptSearch] = useState('')
  const [showBookmarked, setShowBookmarked] = useState(false)
  const [showLibrary, setShowLibrary] = useState(true)
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const { data: status } = useQuery({
    queryKey: ['mentor', 'status'],
    queryFn: () => apiFetch<AiStatus>('/api/mentor/status'),
    staleTime: 120_000,
  })

  const { data: convList } = useQuery({
    queryKey: ['mentor', 'conversations', historySearch],
    queryFn: () =>
      apiFetch<{ conversations: Array<Conversation & { messages: Array<{ content: string }> }> }>(
        `/api/mentor/conversations${historySearch ? `?q=${encodeURIComponent(historySearch)}` : ''}`,
      ),
  })

  const { data: activeConv, error: convError } = useQuery({
    queryKey: ['mentor', 'conversation', activeId],
    queryFn: () => apiFetch<{ conversation: Conversation }>(`/api/mentor/conversations/${activeId}`),
    enabled: Boolean(activeId),
  })

  const promptQuery = useMemo(() => {
    const p = new URLSearchParams()
    if (promptSubject) p.set('subject', promptSubject)
    if (promptDifficulty) p.set('difficulty', promptDifficulty)
    if (promptSearch) p.set('q', promptSearch)
    if (showBookmarked) p.set('bookmarked', 'true')
    return p.toString()
  }, [promptSubject, promptDifficulty, promptSearch, showBookmarked])

  const { data: prompts, isLoading: promptsLoading } = useQuery({
    queryKey: ['mentor', 'prompts', promptQuery],
    queryFn: () => apiFetch<{ prompts: PromptItem[] }>(`/api/mentor/prompts?${promptQuery}`),
  })

  const createConversation = useMutation({
    mutationFn: (payload: { mode: string; subject: string; difficulty: string }) =>
      apiFetch<{ conversation: Conversation }>('/api/mentor/conversations', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setActiveId(res.conversation.id)
      void queryClient.invalidateQueries({ queryKey: ['mentor', 'conversations'] })
    },
  })

  const deleteConversation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/mentor/conversations/${id}`, { method: 'DELETE' }),
    onSuccess: (_r, id) => {
      if (activeId === id) setActiveId(null)
      void queryClient.invalidateQueries({ queryKey: ['mentor', 'conversations'] })
    },
  })

  const toggleBookmark = useMutation({
    mutationFn: (id: string) => apiFetch<{ bookmarked: boolean }>(`/api/mentor/prompts/${id}/bookmark`, { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['mentor', 'prompts'] }),
  })

  const rateMessage = useMutation({
    mutationFn: ({ id, rating }: { id: string; rating: 'up' | 'down' | null }) =>
      apiFetch(`/api/mentor/messages/${id}/feedback`, { method: 'POST', body: JSON.stringify({ rating }) }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['mentor', 'conversation', activeId] }),
  })

  // A question handed over from the Command Palette or question bank.
  useEffect(() => {
    const prefill = searchParams.get('q')
    if (prefill) {
      setDraft(prefill)
      searchParams.delete('q')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    if (activeConv?.conversation) {
      setMode(activeConv.conversation.mode)
      setSubject(activeConv.conversation.subject)
      setDifficulty(activeConv.conversation.difficulty)
    }
  }, [activeConv?.conversation])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [activeConv?.conversation.messages.length, streamText])

  const send = async (content: string, regenerate = false) => {
    if (streaming) return
    const text = content.trim()
    if (!text && !regenerate) return

    let conversationId = activeId
    if (!conversationId) {
      const created = await createConversation.mutateAsync({ mode, subject, difficulty })
      conversationId = created.conversation.id
    }

    setStreaming(true)
    setStreamError('')
    setStreamText('')
    if (!regenerate) setDraft('')

    const controller = new AbortController()
    abortRef.current = controller

    try {
      await streamSsePost(
        `/api/mentor/conversations/${conversationId}/messages`,
        { content: regenerate ? undefined : text, mode, subject, difficulty, regenerate },
        {
          signal: controller.signal,
          onDelta: (delta) => setStreamText((prev) => prev + delta),
          onErrorEvent: (message) => setStreamError(message),
        },
      )
    } catch (err) {
      if (!controller.signal.aborted) {
        setStreamError(err instanceof Error ? err.message : 'The mentor stream failed.')
      }
    } finally {
      setStreaming(false)
      abortRef.current = null
      setStreamText('')
      await queryClient.invalidateQueries({ queryKey: ['mentor', 'conversation', conversationId] })
      void queryClient.invalidateQueries({ queryKey: ['mentor', 'conversations'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    }
  }

  const messages = activeConv?.conversation.messages ?? []
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant')

  return (
    <div className="space-y-5">
      {status && !status.isLive && (
        <div
          className="flex flex-col gap-2 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: 'rgba(245,158,11,0.3)', background: 'rgba(245,158,11,0.08)' }}
        >
          <div className="flex items-start gap-2.5">
            <Icon name="shield" className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--accent-amber)' }} />
            <div>
              <p className="text-sm font-bold" style={{ color: 'var(--accent-amber)' }}>
                Demo mode — these are sample transcripts, not live model output
              </p>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {status.setupHint}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[260px_1fr]">
        {/* Conversation history */}
        <aside className="space-y-3">
          <button
            onClick={() => {
              setActiveId(null)
              setDraft('')
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white"
            style={{ background: 'var(--accent-violet)' }}
          >
            <Icon name="plus" className="size-4" /> New conversation
          </button>

          <div className="relative">
            <Icon
              name="search"
              className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search conversations"
              className="surface-card w-full rounded-xl py-2 pl-9 pr-3 text-xs outline-none"
            />
          </div>

          <div className="space-y-1.5">
            {(convList?.conversations ?? []).map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center gap-2 rounded-xl px-3 py-2.5 transition ${
                  activeId === conv.id ? 'surface-card' : 'hover:bg-[var(--bg-hover)]'
                }`}
              >
                <button onClick={() => setActiveId(conv.id)} className="min-w-0 flex-1 text-left">
                  <p className="truncate text-xs font-semibold">{conv.title}</p>
                  <p className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {SUBJECT_LABEL_MAP[conv.subject] ?? conv.subject} · {formatRelativeDate(conv.updatedAt)}
                  </p>
                </button>
                <button
                  onClick={() => deleteConversation.mutate(conv.id)}
                  className="opacity-0 transition group-hover:opacity-100"
                  aria-label={`Delete ${conv.title}`}
                >
                  <Icon name="close" className="size-3.5" style={{ color: 'var(--text-muted)' }} />
                </button>
              </div>
            ))}
            {convList && convList.conversations.length === 0 && (
              <p className="px-3 py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                No conversations yet.
              </p>
            )}
          </div>
        </aside>

        {/* Conversation */}
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center gap-2">
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="rounded-lg px-2.5 py-1.5 text-xs font-bold outline-none"
              style={{ background: 'var(--bg-elevated)', color: 'var(--accent-violet)' }}
            >
              {MENTOR_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
              style={{ background: 'var(--bg-elevated)' }}
            >
              {SUBJECTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
              style={{ background: 'var(--bg-elevated)' }}
            >
              {DIFFICULTIES.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
            {status && (
              <span className="ml-auto text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {status.isLive ? `${status.provider} · ${status.model}` : 'demo transcripts'}
              </span>
            )}
          </Card>

          <Card padded={false} className="flex h-[min(62vh,640px)] flex-col">
            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5">
              {convError && <ErrorState message="That conversation could not be loaded." />}

              {!activeId && messages.length === 0 && !streaming && (
                <EmptyState
                  icon="mentor"
                  title="Ask a technical question"
                  body="Pick a mode and subject above, then type a question — or choose one from the library below."
                />
              )}

              {messages.map((message) => (
                <div key={message.id} className={message.role === 'user' ? 'flex justify-end' : ''}>
                  <div className={message.role === 'user' ? 'max-w-[80%]' : 'w-full'}>
                    {message.role === 'user' ? (
                      <div
                        className="rounded-2xl rounded-br-sm px-4 py-2.5 text-sm"
                        style={{ background: 'var(--accent-violet)', color: '#fff' }}
                      >
                        {message.content}
                      </div>
                    ) : (
                      <div>
                        <div className="mb-1.5 flex items-center gap-2">
                          <Icon name="mentor" className="size-3.5" style={{ color: 'var(--accent-cyan)' }} />
                          <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                            Mentor
                          </span>
                          {message.isDemo && <Pill tone="amber">sample</Pill>}
                          {message.errorMessage && <Pill tone="rose">error</Pill>}
                        </div>
                        <div className="prose-learnly">
                          <MarkdownView content={message.content} />
                        </div>
                        <div className="mt-2 flex items-center gap-1.5">
                          <button
                            onClick={() => rateMessage.mutate({ id: message.id, rating: message.rating === 'up' ? null : 'up' })}
                            className="rounded-lg p-1.5 transition hover:bg-[var(--bg-hover)]"
                            style={{ color: message.rating === 'up' ? 'var(--accent-emerald)' : 'var(--text-muted)' }}
                            aria-label="Helpful"
                          >
                            <Icon name="thumbsUp" className="size-3.5" />
                          </button>
                          <button
                            onClick={() => rateMessage.mutate({ id: message.id, rating: message.rating === 'down' ? null : 'down' })}
                            className="rounded-lg p-1.5 transition hover:bg-[var(--bg-hover)]"
                            style={{ color: message.rating === 'down' ? 'var(--accent-rose)' : 'var(--text-muted)' }}
                            aria-label="Not helpful"
                          >
                            <Icon name="thumbsDown" className="size-3.5" />
                          </button>
                          {message.id === lastAssistant?.id && !streaming && (
                            <button
                              onClick={() => void send('', true)}
                              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition hover:bg-[var(--bg-hover)]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <Icon name="refresh" className="size-3" /> Regenerate
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {streaming && (
                <div>
                  <div className="mb-1.5 flex items-center gap-2">
                    <Icon name="mentor" className="size-3.5" style={{ color: 'var(--accent-cyan)' }} />
                    <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Mentor is writing
                    </span>
                  </div>
                  <div className="prose-learnly">
                    <MarkdownView content={streamText || '…'} />
                  </div>
                </div>
              )}

              {streamError && <ErrorState message={streamError} />}
            </div>

            <div className="border-t p-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void send(draft)
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      void send(draft)
                    }
                  }}
                  rows={2}
                  placeholder="Ask about algorithms, systems, maths, security…  (Enter to send, Shift+Enter for a new line)"
                  className="flex-1 resize-none rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  style={{ background: 'var(--bg-elevated)' }}
                />
                {streaming ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="flex size-10 items-center justify-center rounded-xl"
                    style={{ background: 'var(--accent-rose)', color: '#fff' }}
                    aria-label="Stop generating"
                  >
                    <Icon name="stop" className="size-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="flex size-10 items-center justify-center rounded-xl disabled:opacity-40"
                    style={{ background: 'var(--accent-violet)', color: '#fff' }}
                    aria-label="Send"
                  >
                    <Icon name="send" className="size-4" />
                  </button>
                )}
              </form>
            </div>
          </Card>

          {/* Question library */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-[0.1em]" style={{ color: 'var(--text-secondary)' }}>
                Question library
              </h2>
              <button onClick={() => setShowLibrary((v) => !v)} className="text-xs font-bold" style={{ color: 'var(--accent-cyan)' }}>
                {showLibrary ? 'Hide' : 'Show'}
              </button>
            </div>

            {showLibrary && (
              <>
                <div className="mb-4 flex flex-wrap gap-2">
                  <input
                    value={promptSearch}
                    onChange={(e) => setPromptSearch(e.target.value)}
                    placeholder="Search questions"
                    className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ background: 'var(--bg-elevated)' }}
                  />
                  <select
                    value={promptSubject}
                    onChange={(e) => setPromptSubject(e.target.value)}
                    className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <option value="">All subjects</option>
                    {SUBJECTS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.value}
                      onClick={() => setPromptDifficulty(promptDifficulty === d.value ? '' : d.value)}
                      className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition"
                      style={{
                        background: promptDifficulty === d.value ? 'var(--accent-violet)' : 'var(--bg-elevated)',
                        color: promptDifficulty === d.value ? '#fff' : 'var(--text-secondary)',
                      }}
                    >
                      {d.label}
                    </button>
                  ))}
                  <button
                    onClick={() => setShowBookmarked((v) => !v)}
                    className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition"
                    style={{
                      background: showBookmarked ? 'var(--accent-cyan)' : 'var(--bg-elevated)',
                      color: showBookmarked ? '#06121b' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon name="bookmark" className="size-3" /> Saved
                  </button>
                </div>

                {promptsLoading ? (
                  <div className="space-y-2">
                    {[0, 1, 2].map((i) => (
                      <Skeleton key={i} className="h-10" />
                    ))}
                  </div>
                ) : (prompts?.prompts.length ?? 0) === 0 ? (
                  <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    No questions match those filters.
                  </p>
                ) : (
                  <ul className="grid gap-2 md:grid-cols-2">
                    {prompts?.prompts.map((prompt) => (
                      <li
                        key={prompt.id}
                        className="group flex items-start gap-2 rounded-xl px-3 py-2.5 transition hover:bg-[var(--bg-hover)]"
                        style={{ background: 'var(--bg-elevated)' }}
                      >
                        <button
                          onClick={() => {
                            setSubject(prompt.subject)
                            setDifficulty(prompt.difficulty)
                            setDraft(prompt.question)
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="text-xs font-semibold leading-snug">{prompt.question}</p>
                          <p className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {SUBJECT_LABEL_MAP[prompt.subject] ?? prompt.subject} · {prompt.difficulty}
                          </p>
                        </button>
                        <button
                          onClick={() => toggleBookmark.mutate(prompt.id)}
                          aria-label={prompt.bookmarked ? 'Remove bookmark' : 'Bookmark question'}
                          style={{ color: prompt.bookmarked ? 'var(--accent-cyan)' : 'var(--text-muted)' }}
                        >
                          <Icon name="bookmark" className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
