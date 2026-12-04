import { aiIsLive, env } from '../config/env.js'
import {
  SUBJECT_LABELS,
  type Difficulty,
  type MentorMode,
  type Subject,
} from '../domain/constants.js'
import { logger } from '../lib/logger.js'

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface StreamMentorOptions {
  messages: ChatTurn[]
  mode: MentorMode
  subject: Subject
  difficulty: Difficulty
  signal?: AbortSignal
  onDelta: (chunk: string) => void
}

export interface StreamMentorResult {
  content: string
  provider: string
  model: string
  isDemo: boolean
  promptTokens?: number
  outputTokens?: number
  stopReason: string
}

const MODE_INSTRUCTIONS: Record<MentorMode, string> = {
  concept:
    'Teach the underlying theory rigorously from first principles. Include clear mental models, key equations in Markdown/LaTeX where helpful, invariants, and concrete examples.',
  build:
    'Provide practical step-by-step engineering guidance and clean, idiomatic production-grade code with edge-case handling.',
  debug:
    'Act as a principal debugging engineer. Identify the root cause, explain why the failure occurs, and propose a minimal verified fix with defensive guards.',
  interview:
    'Conduct a realistic technical interview. Ask sharp follow-ups, evaluate the user answer fairly for correctness and tradeoffs, and give structured feedback.',
  research:
    'Respond at a research-paper level: discuss formal definitions, mathematical models, seminal papers, assumptions, failure modes, and open questions.',
  quiz:
    'Generate a focused formative check (2–3 crisp questions or a mini-challenge) on the current topic with clear verification criteria, waiting for the user to answer before revealing full solutions unless requested.',
}

function buildSystemPrompt(mode: MentorMode, subject: Subject, difficulty: Difficulty): string {
  const subjectLabel = SUBJECT_LABELS[subject] ?? subject
  return [
    'You are Learnly AI Tech Mentor, a principal engineer and technical educator inside the Learnly 2.0 Developer OS.',
    `Subject domain: ${subjectLabel}. Target difficulty: ${difficulty}.`,
    `Active interaction mode (${mode.toUpperCase()}): ${MODE_INSTRUCTIONS[mode]}`,
    'Be accurate, concise, and never fabricate file contents, benchmark measurements, or repository inspections.',
    'Format responses in clean GitHub-Flavored Markdown with fenced language-tagged code blocks.',
  ].join('\n\n')
}

export function getAiStatus() {
  const defaultModel =
    env.AI_PROVIDER === 'anthropic'
      ? 'claude-sonnet-5-5'
      : env.AI_PROVIDER === 'openai'
        ? 'gpt-4o-mini'
        : env.AI_PROVIDER === 'openai-compatible'
          ? 'configured-model'
          : 'learnly-demo-v1'

  return {
    isLive: aiIsLive,
    provider: aiIsLive ? env.AI_PROVIDER : 'demo',
    model: aiIsLive ? env.AI_MODEL || defaultModel : 'learnly-demo-v1',
    maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS,
    requestsPerHour: env.AI_REQUESTS_PER_HOUR,
    setupHint: aiIsLive
      ? null
      : 'AI Mentor is running in Demo Mode. Set AI_PROVIDER (anthropic | openai | openai-compatible) and AI_API_KEY in .env on the server to enable live LLM mentorship.',
  }
}

function buildDemoReply(
  userPrompt: string,
  mode: MentorMode,
  subject: Subject,
  difficulty: Difficulty,
): string {
  const subjectLabel = SUBJECT_LABELS[subject] ?? subject
  const trimmed = userPrompt.trim().slice(0, 220)

  const header = `> **[Sample Demo Response — Live AI Not Configured]**\n> Subject: **${subjectLabel}** · Mode: **${mode.toUpperCase()}** · Level: **${difficulty}**\n> Set \`AI_PROVIDER\` and \`AI_API_KEY\` in \`.env\` to connect Anthropic, OpenAI, or an OpenAI-compatible model.\n\n`

  if (mode === 'debug') {
    return (
      header +
      `### Sample Root-Cause Checklist for "${trimmed}"\n\n` +
      `1. **Reproduce deterministically**: Isolate the failing state transition and inspect inputs at the boundary.\n` +
      `2. **Verify invariants**: Check nullability, async race conditions, and off-by-one bounds.\n\n` +
      '```ts\n// Guard boundary inputs before mutating state\nfunction safeExecute<T>(input: T | null): T {\n  if (input == null) throw new Error("Expected initialized input");\n  return input;\n}\n```\n\n' +
      `*Next step in live mode*: Paste your exact stack trace or snippet with a configured provider for line-by-line diagnosis.`
    )
  }

  if (mode === 'build') {
    return (
      header +
      `### Sample Implementation Blueprint (${subjectLabel})\n\n` +
      `For **"${trimmed}"**, structure the solution into clear layers:\n\n` +
      `- **Contract**: Validate inputs at the boundary with explicit types.\n` +
      `- **Core Engine**: Keep business logic pure and deterministic.\n` +
      `- **Verification**: Add unit tests for empty, boundary, and concurrent inputs.\n\n` +
      '```ts\nexport interface StepResult {\n  ok: boolean;\n  detail: string;\n}\n\nexport function runPrototype(topic: string): StepResult {\n  return { ok: true, detail: `Scaffolded ${topic} module` };\n}\n```'
    )
  }

  if (mode === 'interview') {
    return (
      header +
      `### Sample Technical Interview Prompt (${difficulty})\n\n` +
      `Let's explore **"${trimmed}"**:\n\n` +
      `1. What are the core invariants or asymptotic bottlenecks of this mechanism?\n` +
      `2. What happens under 100x load or partial hardware/network failure?\n` +
      `3. Which tradeoff would you choose between latency, memory footprint, and consistency?\n\n` +
      `*Reply with your reasoning to practice — connect a live AI provider in \`.env\` for dynamic grading.*`
    )
  }

  if (mode === 'quiz') {
    return (
      header +
      `### Sample Quick Check (${subjectLabel})\n\n` +
      `**Q1.** Regarding *"${trimmed}"*, which invariant must hold to preserve correctness under concurrency?\n` +
      `- A) Unsynchronized shared mutation\n` +
      `- B) Explicit ordering or atomic isolation\n` +
      `- C) Ignoring backpressure\n\n` +
      `**Q2.** Explain in 2 sentences how you would verify this behavior in a test suite.`
    )
  }

  if (mode === 'research') {
    return (
      header +
      `### Sample Research Perspective (${subjectLabel})\n\n` +
      `Investigating **"${trimmed}"** at the ${difficulty} level focuses on formal guarantees and empirical limits:\n\n` +
      `- **Formal Model**: Define the state space $\\mathcal{S}$, transition operator $T$, and convergence or safety criterion.\n` +
      `- **Key Tradeoff**: Compare theoretical bounds against hardware memory hierarchy and communication overhead.\n` +
      `- **Evaluation**: Measure tail latency ($p_{99}$), variance across seeds, or ablation sensitivity.`
    )
  }

  return (
    header +
    `### Conceptual Overview: ${trimmed}\n\n` +
    `In **${subjectLabel}** (${difficulty}), this topic connects three foundational layers:\n\n` +
    `1. **Abstraction Boundary**: What interface is exposed vs hidden from callers.\n` +
    `2. **Internal Mechanism**: How data structures, memory, or mathematical transforms execute step by step.\n` +
    `3. **Failure & Scaling Limits**: Where naive implementations break and how production systems mitigate them.\n\n` +
    '```text\nInput / Request -> Validation & State Lookup -> Core Transform -> Deterministic Output\n```\n\n' +
    `*Demo Mode Note*: Connect an API key in \`.env\` for deep tailored explanations and follow-up dialogue.`
  )
}

async function streamDemo(options: StreamMentorOptions): Promise<StreamMentorResult> {
  const lastUser = [...options.messages].reverse().find((m) => m.role === 'user')?.content ?? ''
  const full = buildDemoReply(lastUser, options.mode, options.subject, options.difficulty)
  const words = full.split(/(\s+)/)

  for (let i = 0; i < words.length; i += 3) {
    if (options.signal?.aborted) {
      return {
        content: words.slice(0, i).join(''),
        provider: 'demo',
        model: 'learnly-demo-v1',
        isDemo: true,
        stopReason: 'aborted',
      }
    }
    const chunk = words.slice(i, i + 3).join('')
    options.onDelta(chunk)
    await new Promise((resolve) => setTimeout(resolve, 18))
  }

  return {
    content: full,
    provider: 'demo',
    model: 'learnly-demo-v1',
    isDemo: true,
    stopReason: 'end_turn',
  }
}

async function streamOpenAiStyle(
  endpoint: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  options: StreamMentorOptions,
  providerName: string,
): Promise<StreamMentorResult> {
  const response = await fetch(endpoint, {
    method: 'POST',
    signal: options.signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      stream: true,
      max_tokens: env.AI_MAX_OUTPUT_TOKENS,
      messages: [
        { role: 'system', content: systemPrompt },
        ...options.messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
  })

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => 'Upstream error')
    throw new Error(`AI provider HTTP ${response.status}: ${errText.slice(0, 240)}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let content = ''
  let stopReason = 'stop'

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const payload = trimmed.slice(5).trim()
      if (payload === '[DONE]') continue
      try {
        const json = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>
        }
        const delta = json.choices?.[0]?.delta?.content
        if (delta) {
          content += delta
          options.onDelta(delta)
        }
        const reason = json.choices?.[0]?.finish_reason
        if (reason) stopReason = reason
      } catch {
        // Ignore partial SSE keepalive chunks
      }
    }
  }

  return { content, provider: providerName, model, isDemo: false, stopReason }
}

async function streamAnthropic(
  apiKey: string,
  model: string,
  systemPrompt: string,
  options: StreamMentorOptions,
): Promise<StreamMentorResult> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: options.signal,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      stream: true,
      max_tokens: env.AI_MAX_OUTPUT_TOKENS,
      system: systemPrompt,
      messages: options.messages.map((m) => ({ role: m.role, content: m.content })),
    }),
  })

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => 'Upstream error')
    throw new Error(`Anthropic HTTP ${response.status}: ${errText.slice(0, 240)}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let content = ''
  let promptTokens: number | undefined
  let outputTokens: number | undefined
  let stopReason = 'end_turn'

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const payload = trimmed.slice(5).trim()
      try {
        const event = JSON.parse(payload) as {
          type?: string
          delta?: { type?: string; text?: string; stop_reason?: string }
          message?: { usage?: { input_tokens?: number } }
          usage?: { output_tokens?: number }
        }
        if (event.type === 'message_start' && event.message?.usage?.input_tokens) {
          promptTokens = event.message.usage.input_tokens
        }
        if (event.type === 'content_block_delta' && event.delta?.text) {
          content += event.delta.text
          options.onDelta(event.delta.text)
        }
        if (event.type === 'message_delta') {
          if (event.delta?.stop_reason) stopReason = event.delta.stop_reason
          if (event.usage?.output_tokens) outputTokens = event.usage.output_tokens
        }
      } catch {
        // Ignore non-JSON lines
      }
    }
  }

  return {
    content,
    provider: 'anthropic',
    model,
    isDemo: false,
    promptTokens,
    outputTokens,
    stopReason,
  }
}

export async function streamMentorCompletion(
  options: StreamMentorOptions,
): Promise<StreamMentorResult> {
  const status = getAiStatus()
  if (!status.isLive || !env.AI_API_KEY) {
    return streamDemo(options)
  }

  const systemPrompt = buildSystemPrompt(options.mode, options.subject, options.difficulty)

  try {
    if (env.AI_PROVIDER === 'anthropic') {
      return await streamAnthropic(env.AI_API_KEY, status.model, systemPrompt, options)
    }

    const baseUrl =
      env.AI_PROVIDER === 'openai-compatible'
        ? (env.AI_BASE_URL || '').replace(/\/+$/, '')
        : 'https://api.openai.com/v1'

    if (!baseUrl) {
      throw new Error('AI_BASE_URL is required when AI_PROVIDER=openai-compatible')
    }

    return await streamOpenAiStyle(
      `${baseUrl}/chat/completions`,
      env.AI_API_KEY,
      status.model,
      systemPrompt,
      options,
      env.AI_PROVIDER,
    )
  } catch (err) {
    if (options.signal?.aborted) {
      return {
        content: '',
        provider: status.provider,
        model: status.model,
        isDemo: false,
        stopReason: 'aborted',
      }
    }
    logger.warn({ err, provider: env.AI_PROVIDER }, 'Live AI provider request failed')
    throw err
  }
}

export async function collectMentorReply(
  messages: ChatTurn[],
  mode: MentorMode,
  subject: Subject,
  difficulty: Difficulty,
): Promise<StreamMentorResult> {
  let combined = ''
  const result = await streamMentorCompletion({
    messages,
    mode,
    subject,
    difficulty,
    onDelta: (chunk) => {
      combined += chunk
    },
  })
  return { ...result, content: result.content || combined }
}
