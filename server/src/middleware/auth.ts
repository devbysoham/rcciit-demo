import type { NextFunction, Request, Response } from 'express'
import { env, isProduction } from '../config/env.js'
import type { Role } from '../domain/constants.js'
import { hashSessionToken } from '../lib/crypto.js'
import { forbidden, unauthorized } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'

export const SESSION_COOKIE = 'learnly_session'

export interface AuthUser {
  id: string
  email: string
  displayName: string
  handle: string
  role: Role
  avatarColor: string
  headline: string | null
  bio: string | null
  githubUrl: string | null
  websiteUrl: string | null
  theme: string
  weeklyHours: number
  onboardedAt: Date | null
  createdAt: Date
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser
      sessionId?: string
    }
  }
}

const userSelect = {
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
} as const

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[SESSION_COOKIE]
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken
  }
  const authHeader = req.headers.authorization
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    return token.length > 0 ? token : null
  }
  return null
}

async function resolveSession(req: Request): Promise<boolean> {
  const rawToken = extractToken(req)
  if (!rawToken) return false

  const tokenHash = hashSessionToken(rawToken)
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: { select: userSelect } },
  })

  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    return false
  }

  req.user = {
    ...session.user,
    role: session.user.role as Role,
  }
  req.sessionId = session.id

  // Update lastSeenAt asynchronously at most once per minute
  if (Date.now() - session.lastSeenAt.getTime() > 60_000) {
    void prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined)
  }

  return true
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    await resolveSession(req)
    next()
  } catch (err) {
    next(err)
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const ok = await resolveSession(req)
    if (!ok || !req.user) {
      return next(unauthorized())
    }
    next()
  } catch (err) {
    next(err)
  }
}

export function requireRole(...allowed: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized())
    if (!allowed.includes(req.user.role)) {
      return next(forbidden('You do not have permission for this action.'))
    }
    next()
  }
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE || isProduction,
    expires: expiresAt,
    path: '/',
  })
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE || isProduction,
    path: '/',
  })
}
