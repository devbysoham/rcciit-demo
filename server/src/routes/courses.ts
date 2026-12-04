import { Router } from 'express'
import { z } from 'zod'
import { notFound } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { body, params, query, validate } from '../middleware/validate.js'
import { recordActivity } from '../services/auditService.js'

export const coursesRouter = Router()

const listQuery = z.object({
  track: z.string().optional(),
  difficulty: z.string().optional(),
  q: z.string().trim().optional(),
})

coursesRouter.get(
  '/',
  requireAuth,
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const { track, difficulty, q } = query(req, listQuery)
    const userId = req.user!.id

    const [courses, enrollments, progressRows] = await Promise.all([
      prisma.course.findMany({
        where: {
          publishedAt: { not: null },
          ...(track && track !== 'all' ? { track } : {}),
          ...(difficulty && difficulty !== 'all' ? { difficulty } : {}),
          ...(q ? { OR: [{ title: { contains: q } }, { description: { contains: q } }] } : {}),
        },
        include: {
          lessons: {
            orderBy: { position: 'asc' },
            select: { id: true, slug: true, title: true, summary: true, kind: true, position: true, minutes: true },
          },
          skills: { include: { skill: { select: { slug: true, name: true } } } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.enrollment.findMany({ where: { userId } }),
      prisma.lessonProgress.findMany({ where: { userId } }),
    ])

    const enrollmentByCourse = new Map(enrollments.map((e) => [e.courseId, e]))
    const completedSet = new Set(
      progressRows.filter((p) => p.status === 'completed').map((p) => p.lessonId),
    )

    res.json({
      courses: courses.map((c) => {
        const enrollment = enrollmentByCourse.get(c.id) ?? null
        const completedCount = c.lessons.filter((l) => completedSet.has(l.id)).length
        const progressPct =
          c.lessons.length > 0 ? Math.round((completedCount / c.lessons.length) * 100) : 0
        return {
          ...c,
          enrolled: Boolean(enrollment),
          enrollmentStatus: enrollment?.status ?? null,
          completedLessonsCount: completedCount,
          totalLessonsCount: c.lessons.length,
          progressPct,
          lessons: c.lessons.map((l) => ({
            ...l,
            completed: completedSet.has(l.id),
          })),
        }
      }),
    })
  }),
)

const slugParams = z.object({ slug: z.string().min(1) })

coursesRouter.get(
  '/:slug',
  requireAuth,
  validate({ params: slugParams }),
  asyncHandler(async (req, res) => {
    const { slug } = params(req, slugParams)
    const userId = req.user!.id

    const course = await prisma.course.findUnique({
      where: { slug },
      include: {
        lessons: { orderBy: { position: 'asc' } },
        skills: { include: { skill: true } },
        assessments: {
          where: { publishedAt: { not: null } },
          select: { id: true, slug: true, title: true, difficulty: true, kind: true },
        },
      },
    })

    if (!course) throw notFound('Course not found.')

    const [enrollment, progress] = await Promise.all([
      prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId: course.id } },
      }),
      prisma.lessonProgress.findMany({
        where: { userId, lessonId: { in: course.lessons.map((l) => l.id) } },
      }),
    ])

    if (enrollment) {
      await prisma.enrollment.update({
        where: { id: enrollment.id },
        data: { lastViewedAt: new Date() },
      })
    }

    const completedSet = new Set(
      progress.filter((p) => p.status === 'completed').map((p) => p.lessonId),
    )

    res.json({
      course: {
        ...course,
        enrolled: Boolean(enrollment),
        lessons: course.lessons.map((l) => ({
          ...l,
          completed: completedSet.has(l.id),
        })),
      },
    })
  }),
)

const idParams = z.object({ id: z.string().min(1) })

coursesRouter.post(
  '/:id/enroll',
  requireAuth,
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParams)
    const userId = req.user!.id
    const course = await prisma.course.findUnique({ where: { id } })
    if (!course) throw notFound('Course not found.')

    const existing = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: id } },
    })

    if (existing) {
      const updated = await prisma.enrollment.update({
        where: { id: existing.id },
        data: { status: 'active', lastViewedAt: new Date() },
      })
      return res.json({ enrollment: updated })
    }

    const enrollment = await prisma.enrollment.create({
      data: { userId, courseId: id, status: 'active', lastViewedAt: new Date() },
    })

    await recordActivity({
      userId,
      kind: 'enrolled',
      title: `Enrolled in ${course.title}`,
      detail: course.track,
      targetType: 'course',
      targetId: course.id,
      minutes: 5,
    })

    res.status(201).json({ enrollment })
  }),
)

const completeBody = z.object({
  secondsSpent: z.coerce.number().int().min(0).max(36_000).optional(),
})

coursesRouter.post(
  '/lessons/:id/complete',
  requireAuth,
  validate({ params: idParams, body: completeBody }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParams)
    const { secondsSpent } = body(req, completeBody)
    const userId = req.user!.id

    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: {
        course: {
          include: {
            lessons: { select: { id: true } },
            skills: true,
          },
        },
      },
    })
    if (!lesson) throw notFound('Lesson not found.')

    const result = await prisma.$transaction(async (tx) => {
      await tx.enrollment.upsert({
        where: { userId_courseId: { userId, courseId: lesson.courseId } },
        update: { lastViewedAt: new Date() },
        create: { userId, courseId: lesson.courseId, status: 'active', lastViewedAt: new Date() },
      })

      const existingProgress = await tx.lessonProgress.findUnique({
        where: { userId_lessonId: { userId, lessonId: id } },
      })

      const progress = await tx.lessonProgress.upsert({
        where: { userId_lessonId: { userId, lessonId: id } },
        update: {
          status: 'completed',
          secondsSpent: secondsSpent ?? Math.max(existingProgress?.secondsSpent ?? 0, lesson.minutes * 60),
          completedAt: existingProgress?.completedAt ?? new Date(),
        },
        create: {
          userId,
          lessonId: id,
          status: 'completed',
          secondsSpent: secondsSpent ?? lesson.minutes * 60,
          completedAt: new Date(),
        },
      })

      if (!existingProgress || existingProgress.status !== 'completed') {
        await tx.activityEvent.create({
          data: {
            userId,
            kind: 'lesson_completed',
            title: `Completed ${lesson.title}`,
            detail: lesson.course.title,
            targetType: 'lesson',
            targetId: lesson.id,
            minutes: lesson.minutes,
          },
        })

        // Update estimated proficiency gently ONLY for skills without a verified assessed rating
        for (const cs of lesson.course.skills) {
          const latest = await tx.skillAssessment.findFirst({
            where: { userId, skillId: cs.skillId },
            orderBy: { recordedAt: 'desc' },
          })
          if (!latest || latest.confidence !== 'assessed') {
            const nextEstimate = Math.min(65, (latest?.proficiency ?? 20) + 6)
            await tx.skillAssessment.create({
              data: {
                userId,
                skillId: cs.skillId,
                proficiency: nextEstimate,
                confidence: 'estimated',
                source: 'lesson',
                sourceId: lesson.id,
                evidence: `Lesson completed: ${lesson.title} (unverified estimate; take Challenge Arena assessment to certify)`,
              },
            })
          }
        }
      }

      const completedLessons = await tx.lessonProgress.count({
        where: {
          userId,
          status: 'completed',
          lessonId: { in: lesson.course.lessons.map((l) => l.id) },
        },
      })

      if (completedLessons >= lesson.course.lessons.length) {
        await tx.enrollment.update({
          where: { userId_courseId: { userId, courseId: lesson.courseId } },
          data: { status: 'completed', completedAt: new Date() },
        })
      }

      return { progress, completedLessons, totalLessons: lesson.course.lessons.length }
    })

    res.json(result)
  }),
)
