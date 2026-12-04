import { Router } from 'express'
import { z } from 'zod'
import { badRequest, conflict, notFound } from '../lib/errors.js'
import { readJson, writeJson } from '../lib/jsonColumn.js'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { body, params, query, validate } from '../middleware/validate.js'
import { evaluateCodeSubmission } from '../services/codeRunner.js'

export const arenaRouter = Router()

const listQuery = z.object({
  topic: z.string().optional(),
  difficulty: z.string().optional(),
  kind: z.string().optional(),
  q: z.string().trim().optional(),
})

arenaRouter.get(
  '/assessments',
  requireAuth,
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const { topic, difficulty, kind, q } = query(req, listQuery)
    const userId = req.user!.id

    const [assessments, attempts] = await Promise.all([
      prisma.assessment.findMany({
        where: {
          publishedAt: { not: null },
          ...(topic && topic !== 'all' ? { topic } : {}),
          ...(difficulty && difficulty !== 'all' ? { difficulty } : {}),
          ...(kind && kind !== 'all' ? { kind } : {}),
          ...(q ? { OR: [{ title: { contains: q } }, { description: { contains: q } }] } : {}),
        },
        include: {
          questions: { select: { id: true, points: true, kind: true } },
          skills: { include: { skill: { select: { slug: true, name: true } } } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.quizAttempt.findMany({
        where: { userId, status: 'submitted' },
        orderBy: { submittedAt: 'desc' },
      }),
    ])

    const bestByAssessment = new Map<string, { bestScore: number; maxScore: number; passed: boolean; attemptsCount: number }>()
    for (const a of attempts) {
      const cur = bestByAssessment.get(a.assessmentId)
      const score = a.score ?? 0
      if (!cur) {
        bestByAssessment.set(a.assessmentId, {
          bestScore: score,
          maxScore: a.maxScore,
          passed: Boolean(a.passed),
          attemptsCount: 1,
        })
      } else {
        cur.attemptsCount += 1
        if (score > cur.bestScore) {
          cur.bestScore = score
          cur.maxScore = a.maxScore
        }
        if (a.passed) cur.passed = true
      }
    }

    res.json({
      assessments: assessments.map((a) => ({
        id: a.id,
        slug: a.slug,
        title: a.title,
        description: a.description,
        kind: a.kind,
        difficulty: a.difficulty,
        topic: a.topic,
        timeLimitSec: a.timeLimitSec,
        passingScore: a.passingScore,
        isDemoData: a.isDemoData,
        questionCount: a.questions.length,
        totalPoints: a.questions.reduce((s, q) => s + q.points, 0),
        skills: a.skills.map((s) => s.skill),
        userStats: bestByAssessment.get(a.id) ?? null,
      })),
    })
  }),
)

const slugParam = z.object({ slug: z.string().min(1) })

arenaRouter.get(
  '/assessments/:slug',
  requireAuth,
  validate({ params: slugParam }),
  asyncHandler(async (req, res) => {
    const { slug } = params(req, slugParam)
    const assessment = await prisma.assessment.findUnique({
      where: { slug },
      include: {
        questions: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            kind: true,
            prompt: true,
            starterCode: true,
            language: true,
            optionsJson: true,
            points: true,
            position: true,
            // Never select answerJson or explanation before submission!
          },
        },
        skills: { include: { skill: { select: { slug: true, name: true } } } },
      },
    })
    if (!assessment) throw notFound('Assessment not found.')

    res.json({
      assessment: {
        ...assessment,
        questions: assessment.questions.map((q) => ({
          id: q.id,
          kind: q.kind,
          prompt: q.prompt,
          starterCode: q.starterCode,
          language: q.language,
          points: q.points,
          position: q.position,
          options: readJson<Array<{ id: string; label: string }>>(q.optionsJson, []),
        })),
      },
    })
  }),
)

arenaRouter.post(
  '/assessments/:slug/attempts',
  requireAuth,
  validate({ params: slugParam }),
  asyncHandler(async (req, res) => {
    const { slug } = params(req, slugParam)
    const userId = req.user!.id

    const assessment = await prisma.assessment.findUnique({
      where: { slug },
      include: { questions: { select: { points: true } } },
    })
    if (!assessment) throw notFound('Assessment not found.')

    const maxScore = assessment.questions.reduce((s, q) => s + q.points, 0)
    const existing = await prisma.quizAttempt.findFirst({
      where: { userId, assessmentId: assessment.id, status: 'in_progress' },
      orderBy: { startedAt: 'desc' },
    })

    if (existing) {
      if (existing.expiresAt && existing.expiresAt <= new Date()) {
        await prisma.quizAttempt.update({
          where: { id: existing.id },
          data: { status: 'expired' },
        })
      } else {
        return res.json({ attempt: existing })
      }
    }

    if (assessment.maxAttempts > 0) {
      const count = await prisma.quizAttempt.count({
        where: { userId, assessmentId: assessment.id, status: 'submitted' },
      })
      if (count >= assessment.maxAttempts) {
        throw conflict('Maximum attempts reached for this assessment.')
      }
    }

    const expiresAt = assessment.timeLimitSec
      ? new Date(Date.now() + assessment.timeLimitSec * 1000)
      : null

    const attempt = await prisma.quizAttempt.create({
      data: {
        userId,
        assessmentId: assessment.id,
        status: 'in_progress',
        maxScore,
        expiresAt,
      },
    })

    res.status(201).json({ attempt })
  }),
)

const idParam = z.object({ id: z.string().min(1) })

const submitAttemptSchema = z.object({
  idempotencyKey: z.string().min(4).max(120),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        selectedOptionId: z.string().optional(),
        selectedOptionIds: z.array(z.string()).optional(),
        text: z.string().max(4000).optional(),
        code: z.string().max(15000).optional(),
      }),
    )
    .min(1),
})

arenaRouter.post(
  '/attempts/:id/submit',
  requireAuth,
  validate({ params: idParam, body: submitAttemptSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const input = body(req, submitAttemptSchema)
    const userId = req.user!.id

    // Idempotency guard: if this exact key already submitted an attempt, return it cleanly
    const existingIdempotent = await prisma.quizAttempt.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { answers: true },
    })
    if (existingIdempotent) {
      if (existingIdempotent.userId !== userId) {
        throw conflict('Invalid submission idempotency key.')
      }
      return res.json({ attempt: existingIdempotent, deduplicated: true })
    }

    const attempt = await prisma.quizAttempt.findUnique({
      where: { id },
      include: {
        assessment: {
          include: {
            questions: { orderBy: { position: 'asc' } },
            skills: true,
          },
        },
      },
    })

    if (!attempt || attempt.userId !== userId) {
      throw notFound('Attempt not found.')
    }
    if (attempt.status !== 'in_progress') {
      throw conflict(`Attempt is already ${attempt.status}.`)
    }

    const now = new Date()
    if (attempt.expiresAt && now.getTime() > attempt.expiresAt.getTime() + 15_000) {
      await prisma.quizAttempt.update({ where: { id }, data: { status: 'expired' } })
      throw badRequest('Time limit for this assessment has expired.')
    }

    const answerMap = new Map(input.answers.map((a) => [a.questionId, a]))
    const maxScore = attempt.assessment.questions.reduce((s, q) => s + q.points, 0)

    // Evaluate code questions outside DB transaction using the external sandbox abstraction
    const codeResults = new Map<string, Awaited<ReturnType<typeof evaluateCodeSubmission>>>()
    for (const q of attempt.assessment.questions) {
      if (q.kind === 'code') {
        const sub = answerMap.get(q.id)
        const expected = readJson<{ tests?: Array<{ input: string; expected: string }> }>(
          q.answerJson,
          {},
        )
        const result = await evaluateCodeSubmission({
          language: q.language ?? 'typescript',
          sourceCode: sub?.code ?? '',
          tests: expected.tests ?? [],
        })
        codeResults.set(q.id, result)
      }
    }

    const graded = await prisma.$transaction(async (tx) => {
      let totalAwarded = 0
      const reviewItems: Array<{
        questionId: string
        kind: string
        prompt: string
        isCorrect: boolean | null
        pointsAwarded: number
        maxPoints: number
        feedback: string
        explanation: string | null
      }> = []

      for (const q of attempt.assessment.questions) {
        const sub = answerMap.get(q.id)
        const truth = readJson<{
          correctOptionId?: string
          correctOptionIds?: string[]
          keywords?: string[]
          minWords?: number
        }>(q.answerJson, {})

        let isCorrect: boolean | null = false
        let pointsAwarded = 0
        let feedback = ''

        if (q.kind === 'single_choice') {
          isCorrect = Boolean(sub?.selectedOptionId && sub.selectedOptionId === truth.correctOptionId)
          pointsAwarded = isCorrect ? q.points : 0
          feedback = isCorrect ? 'Correct choice.' : 'Incorrect choice.'
        } else if (q.kind === 'multi_choice') {
          const picked = [...new Set(sub?.selectedOptionIds ?? [])].sort()
          const expected = [...new Set(truth.correctOptionIds ?? [])].sort()
          isCorrect =
            picked.length === expected.length && picked.every((v, idx) => v === expected[idx])
          pointsAwarded = isCorrect ? q.points : 0
          feedback = isCorrect
            ? 'All required options selected.'
            : 'Selection did not match all required options.'
        } else if (q.kind === 'short_answer') {
          const text = (sub?.text ?? '').trim().toLowerCase()
          const wordCount = text.split(/\s+/).filter(Boolean).length
          const keywords = truth.keywords ?? []
          const matches = keywords.filter((kw) => text.includes(kw.toLowerCase())).length
          const enoughWords = wordCount >= (truth.minWords ?? 3)
          if (enoughWords && matches >= 1) {
            isCorrect = true
            pointsAwarded = matches >= Math.min(2, keywords.length) ? q.points : Math.round(q.points * 0.7)
            feedback = `Matched ${matches} core concept term(s).`
          } else {
            isCorrect = false
            pointsAwarded = 0
            feedback = 'Missing key technical concepts or insufficient explanation.'
          }
        } else if (q.kind === 'code') {
          const codeRes = codeResults.get(q.id)!
          if (codeRes.executed) {
            isCorrect = codeRes.status === 'passed'
            pointsAwarded = isCorrect
              ? q.points
              : Math.round((codeRes.passedCount / Math.max(codeRes.totalCount, 1)) * q.points)
            feedback = codeRes.message
          } else {
            isCorrect = null
            pointsAwarded = 0
            feedback = codeRes.message
          }
        }

        totalAwarded += pointsAwarded

        await tx.quizAnswer.create({
          data: {
            attemptId: id,
            questionId: q.id,
            responseJson: writeJson(sub ?? {}),
            isCorrect,
            pointsAwarded,
            feedback,
          },
        })

        reviewItems.push({
          questionId: q.id,
          kind: q.kind,
          prompt: q.prompt,
          isCorrect,
          pointsAwarded,
          maxPoints: q.points,
          feedback,
          explanation: q.explanation,
        })
      }

      const pct = maxScore > 0 ? Math.round((totalAwarded / maxScore) * 100) : 0
      const passed = pct >= attempt.assessment.passingScore
      const durationSec = Math.max(
        1,
        Math.round((now.getTime() - attempt.startedAt.getTime()) / 1000),
      )

      const updatedAttempt = await tx.quizAttempt.update({
        where: { id },
        data: {
          status: 'submitted',
          score: totalAwarded,
          maxScore,
          passed,
          submittedAt: now,
          durationSec,
          idempotencyKey: input.idempotencyKey,
        },
      })

      // Record verified 'assessed' SkillAssessment entries
      for (const link of attempt.assessment.skills) {
        await tx.skillAssessment.create({
          data: {
            userId,
            skillId: link.skillId,
            proficiency: Math.max(15, pct),
            confidence: 'assessed',
            source: 'quiz_attempt',
            sourceId: updatedAttempt.id,
            evidence: `${passed ? 'Passed' : 'Completed'} "${attempt.assessment.title}" (${pct}%)`,
          },
        })
      }

      await tx.activityEvent.create({
        data: {
          userId,
          kind: 'attempt_submitted',
          title: `Scored ${pct}% on ${attempt.assessment.title}`,
          detail: passed ? 'Assessment passed · Skill Genome updated' : 'Completed assessment',
          targetType: 'assessment',
          targetId: attempt.assessment.id,
          minutes: Math.max(5, Math.round(durationSec / 60)),
        },
      })

      await tx.notification.create({
        data: {
          userId,
          kind: 'assessment',
          title: `${attempt.assessment.title}: ${pct}%`,
          body: passed
            ? 'Your Skill Genome now reflects this verified assessment score.'
            : 'Review the post-submission explanations and try again when ready.',
          href: '/skills',
        },
      })

      return { attempt: updatedAttempt, percentage: pct, review: reviewItems }
    })

    res.json(graded)
  }),
)

arenaRouter.get(
  '/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const attempts = await prisma.quizAttempt.findMany({
      where: { userId: req.user!.id, status: 'submitted' },
      include: {
        assessment: { select: { slug: true, title: true, topic: true, difficulty: true, kind: true } },
      },
      orderBy: { submittedAt: 'desc' },
      take: 30,
    })
    res.json({ attempts })
  }),
)

arenaRouter.get(
  '/leaderboard',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const submitted = await prisma.quizAttempt.findMany({
      where: { status: 'submitted', score: { not: null } },
      include: {
        user: { select: { id: true, displayName: true, handle: true, avatarColor: true, headline: true } },
      },
    })

    const byUser = new Map<
      string,
      {
        user: { id: string; displayName: string; handle: string; avatarColor: string; headline: string | null }
        bestByAssessment: Map<string, number>
        passedCount: number
        attemptsCount: number
      }
    >()

    for (const row of submitted) {
      let entry = byUser.get(row.userId)
      if (!entry) {
        entry = {
          user: row.user,
          bestByAssessment: new Map(),
          passedCount: 0,
          attemptsCount: 0,
        }
        byUser.set(row.userId, entry)
      }
      entry.attemptsCount += 1
      if (row.passed) entry.passedCount += 1
      const pct = row.maxScore > 0 ? Math.round(((row.score ?? 0) / row.maxScore) * 100) : 0
      const prev = entry.bestByAssessment.get(row.assessmentId) ?? 0
      if (pct > prev) entry.bestByAssessment.set(row.assessmentId, pct)
    }

    const leaderboard = [...byUser.values()]
      .map((entry) => {
        const scores = [...entry.bestByAssessment.values()]
        const totalPoints = scores.reduce((s, v) => s + v, 0)
        const avgPct = scores.length > 0 ? Math.round(totalPoints / scores.length) : 0
        return {
          user: entry.user,
          assessmentsCleared: entry.bestByAssessment.size,
          totalPoints,
          avgPct,
          attemptsCount: entry.attemptsCount,
        }
      })
      .sort((a, b) => b.totalPoints - a.totalPoints || b.avgPct - a.avgPct)
      .slice(0, 20)

    res.json({ leaderboard })
  }),
)
