import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { query, validate } from '../middleware/validate.js'
import { buildDashboardAndAnalytics } from '../services/analyticsService.js'

export const dashboardRouter = Router()

dashboardRouter.get(
  '/dashboard',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = await buildDashboardAndAnalytics(req.user!.id)
    res.json(data)
  }),
)

dashboardRouter.get(
  '/analytics',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = await buildDashboardAndAnalytics(req.user!.id)
    res.json(data)
  }),
)

const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
})

dashboardRouter.get(
  '/search',
  requireAuth,
  validate({ query: searchQuerySchema }),
  asyncHandler(async (req, res) => {
    const { q } = query(req, searchQuerySchema)
    const userId = req.user!.id

    const [courses, prompts, assessments, projects, discussions] = await Promise.all([
      prisma.course.findMany({
        where: {
          publishedAt: { not: null },
          OR: [{ title: { contains: q } }, { description: { contains: q } }, { track: { contains: q } }],
        },
        select: { id: true, slug: true, title: true, track: true, difficulty: true },
        take: 5,
      }),
      prisma.mentorPrompt.findMany({
        where: { OR: [{ question: { contains: q } }, { subject: { contains: q } }] },
        select: { id: true, question: true, subject: true, difficulty: true },
        take: 5,
      }),
      prisma.assessment.findMany({
        where: {
          publishedAt: { not: null },
          OR: [{ title: { contains: q } }, { topic: { contains: q } }],
        },
        select: { id: true, slug: true, title: true, topic: true, difficulty: true },
        take: 5,
      }),
      prisma.project.findMany({
        where: {
          OR: [{ userId }, { visibility: { in: ['network', 'public'] } }],
          AND: { OR: [{ title: { contains: q } }, { stack: { contains: q } }] },
        },
        select: { id: true, title: true, status: true, stack: true },
        take: 5,
      }),
      prisma.discussion.findMany({
        where: {
          status: { not: 'hidden' },
          OR: [{ title: { contains: q } }, { tags: { contains: q } }],
        },
        select: { id: true, title: true, category: true },
        take: 5,
      }),
    ])

    res.json({ courses, prompts, assessments, projects, discussions })
  }),
)
