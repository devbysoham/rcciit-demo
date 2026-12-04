import { Router } from 'express'
import { z } from 'zod'
import { PROJECT_STATUSES } from '../domain/constants.js'
import { forbidden, notFound } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { aiLimiter } from '../middleware/rateLimit.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { body, params, query, validate } from '../middleware/validate.js'
import { collectMentorReply } from '../services/aiProvider.js'
import { recordActivity } from '../services/auditService.js'

export const projectsRouter = Router()

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'project'
  )
}

const listQuery = z.object({ scope: z.enum(['mine', 'portfolio']).default('mine') })

projectsRouter.get(
  '/',
  requireAuth,
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const { scope } = query(req, listQuery)
    const userId = req.user!.id

    const projects = await prisma.project.findMany({
      where:
        scope === 'portfolio'
          ? { OR: [{ userId }, { visibility: { in: ['network', 'public'] } }] }
          : { userId },
      include: {
        user: { select: { id: true, displayName: true, handle: true, avatarColor: true } },
        milestones: { orderBy: { position: 'asc' } },
        notes: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { updatedAt: 'desc' },
    })

    res.json({ projects })
  }),
)

const createProjectSchema = z.object({
  title: z.string().trim().min(2).max(100),
  summary: z.string().trim().max(240).optional(),
  description: z.string().trim().max(4000).optional(),
  stack: z.string().trim().max(300).default(''),
  status: z.enum(PROJECT_STATUSES).default('planning'),
  repoUrl: z.string().trim().url().max(240).optional().or(z.literal('')),
  liveUrl: z.string().trim().url().max(240).optional().or(z.literal('')),
  visibility: z.enum(['private', 'network', 'public']).default('private'),
})

projectsRouter.post(
  '/',
  requireAuth,
  validate({ body: createProjectSchema }),
  asyncHandler(async (req, res) => {
    const input = body(req, createProjectSchema)
    const userId = req.user!.id
    const baseSlug = slugify(input.title)
    const count = await prisma.project.count({ where: { userId, slug: { startsWith: baseSlug } } })
    const slug = count === 0 ? baseSlug : `${baseSlug}-${count + 1}`

    const project = await prisma.project.create({
      data: {
        userId,
        title: input.title,
        slug,
        summary: input.summary ?? null,
        description: input.description ?? null,
        stack: input.stack,
        status: input.status,
        repoUrl: input.repoUrl || null,
        liveUrl: input.liveUrl || null,
        visibility: input.visibility,
        milestones: {
          create: [
            { title: 'Architecture & scope specification', status: 'in_progress', position: 1 },
            { title: 'Core implementation & tests', status: 'pending', position: 2 },
          ],
        },
      },
      include: {
        milestones: { orderBy: { position: 'asc' } },
        notes: true,
      },
    })

    await recordActivity({
      userId,
      kind: 'project_updated',
      title: `Created project ${project.title}`,
      detail: project.stack || 'Project Lab',
      targetType: 'project',
      targetId: project.id,
      minutes: 15,
    })

    res.status(201).json({ project })
  }),
)

const idParam = z.object({ id: z.string().min(1) })

projectsRouter.get(
  '/:id',
  requireAuth,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, displayName: true, handle: true, avatarColor: true } },
        milestones: { orderBy: { position: 'asc' } },
        notes: { orderBy: { createdAt: 'desc' } },
      },
    })
    if (!project) throw notFound('Project not found.')
    if (project.userId !== req.user!.id && project.visibility === 'private') {
      throw forbidden('This project is private.')
    }
    res.json({ project })
  }),
)

const updateProjectSchema = createProjectSchema.partial()

projectsRouter.patch(
  '/:id',
  requireAuth,
  validate({ params: idParam, body: updateProjectSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const data = body(req, updateProjectSchema)
    const existing = await prisma.project.findUnique({ where: { id } })
    if (!existing || existing.userId !== req.user!.id) throw notFound('Project not found.')

    const project = await prisma.project.update({
      where: { id },
      data: {
        ...data,
        ...(data.repoUrl !== undefined ? { repoUrl: data.repoUrl || null } : {}),
        ...(data.liveUrl !== undefined ? { liveUrl: data.liveUrl || null } : {}),
      },
      include: { milestones: { orderBy: { position: 'asc' } }, notes: { orderBy: { createdAt: 'desc' } } },
    })
    res.json({ project })
  }),
)

projectsRouter.delete(
  '/:id',
  requireAuth,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const existing = await prisma.project.findUnique({ where: { id } })
    if (!existing || existing.userId !== req.user!.id) throw notFound('Project not found.')
    await prisma.project.delete({ where: { id } })
    res.json({ ok: true })
  }),
)

const milestoneBody = z.object({
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(400).optional(),
  dueAt: z.string().datetime().optional().nullable(),
})

projectsRouter.post(
  '/:id/milestones',
  requireAuth,
  validate({ params: idParam, body: milestoneBody }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const input = body(req, milestoneBody)
    const project = await prisma.project.findUnique({ where: { id }, include: { milestones: true } })
    if (!project || project.userId !== req.user!.id) throw notFound('Project not found.')

    const milestone = await prisma.projectMilestone.create({
      data: {
        projectId: id,
        title: input.title,
        description: input.description ?? null,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        position: project.milestones.length + 1,
      },
    })
    res.status(201).json({ milestone })
  }),
)

const updateMilestoneBody = z.object({
  status: z.enum(['pending', 'in_progress', 'done']),
})

projectsRouter.patch(
  '/milestones/:id',
  requireAuth,
  validate({ params: idParam, body: updateMilestoneBody }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const { status } = body(req, updateMilestoneBody)
    const existing = await prisma.projectMilestone.findUnique({
      where: { id },
      include: { project: { select: { userId: true, title: true } } },
    })
    if (!existing || existing.project.userId !== req.user!.id) throw notFound('Milestone not found.')

    const milestone = await prisma.projectMilestone.update({
      where: { id },
      data: {
        status,
        completedAt: status === 'done' ? existing.completedAt ?? new Date() : null,
      },
    })

    if (status === 'done') {
      await recordActivity({
        userId: req.user!.id,
        kind: 'project_updated',
        title: `Completed milestone: ${milestone.title}`,
        detail: existing.project.title,
        targetType: 'project',
        targetId: existing.projectId,
        minutes: 25,
      })
    }

    res.json({ milestone })
  }),
)

const noteBody = z.object({
  kind: z.enum(['note', 'challenge', 'solution', 'ai_review']).default('note'),
  title: z.string().trim().max(140).optional(),
  body: z.string().trim().min(2).max(8000),
})

projectsRouter.post(
  '/:id/notes',
  requireAuth,
  aiLimiter,
  validate({ params: idParam, body: noteBody }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const input = body(req, noteBody)
    const project = await prisma.project.findUnique({ where: { id } })
    if (!project || project.userId !== req.user!.id) throw notFound('Project not found.')

    if (input.kind === 'ai_review') {
      // Honest AI-assisted review of the user-submitted code/architecture notes only.
      // Explicitly states it has NOT fetched or inspected external GitHub repository files.
      const prompt = [
        `Review this project submission for "${project.title}" (Stack: ${project.stack || 'unspecified'}).`,
        'Important: Only analyze the architecture notes or code snippet explicitly pasted below. Do NOT claim to have read any external GitHub repository URL.',
        `Submitted content:\n${input.body}`,
      ].join('\n\n')

      const reply = await collectMentorReply(
        [{ role: 'user', content: prompt }],
        'debug',
        'backend-engineering',
        'intermediate',
      )

      const note = await prisma.projectNote.create({
        data: {
          projectId: id,
          kind: 'ai_review',
          title: input.title || `AI Review (${reply.isDemo ? 'Demo Sample' : reply.model})`,
          body: `${reply.content}\n\n---\n*Scope note: Review is based strictly on the snippet/notes you submitted inside Learnly; external GitHub repositories are not automatically fetched.*`,
        },
      })
      return res.status(201).json({ note, isDemo: reply.isDemo })
    }

    const note = await prisma.projectNote.create({
      data: {
        projectId: id,
        kind: input.kind,
        title: input.title ?? null,
        body: input.body,
      },
    })
    res.status(201).json({ note })
  }),
)
