import { Router } from 'express'
import { z } from 'zod'
import { notFound } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { body, params, validate } from '../middleware/validate.js'
import { recordActivity } from '../services/auditService.js'

export const calendarRouter = Router()

calendarRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user!.id
    const [missions, projectMilestones, recentSessions] = await Promise.all([
      prisma.studyMission.findMany({
        where: { userId },
        orderBy: { scheduledFor: 'asc' },
      }),
      prisma.projectMilestone.findMany({
        where: { project: { userId }, dueAt: { not: null } },
        include: { project: { select: { title: true, id: true } } },
        orderBy: { dueAt: 'asc' },
      }),
      prisma.activityEvent.findMany({
        where: { userId },
        orderBy: { occurredAt: 'desc' },
        take: 12,
      }),
    ])
    res.json({ missions, projectMilestones, recentSessions })
  }),
)

const createMissionSchema = z.object({
  title: z.string().trim().min(2).max(140),
  kind: z.enum(['study', 'practice', 'project', 'review']).default('study'),
  scheduledFor: z.string().datetime(),
  durationMin: z.coerce.number().int().min(10).max(480).default(45),
  notes: z.string().trim().max(400).optional(),
})

calendarRouter.post(
  '/missions',
  requireAuth,
  validate({ body: createMissionSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, createMissionSchema)
    const mission = await prisma.studyMission.create({
      data: {
        userId: req.user!.id,
        title: input.title,
        kind: input.kind,
        scheduledFor: new Date(input.scheduledFor),
        durationMin: input.durationMin,
        notes: input.notes ?? null,
      },
    })
    res.status(201).json({ mission })
  }),
)

const idParam = z.object({ id: z.string().min(1) })
const patchMissionSchema = z.object({
  status: z.enum(['scheduled', 'completed', 'skipped']).optional(),
  title: z.string().trim().min(2).max(140).optional(),
  scheduledFor: z.string().datetime().optional(),
  durationMin: z.coerce.number().int().min(10).max(480).optional(),
})

calendarRouter.patch(
  '/missions/:id',
  requireAuth,
  validate({ params: idParam, body: patchMissionSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const data = body(req, patchMissionSchema)
    const existing = await prisma.studyMission.findUnique({ where: { id } })
    if (!existing || existing.userId !== req.user!.id) throw notFound('Mission not found.')

    const wasCompleted = existing.status === 'completed'
    const mission = await prisma.studyMission.update({
      where: { id },
      data: {
        ...data,
        ...(data.scheduledFor ? { scheduledFor: new Date(data.scheduledFor) } : {}),
        ...(data.status === 'completed'
          ? { completedAt: existing.completedAt ?? new Date() }
          : data.status
            ? { completedAt: null }
            : {}),
      },
    })

    if (!wasCompleted && data.status === 'completed') {
      await recordActivity({
        userId: req.user!.id,
        kind: 'study_session',
        title: `Completed mission: ${mission.title}`,
        detail: `${mission.durationMin}m ${mission.kind}`,
        targetType: 'mission',
        targetId: mission.id,
        minutes: mission.durationMin,
      })
    }

    res.json({ mission })
  }),
)

calendarRouter.delete(
  '/missions/:id',
  requireAuth,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const existing = await prisma.studyMission.findUnique({ where: { id } })
    if (!existing || existing.userId !== req.user!.id) throw notFound('Mission not found.')
    await prisma.studyMission.delete({ where: { id } })
    res.json({ ok: true })
  }),
)

const logSessionSchema = z.object({
  title: z.string().trim().min(2).max(120),
  minutes: z.coerce.number().int().min(5).max(360),
  detail: z.string().trim().max(240).optional(),
})

calendarRouter.post(
  '/sessions',
  requireAuth,
  validate({ body: logSessionSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, logSessionSchema)
    const event = await recordActivity({
      userId: req.user!.id,
      kind: 'study_session',
      title: input.title,
      detail: input.detail ?? 'Focused study block',
      minutes: input.minutes,
    })
    res.status(201).json({ event })
  }),
)
