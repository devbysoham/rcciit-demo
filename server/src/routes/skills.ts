import { Router } from 'express'
import { z } from 'zod'
import { notFound } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { body, validate } from '../middleware/validate.js'
import { buildSkillGenome } from '../services/analyticsService.js'

export const skillsRouter = Router()

skillsRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const genome = await buildSkillGenome(req.user!.id)
    res.json(genome)
  }),
)

const selfAssessSchema = z.object({
  skillSlug: z.string().min(1),
  proficiency: z.coerce.number().int().min(0).max(100),
})

skillsRouter.post(
  '/self-assess',
  requireAuth,
  validate({ body: selfAssessSchema }),
  asyncHandler(async (req, res) => {
    const { skillSlug, proficiency } = body(req, selfAssessSchema)
    const skill = await prisma.skill.findUnique({ where: { slug: skillSlug } })
    if (!skill) throw notFound('Skill not found.')

    const record = await prisma.skillAssessment.create({
      data: {
        userId: req.user!.id,
        skillId: skill.id,
        proficiency,
        confidence: 'self_reported',
        source: 'onboarding',
        evidence: 'Self-reported baseline estimate (unverified)',
      },
    })

    const genome = await buildSkillGenome(req.user!.id)
    res.status(201).json({ record, genome })
  }),
)
