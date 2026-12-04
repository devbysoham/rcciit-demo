import { Router } from 'express'
import { prisma } from '../lib/prisma.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/errorHandler.js'

export const adminRouter = Router()

adminRouter.get(
  '/audit-logs',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (_req, res) => {
    const logs = await prisma.auditLog.findMany({
      include: { actor: { select: { id: true, displayName: true, handle: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    res.json({ logs })
  }),
)
