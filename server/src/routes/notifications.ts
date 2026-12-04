import { Router } from 'express'
import { z } from 'zod'
import { notFound } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { params, validate } from '../middleware/validate.js'

export const notificationsRouter = Router()

notificationsRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    })
    const unreadCount = notifications.filter((n) => !n.readAt).length
    res.json({ notifications, unreadCount })
  }),
)

const idParam = z.object({ id: z.string().min(1) })

notificationsRouter.post(
  '/:id/read',
  requireAuth,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params(req, idParam)
    const item = await prisma.notification.findUnique({ where: { id } })
    if (!item || item.userId !== req.user!.id) throw notFound('Notification not found.')
    const updated = await prisma.notification.update({
      where: { id },
      data: { readAt: item.readAt ?? new Date() },
    })
    res.json({ notification: updated })
  }),
)

notificationsRouter.post(
  '/read-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, readAt: null },
      data: { readAt: new Date() },
    })
    res.json({ ok: true })
  }),
)
