import { Router } from 'express'
import { z } from 'zod'
import {
  DIFFICULTIES,
  MENTOR_MODES,
  SUBJECTS,
  type Difficulty,
  type MentorMode,
  type Subject,
} from '../domain/constants.js'
import { badRequest, notFound } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { aiLimiter } from '../middleware/rateLimit.js'
import { body, params, query, validate } from '../middleware/validate.js'
import { getAiStatus, streamMentorCompletion } from '../services/aiProvider.js'
import { recordActivity } from '../services/auditService.js'

export const mentorRouter = Router()

mentorRouter.get('/status', requireAuth, (_req, res) => {
  res.json(getAiStatus())
})

const promptQuerySchema = z.object({
  subject: z.string().optional(),
  difficulty: z.string().optional(),
  q: z.string().trim().optional(),
  bookmarked: z.enum(['true', 'false']).optional(),
})

mentorRouter.get(
  '/prompts',
  requireAuth,
  validate({ query: promptQuerySchema }),
  asyncHandler(async (req, res) => {
    const { subject, difficulty, q, bookmarked } = query(req, promptQuerySchema)
    const userId = req.user!.id

    const [prompts, bookmarks] = await Promise.all([
      prisma.mentorPrompt.findMany({
        where: {
          ...(subject && subject !== 'all' ? { subject } : {}),
          ...(difficulty && difficulty !== 'all' ? { difficulty } : {}),
          ...(q ? { OR: [{ question: { contains: q } }, { rationale: { contains: q } }] } : {}),
        },
        orderBy: { position: 'asc' },
      }),
      prisma.promptBookmark.findMany({ where: { userId } }),
    ])

    const bookmarkedIds = new Set(bookmarks.map((b) => b.promptId))
    let result = prompts.map((p) => ({ ...p, bookmarked: bookmarkedIds.has(p.id) }))
    if (bookmarked === 'true') {
      result = result.filter((p) => p.bookmarked)
    }

    res.json({ prompts: result })
  }),
)

const idParams = z.object({ id: z.string().min(1) })

mentorRouter.post(
  '/prompts/:id/bookmark',
  requireAuth,
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParams)
    const userId = req.user!.id
    const prompt = await prisma.mentorPrompt.findUnique({ where: { id } })
    if (!prompt) throw notFound('Prompt not found.')

    const existing = await prisma.promptBookmark.findUnique({
      where: { userId_promptId: { userId, promptId: id } },
    })
    if (existing) {
      await prisma.promptBookmark.delete({ where: { id: existing.id } })
      return res.json({ bookmarked: false })
    }
    await prisma.promptBookmark.create({ data: { userId, promptId: id } })
    res.json({ bookmarked: true })
  }),
)

const convQuery = z.object({ q: z.string().trim().optional() })

mentorRouter.get(
  '/conversations',
  requireAuth,
  validate({ query: convQuery }),
  asyncHandler(async (req, res) => {
    const { q } = query(req, convQuery)
    const conversations = await prisma.aiConversation.findMany({
      where: {
        userId: req.user!.id,
        archivedAt: null,
        ...(q ? { title: { contains: q } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true, role: true, isDemo: true },
        },
      },
    })
    res.json({ conversations })
  }),
)

const createConvSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  mode: z.enum(MENTOR_MODES).default('concept'),
  subject: z.enum(SUBJECTS).default('computer-science'),
  difficulty: z.enum(DIFFICULTIES).default('intermediate'),
})

mentorRouter.post(
  '/conversations',
  requireAuth,
  validate({ body: createConvSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, createConvSchema)
    const status = getAiStatus()
    const conversation = await prisma.aiConversation.create({
      data: {
        userId: req.user!.id,
        title: input.title ?? 'New technical session',
        mode: input.mode,
        subject: input.subject,
        difficulty: input.difficulty,
        provider: status.provider,
        model: status.model,
        isDemo: !status.isLive,
      },
      include: { messages: true },
    })
    res.status(201).json({ conversation })
  }),
)

mentorRouter.get(
  '/conversations/:id',
  requireAuth,
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParams)
    const conversation = await prisma.aiConversation.findUnique({
      where: { id },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    })
    if (!conversation || conversation.userId !== req.user!.id) {
      throw notFound('Conversation not found.')
    }
    res.json({ conversation })
  }),
)

mentorRouter.delete(
  '/conversations/:id',
  requireAuth,
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParams)
    const conversation = await prisma.aiConversation.findUnique({ where: { id } })
    if (!conversation || conversation.userId !== req.user!.id) {
      throw notFound('Conversation not found.')
    }
    await prisma.aiConversation.delete({ where: { id } })
    res.json({ ok: true })
  }),
)

const sendMessageSchema = z.object({
  content: z.string().trim().min(1).max(8000).optional(),
  mode: z.enum(MENTOR_MODES).optional(),
  subject: z.enum(SUBJECTS).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  regenerate: z.boolean().optional(),
})

mentorRouter.post(
  '/conversations/:id/messages',
  requireAuth,
  aiLimiter,
  validate({ params: idParams, body: sendMessageSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParams)
    const input = body(req, sendMessageSchema)
    const userId = req.user!.id

    const conversation = await prisma.aiConversation.findUnique({
      where: { id },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    })
    if (!conversation || conversation.userId !== userId) {
      throw notFound('Conversation not found.')
    }

    const mode = (input.mode ?? conversation.mode) as MentorMode
    const subject = (input.subject ?? conversation.subject) as Subject
    const difficulty = (input.difficulty ?? conversation.difficulty) as Difficulty

    let history = conversation.messages

    if (input.regenerate) {
      const last = history[history.length - 1]
      if (last && last.role === 'assistant') {
        await prisma.aiMessage.delete({ where: { id: last.id } })
        history = history.slice(0, -1)
      }
      if (!history.some((m) => m.role === 'user')) {
        throw badRequest('Nothing to regenerate yet.')
      }
    } else {
      if (!input.content) {
        throw badRequest('Message content is required.')
      }
      const userMsg = await prisma.aiMessage.create({
        data: {
          conversationId: id,
          role: 'user',
          content: input.content,
          isDemo: false,
        },
      })
      history = [...history, userMsg]

      if (conversation.messages.length === 0) {
        const autoTitle = input.content.replace(/\s+/g, ' ').slice(0, 60)
        await prisma.aiConversation.update({
          where: { id },
          data: { title: autoTitle, mode, subject, difficulty },
        })
        await recordActivity({
          userId,
          kind: 'conversation_started',
          title: `Asked AI Mentor: ${autoTitle}`,
          detail: `${subject} · ${mode}`,
          targetType: 'conversation',
          targetId: id,
          minutes: 10,
        })
      } else {
        await prisma.aiConversation.update({
          where: { id },
          data: { mode, subject, difficulty },
        })
      }
    }

    // Set up SSE stream
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.setHeader('Connection', 'keep-alive')
    res.flushHeaders?.()

    const writeEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    }

    const controller = new AbortController()
    req.on('close', () => controller.abort())

    const startedAt = Date.now()
    try {
      const result = await streamMentorCompletion({
        messages: history
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .slice(-16)
          .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
        mode,
        subject,
        difficulty,
        signal: controller.signal,
        onDelta: (delta) => {
          writeEvent('delta', { delta })
        },
      })

      const assistantMsg = await prisma.aiMessage.create({
        data: {
          conversationId: id,
          role: 'assistant',
          content: result.content || '[Generation stopped before output]',
          isDemo: result.isDemo,
          provider: result.provider,
          model: result.model,
          promptTokens: result.promptTokens ?? null,
          outputTokens: result.outputTokens ?? null,
          latencyMs: Date.now() - startedAt,
          stopReason: result.stopReason,
        },
      })

      await prisma.aiConversation.update({
        where: { id },
        data: {
          provider: result.provider,
          model: result.model,
          isDemo: result.isDemo,
        },
      })

      writeEvent('done', { message: assistantMsg })
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : 'AI provider error'
      const savedError = await prisma.aiMessage.create({
        data: {
          conversationId: id,
          role: 'assistant',
          content: `**Provider Error:** ${errMessage}`,
          isDemo: false,
          errorMessage: errMessage,
          stopReason: 'error',
        },
      })
      writeEvent('error', { message: errMessage, assistantMessage: savedError })
    } finally {
      res.end()
    }
  }),
)

const feedbackSchema = z.object({ rating: z.enum(['up', 'down']).nullable() })

mentorRouter.post(
  '/messages/:id/feedback',
  requireAuth,
  validate({ params: idParams, body: feedbackSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParams)
    const { rating } = body(req, feedbackSchema)
    const msg = await prisma.aiMessage.findUnique({
      where: { id },
      include: { conversation: { select: { userId: true } } },
    })
    if (!msg || msg.conversation.userId !== req.user!.id) {
      throw notFound('Message not found.')
    }
    const updated = await prisma.aiMessage.update({
      where: { id },
      data: { rating },
    })
    res.json({ message: updated })
  }),
)
