export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
  })

  if (response.status === 204) {
    return undefined as T
  }

  const text = await response.text()
  let parsed: unknown = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = null
  }

  if (!response.ok) {
    const errObj = (parsed as { error?: { code?: string; message?: string; details?: unknown } })?.error
    throw new ApiError(
      response.status,
      errObj?.code ?? 'request_failed',
      errObj?.message ?? `Request failed (${response.status})`,
      errObj?.details,
    )
  }

  return parsed as T
}

export async function streamSsePost(
  path: string,
  body: unknown,
  options: {
    signal?: AbortSignal
    onDelta: (delta: string) => void
    onDone?: (payload: unknown) => void
    onErrorEvent?: (message: string, payload?: unknown) => void
  },
) {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    signal: options.signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => '')
    let message = `Stream failed (${response.status})`
    try {
      const json = JSON.parse(text) as { error?: { message?: string } }
      if (json.error?.message) message = json.error.message
    } catch {
      // ignore
    }
    throw new Error(message)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let currentEvent = 'message'

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const rawLine of lines) {
      const line = rawLine.replace(/\r$/, '')
      if (line === '') {
        currentEvent = 'message'
        continue
      }
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim()
        continue
      }
      if (line.startsWith('data:')) {
        const dataStr = line.slice(5).trim()
        try {
          const payload = JSON.parse(dataStr) as Record<string, unknown>
          if (currentEvent === 'delta' && typeof payload.delta === 'string') {
            options.onDelta(payload.delta)
          } else if (currentEvent === 'done') {
            options.onDone?.(payload)
          } else if (currentEvent === 'error') {
            options.onErrorEvent?.(String(payload.message ?? 'Provider error'), payload)
          }
        } catch {
          // ignore partial JSON
        }
      }
    }
  }
}
