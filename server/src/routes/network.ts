import { Router } from 'express'
import { z } from 'zod'
import { DISCUSSION_CATEGORIES } from '../domain/constants.js'
import { forbidden, notFound } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { body, params, query, validate } from '../middleware/validate.js'
import { recordAuditLog } from '../services/auditService.js'

export const networkRouter = Router()

const listQuery = z.object({
  category: z.string().optional(),
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(30).default(15),
})

networkRouter.get(
  '/discussions',
  requireAuth,
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const { category, q, page, pageSize } = query(req, listQuery)
    const where = {
      status: { not: 'hidden' },
      ...(category && category !== 'all' ? { category } : {}),
      ...(q
        ? { OR: [{ title: { contains: q } }, { body: { contains: q } }, { tags: { contains: q } }] }
        : {}),
    }

    const [total, discussions] = await Promise.all([
      prisma.discussion.count({ where }),
      prisma.discussion.findMany({
        where,
        include: {
          author: { select: { id: true, displayName: true, handle: true, role: true, avatarColor: true, headline: true } },
          _count: { select: { comments: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ])

    res.json({
      discussions,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    })
  }),
)

const createDiscSchema = z.object({
  title: z.string().trim().min(5).max(160),
  body: z.string().trim().min(10).max(8000),
  category: z.enum(DISCUSSION_CATEGORIES),
  tags: z.string().trim().max(160).default(''),
})

networkRouter.post(
  '/discussions',
  requireAuth,
  validate({ body: createDiscSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, createDiscSchema)
    const discussion = await prisma.discussion.create({
      data: {
        authorId: req.user!.id,
        title: input.title,
        body: input.body,
        category: input.category,
        tags: input.tags,
      },
      include: {
        author: { select: { id: true, displayName: true, handle: true, role: true, avatarColor: true, headline: true } },
        _count: { select: { comments: true } },
      },
    })
    res.status(201).json({ discussion })
  }),
)

const idParam = z.object({ id: z.string().min(1) })

networkRouter.get(
  '/discussions/:id',
  requireAuth,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const discussion = await prisma.discussion.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, displayName: true, handle: true, role: true, avatarColor: true, headline: true } },
        comments: {
          where: { status: 'visible' },
          include: {
            author: { select: { id: true, displayName: true, handle: true, role: true, avatarColor: true } },
          },
          orderBy: [{ isAccepted: 'desc' }, { createdAt: 'asc' }],
        },
        reactions: { where: { userId: req.user!.id } },
      },
    })
    if (!discussion || (discussion.status === 'hidden' && req.user!.role === 'student')) {
      throw notFound('Discussion not found.')
    }

    await prisma.discussion.update({ where: { id }, data: { viewCount: { increment: 1 } } })
    res.json({ discussion })
  }),
)

const commentBody = z.object({
  body: z.string().trim().min(2).max(4000),
  parentId: z.string().optional(),
})

networkRouter.post(
  '/discussions/:id/comments',
  requireAuth,
  validate({ params: idParam, body: commentBody }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const input = body(req, commentBody)
    const discussion = await prisma.discussion.findUnique({ where: { id } })
    if (!discussion || discussion.status === 'hidden') throw notFound('Discussion not found.')
    if (discussion.status === 'locked') throw forbidden('This discussion is locked.')

    const comment = await prisma.comment.create({
      data: {
        discussionId: id,
        authorId: req.user!.id,
        parentId: input.parentId ?? null,
        body: input.body,
      },
      include: {
        author: { select: { id: true, displayName: true, handle: true, role: true, avatarColor: true } },
      },
    })
    res.status(201).json({ comment })
  }),
)

const reactBody = z.object({
  kind: z.enum(['up', 'down', 'insightful']),
  discussionId: z.string().optional(),
  commentId: z.string().optional(),
})

networkRouter.post(
  '/react',
  requireAuth,
  validate({ body: reactBody }),
  asyncHandler(async (req, res) => {
    const input = body(req, reactBody)
    const userId = req.user!.id
    if (!input.discussionId && !input.commentId) {
      throw notFound('Target not specified.')
    }

    const delta = input.kind === 'down' ? -1 : 1

    if (input.discussionId) {
      const targetId = input.discussionId
      const existing = await prisma.reaction.findFirst({
        where: { userId, discussionId: targetId, commentId: null },
      })
      const updated = await prisma.$transaction(async (tx) => {
        if (existing) {
          await tx.reaction.delete({ where: { id: existing.id } })
          const prevDelta = existing.kind === 'down' ? -1 : 1
          return tx.discussion.update({
            where: { id: targetId },
            data: { score: { increment: -prevDelta } },
          })
        }
        await tx.reaction.create({
          data: { userId, discussionId: targetId, kind: input.kind },
        })
        return tx.discussion.update({
          where: { id: targetId },
          data: { score: { increment: delta } },
        })
      })
      return res.json({ score: updated.score, reacted: !existing })
    }

    const commentId = input.commentId!
    const existing = await prisma.reaction.findFirst({
      where: { userId, commentId, discussionId: null },
    })
    const updated = await prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.reaction.delete({ where: { id: existing.id } })
        const prevDelta = existing.kind === 'down' ? -1 : 1
        return tx.comment.update({
          where: { id: commentId },
          data: { score: { increment: -prevDelta } },
        })
      }
      await tx.reaction.create({
        data: { userId, commentId, kind: input.kind },
      })
      return tx.comment.update({
        where: { id: commentId },
        data: { score: { increment: delta } },
      })
    })
    res.json({ score: updated.score, reacted: !existing })
  }),
)

networkRouter.post(
  '/comments/:id/accept',
  requireAuth,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const comment = await prisma.comment.findUnique({
      where: { id },
      include: { discussion: true },
    })
    if (!comment) throw notFound('Comment not found.')
    const isAuthor = comment.discussion.authorId === req.user!.id
    const isMod = req.user!.role === 'mentor' || req.user!.role === 'admin'
    if (!isAuthor && !isMod) {
      throw forbidden('Only the thread author or a mentor can accept an answer.')
    }

    await prisma.$transaction([
      prisma.comment.update({ where: { id }, data: { isAccepted: !comment.isAccepted } }),
      prisma.discussion.update({
        where: { id: comment.discussionId },
        data: { status: !comment.isAccepted ? 'answered' : 'open' },
      }),
    ])
    res.json({ isAccepted: !comment.isAccepted })
  }),
)

const moderateBody = z.object({
  status: z.enum(['open', 'answered', 'locked', 'hidden']),
  reason: z.string().trim().max(300).optional(),
})

networkRouter.patch(
  '/discussions/:id/moderate',
  requireAuth,
  requireRole('mentor', 'admin'),
  validate({ params: idParam, body: moderateBody }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const { status, reason } = body(req, moderateBody)
    const discussion = await prisma.discussion.update({
      where: { id },
      data: { status },
    })
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'network.moderate_discussion',
      targetType: 'discussion',
      targetId: id,
      metadata: { status, reason },
      ip: req.ip,
    })
    res.json({ discussion })
  }),
)

const handleParam = z.object({ handle: z.string().min(1) })
networkRouter.get(
  '/users/:handle',
  requireAuth,
  validate({ params: handleParam }),
  asyncHandler(async (req, res) => {
    const { handle } = params(req, handleParam)
    const user = await prisma.user.findUnique({
      where: { handle },
      select: {
        id: true,
        displayName: true,
        handle: true,
        role: true,
        avatarColor: true,
        headline: true,
        bio: true,
        githubUrl: true,
        websiteUrl: true,
        createdAt: true,
        projects: {
          where: { visibility: { in: ['network', 'public'] } },
          select: { id: true, title: true, summary: true, stack: true, status: true },
        },
        _count: { select: { discussions: true, comments: true, quizAttempts: true } },
      },
    })
    if (!user) throw notFound('Developer profile not found.')
    res.json({ profile: user })
  }),
)
