import { Router } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import {
  createSessionToken,
  hashPassword,
  hashSessionToken,
  hashIp,
  verifyPassword,
} from '../lib/crypto.js'
import { conflict, notFound, unauthorized } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
} from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { authLimiter } from '../middleware/rateLimit.js'
import { body, params, validate } from '../middleware/validate.js'
import { createNotification, recordAuditLog } from '../services/auditService.js'

export const authRouter = Router()

const registerSchema = z.object({
  email: z.string().trim().email().max(160).toLowerCase(),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(2).max(80),
  handle: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[a-z0-9_-]+$/i, 'Handle may contain letters, numbers, - and _')
    .toLowerCase(),
  headline: z.string().trim().max(140).optional(),
})

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).max(128),
})

const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  headline: z.string().trim().max(140).nullable().optional(),
  bio: z.string().trim().max(600).nullable().optional(),
  githubUrl: z
    .string()
    .trim()
    .url()
    .max(200)
    .nullable()
    .or(z.literal(''))
    .optional(),
  websiteUrl: z
    .string()
    .trim()
    .url()
    .max(200)
    .nullable()
    .or(z.literal(''))
    .optional(),
  theme: z.enum(['dark', 'light', 'system']).optional(),
  weeklyHours: z.coerce.number().int().min(1).max(80).optional(),
})

const onboardingSchema = z.object({
  headline: z.string().trim().min(2).max(140),
  weeklyHours: z.coerce.number().int().min(1).max(80),
  careerTrack: z.string().trim().min(2).max(100),
  skillRatings: z
    .array(
      z.object({
        slug: z.string().min(1),
        proficiency: z.number().int().min(0).max(100),
      }),
    )
    .optional(),
})

async function issueSession(userId: string, userAgent?: string, ip?: string) {
  const token = createSessionToken()
  const tokenHash = hashSessionToken(token)
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_DAYS * 86_400_000)

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      userAgent: userAgent?.slice(0, 200) ?? null,
      ipHash: hashIp(ip),
      expiresAt,
    },
  })

  return { token, expiresAt }
}

authRouter.post(
  '/register',
  authLimiter,
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, registerSchema)

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: input.email }, { handle: input.handle }] },
      select: { email: true, handle: true },
    })

    if (existing) {
      if (existing.email === input.email) {
        throw conflict('An account with this email already exists.')
      }
      throw conflict('That handle is already taken.')
    }

    const passwordHash = await hashPassword(input.password)
    const palette = ['#7c5cff', '#22d3ee', '#5b6cff', '#a855f7', '#10b981']
    const avatarColor = palette[input.handle.length % palette.length]

    const user = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        displayName: input.displayName,
        handle: input.handle,
        role: 'student',
        avatarColor,
        headline: input.headline ?? null,
        theme: 'dark',
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        handle: true,
        role: true,
        avatarColor: true,
        headline: true,
        bio: true,
        githubUrl: true,
        websiteUrl: true,
        theme: true,
        weeklyHours: true,
        onboardedAt: true,
        createdAt: true,
      },
    })

    await createNotification({
      userId: user.id,
      kind: 'welcome',
      title: 'Welcome to Learnly 2.0',
      body: 'Complete quick onboarding to calibrate your Skill Genome and Adaptive Roadmap.',
      href: '/',
    })

    const { token, expiresAt } = await issueSession(user.id, req.get('user-agent'), req.ip)
    setSessionCookie(res, token, expiresAt)

    await recordAuditLog({
      actorId: user.id,
      action: 'auth.register',
      targetType: 'user',
      targetId: user.id,
      ip: req.ip,
    })

    res.status(201).json({ user })
  }),
)

authRouter.post(
  '/login',
  authLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, loginSchema)
    const userRecord = await prisma.user.findUnique({ where: { email: input.email } })
    if (!userRecord) {
      throw unauthorized('Invalid email or password.')
    }

    const valid = await verifyPassword(input.password, userRecord.passwordHash)
    if (!valid) {
      throw unauthorized('Invalid email or password.')
    }

    const { token, expiresAt } = await issueSession(userRecord.id, req.get('user-agent'), req.ip)
    setSessionCookie(res, token, expiresAt)

    await recordAuditLog({
      actorId: userRecord.id,
      action: 'auth.login',
      targetType: 'user',
      targetId: userRecord.id,
      ip: req.ip,
    })

    const { passwordHash: _ignored, ...user } = userRecord
    res.json({ user })
  }),
)

authRouter.post(
  '/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (req.sessionId) {
      await prisma.session.update({
        where: { id: req.sessionId },
        data: { revokedAt: new Date() },
      })
    }
    clearSessionCookie(res)
    res.json({ ok: true })
  }),
)

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})

authRouter.patch(
  '/profile',
  requireAuth,
  validate({ body: profileSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, profileSchema)
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.headline !== undefined ? { headline: input.headline } : {}),
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.githubUrl !== undefined ? { githubUrl: input.githubUrl || null } : {}),
        ...(input.websiteUrl !== undefined ? { websiteUrl: input.websiteUrl || null } : {}),
        ...(input.theme !== undefined ? { theme: input.theme } : {}),
        ...(input.weeklyHours !== undefined ? { weeklyHours: input.weeklyHours } : {}),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        handle: true,
        role: true,
        avatarColor: true,
        headline: true,
        bio: true,
        githubUrl: true,
        websiteUrl: true,
        theme: true,
        weeklyHours: true,
        onboardedAt: true,
        createdAt: true,
      },
    })
    res.json({ user: updated })
  }),
)

authRouter.post(
  '/onboarding',
  requireAuth,
  validate({ body: onboardingSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, onboardingSchema)
    const userId = req.user!.id

    const updatedUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: {
          headline: input.headline,
          weeklyHours: input.weeklyHours,
          onboardedAt: new Date(),
        },
        select: {
          id: true,
          email: true,
          displayName: true,
          handle: true,
          role: true,
          avatarColor: true,
          headline: true,
          bio: true,
          githubUrl: true,
          websiteUrl: true,
          theme: true,
          weeklyHours: true,
          onboardedAt: true,
          createdAt: true,
        },
      })

      if (input.skillRatings && input.skillRatings.length > 0) {
        const allSkills = await tx.skill.findMany()
        const bySlug = new Map(allSkills.map((s) => [s.slug, s]))
        for (const rating of input.skillRatings) {
          const skill = bySlug.get(rating.slug)
          if (!skill) continue
          await tx.skillAssessment.create({
            data: {
              userId,
              skillId: skill.id,
              proficiency: rating.proficiency,
              confidence: 'self_reported',
              source: 'onboarding',
              evidence: 'Initial self-reported baseline during onboarding',
            },
          })
        }
      }

      const existingGoal = await tx.learningGoal.findFirst({ where: { userId, status: 'active' } })
      if (!existingGoal) {
        await tx.learningGoal.create({
          data: {
            userId,
            title: input.careerTrack,
            careerTrack: input.careerTrack,
            weeklyHours: input.weeklyHours,
            preference: 'balanced',
            generatedBy: 'user',
            milestones: {
              create: [
                {
                  title: 'Calibrate Skill Genome with an initial Assessment',
                  description: 'Complete a Challenge Arena diagnostic to establish assessed skill ratings.',
                  stage: 1,
                  position: 1,
                  status: 'in_progress',
                },
                {
                  title: 'Complete Core Technical Course Module',
                  description: 'Enroll in a primary Learning Path and finish the first 2 lessons.',
                  stage: 1,
                  position: 2,
                  status: 'pending',
                },
              ],
            },
          },
        })
      }

      return user
    })

    res.json({ user: updatedUser })
  }),
)

authRouter.get(
  '/sessions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessions = await prisma.session.findMany({
      where: { userId: req.user!.id, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, createdAt: true, lastSeenAt: true, expiresAt: true },
      orderBy: { lastSeenAt: 'desc' },
    })
    res.json({
      sessions: sessions.map((s) => ({ ...s, current: s.id === req.sessionId })),
    })
  }),
)

const sessionParam = z.object({ id: z.string().min(1) })
authRouter.delete(
  '/sessions/:id',
  requireAuth,
  validate({ params: sessionParam }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, sessionParam)
    const session = await prisma.session.findUnique({ where: { id } })
    if (!session || session.userId !== req.user!.id) {
      throw notFound('Session not found.')
    }
    await prisma.session.update({ where: { id }, data: { revokedAt: new Date() } })
    res.json({ ok: true })
  }),
)
