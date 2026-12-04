import { Router } from 'express'
import { z } from 'zod'
import { notFound } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { body, params, validate } from '../middleware/validate.js'

export const roadmapsRouter = Router()

const createGoalSchema = z.object({
  title: z.string().trim().min(3).max(120),
  careerTrack: z.string().trim().min(2).max(100),
  targetStack: z.string().trim().max(300).default(''),
  weeklyHours: z.coerce.number().int().min(1).max(80).default(8),
  preference: z.enum(['theory', 'balanced', 'hands_on']).default('balanced'),
  targetDate: z.string().datetime().optional().nullable(),
})

const updateGoalSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  weeklyHours: z.coerce.number().int().min(1).max(80).optional(),
  preference: z.enum(['theory', 'balanced', 'hands_on']).optional(),
  targetStack: z.string().trim().max(300).optional(),
  status: z.enum(['active', 'achieved', 'archived']).optional(),
})

const milestoneStatusSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'done']),
  title: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().max(400).optional(),
})

const addMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(400).optional(),
  stage: z.coerce.number().int().min(1).max(5).default(1),
})

roadmapsRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const goals = await prisma.learningGoal.findMany({
      where: { userId: req.user!.id },
      include: { milestones: { orderBy: [{ stage: 'asc' }, { position: 'asc' }] } },
      orderBy: { updatedAt: 'desc' },
    })
    res.json({ goals })
  }),
)

roadmapsRouter.post(
  '/',
  requireAuth,
  validate({ body: createGoalSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, createGoalSchema)
    const userId = req.user!.id

    // Build adaptive stages from actual user progress, courses, and assessments
    const [courses, assessments, attempts, skillAssessments] = await Promise.all([
      prisma.course.findMany({ where: { publishedAt: { not: null } }, orderBy: { createdAt: 'asc' } }),
      prisma.assessment.findMany({ where: { publishedAt: { not: null } }, orderBy: { createdAt: 'asc' } }),
      prisma.quizAttempt.findMany({ where: { userId, status: 'submitted' } }),
      prisma.skillAssessment.findMany({ where: { userId }, include: { skill: true } }),
    ])

    const passedIds = new Set(attempts.filter((a) => a.passed).map((a) => a.assessmentId))
    const weakSkillSlugs = new Set(
      skillAssessments.filter((s) => s.proficiency < 70).map((s) => s.skill.slug),
    )

    const stackTokens = input.targetStack
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)

    const rankedCourses = [...courses].sort((a, b) => {
      const aMatch =
        stackTokens.some((t) => `${a.title} ${a.track} ${a.description}`.toLowerCase().includes(t)) ||
        weakSkillSlugs.has(a.track)
      const bMatch =
        stackTokens.some((t) => `${b.title} ${b.track} ${b.description}`.toLowerCase().includes(t)) ||
        weakSkillSlugs.has(b.track)
      return Number(bMatch) - Number(aMatch)
    })

    const stages: Array<{
      title: string
      description: string
      stage: number
      position: number
      status: string
      courseId?: string
      assessmentId?: string
    }> = []

    const paceNote = `${input.weeklyHours} hrs/week (${input.preference.replace('_', '-')} focus)`

    if (rankedCourses[0]) {
      stages.push({
        title: `Stage 1 Foundations: ${rankedCourses[0].title}`,
        description: `Prerequisite core concepts tailored to ${input.careerTrack} at ${paceNote}.`,
        stage: 1,
        position: 1,
        status: 'in_progress',
        courseId: rankedCourses[0].id,
      })
    }

    const firstQuiz = assessments.find((a) => !passedIds.has(a.id)) ?? assessments[0]
    if (firstQuiz) {
      stages.push({
        title: `Stage 1 Checkpoint: ${firstQuiz.title}`,
        description: 'Earn an assessed proficiency score in Challenge Arena before advancing.',
        stage: 1,
        position: 2,
        status: 'pending',
        assessmentId: firstQuiz.id,
      })
    }

    if (rankedCourses[1]) {
      stages.push({
        title: `Stage 2 Systems Depth: ${rankedCourses[1].title}`,
        description: `Expand engineering fluency across ${input.targetStack || 'core architecture'}.`,
        stage: 2,
        position: 1,
        status: 'pending',
        courseId: rankedCourses[1].id,
      })
    }

    stages.push({
      title: `Stage 2 Applied Build: ${input.careerTrack} Portfolio Project`,
      description: 'Create a tracked project in Project Lab with documented architecture decisions and milestones.',
      stage: 2,
      position: 2,
      status: 'pending',
    })

    if (rankedCourses[2]) {
      stages.push({
        title: `Stage 3 Mastery: ${rankedCourses[2].title}`,
        description: 'Advanced theory, tradeoffs, and research-grade systems synthesis.',
        stage: 3,
        position: 1,
        status: 'pending',
        courseId: rankedCourses[2].id,
      })
    }

    const goal = await prisma.learningGoal.create({
      data: {
        userId,
        title: input.title,
        careerTrack: input.careerTrack,
        targetStack: input.targetStack,
        weeklyHours: input.weeklyHours,
        preference: input.preference,
        targetDate: input.targetDate ? new Date(input.targetDate) : null,
        generatedBy: 'ai',
        milestones: { create: stages },
      },
      include: { milestones: { orderBy: [{ stage: 'asc' }, { position: 'asc' }] } },
    })

    res.status(201).json({ goal })
  }),
)

const idParam = z.object({ id: z.string().min(1) })

roadmapsRouter.patch(
  '/:id',
  requireAuth,
  validate({ params: idParam, body: updateGoalSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const data = body(req, updateGoalSchema)
    const existing = await prisma.learningGoal.findUnique({ where: { id } })
    if (!existing || existing.userId !== req.user!.id) {
      throw notFound('Roadmap not found.')
    }
    const goal = await prisma.learningGoal.update({
      where: { id },
      data,
      include: { milestones: { orderBy: [{ stage: 'asc' }, { position: 'asc' }] } },
    })
    res.json({ goal })
  }),
)

roadmapsRouter.post(
  '/:id/milestones',
  requireAuth,
  validate({ params: idParam, body: addMilestoneSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const input = body(req, addMilestoneSchema)
    const goal = await prisma.learningGoal.findUnique({
      where: { id },
      include: { milestones: true },
    })
    if (!goal || goal.userId !== req.user!.id) {
      throw notFound('Roadmap not found.')
    }
    const maxPos = goal.milestones
      .filter((m) => m.stage === input.stage)
      .reduce((m, cur) => Math.max(m, cur.position), 0)

    const milestone = await prisma.roadmapMilestone.create({
      data: {
        goalId: id,
        title: input.title,
        description: input.description ?? null,
        stage: input.stage,
        position: maxPos + 1,
      },
    })
    res.status(201).json({ milestone })
  }),
)

roadmapsRouter.patch(
  '/milestones/:id',
  requireAuth,
  validate({ params: idParam, body: milestoneStatusSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const data = body(req, milestoneStatusSchema)
    const existing = await prisma.roadmapMilestone.findUnique({
      where: { id },
      include: { goal: { select: { userId: true } } },
    })
    if (!existing || existing.goal.userId !== req.user!.id) {
      throw notFound('Milestone not found.')
    }
    const milestone = await prisma.roadmapMilestone.update({
      where: { id },
      data: {
        ...data,
        completedAt: data.status === 'done' ? existing.completedAt ?? new Date() : null,
      },
    })
    res.json({ milestone })
  }),
)

roadmapsRouter.delete(
  '/:id',
  requireAuth,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const existing = await prisma.learningGoal.findUnique({ where: { id } })
    if (!existing || existing.userId !== req.user!.id) {
      throw notFound('Roadmap not found.')
    }
    await prisma.learningGoal.delete({ where: { id } })
    res.json({ ok: true })
  }),
)
