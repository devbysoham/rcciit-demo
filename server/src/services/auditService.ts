import { hashIp } from '../lib/crypto.js'
import { writeJson } from '../lib/jsonColumn.js'
import { prisma } from '../lib/prisma.js'

export async function recordAuditLog(input: {
  actorId?: string | null
  action: string
  targetType?: string
  targetId?: string
  metadata?: Record<string, unknown>
  ip?: string
}) {
  return prisma.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      metadata: writeJson(input.metadata ?? {}),
      ipHash: hashIp(input.ip),
    },
  })
}

export async function recordActivity(input: {
  userId: string
  kind: string
  title: string
  detail?: string
  targetType?: string
  targetId?: string
  minutes?: number
}) {
  return prisma.activityEvent.create({
    data: {
      userId: input.userId,
      kind: input.kind,
      title: input.title,
      detail: input.detail ?? null,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      minutes: input.minutes ?? 0,
    },
  })
}

export async function createNotification(input: {
  userId: string
  kind: string
  title: string
  body?: string
  href?: string
}) {
  return prisma.notification.create({
    data: {
      userId: input.userId,
      kind: input.kind,
      title: input.title,
      body: input.body ?? null,
      href: input.href ?? null,
    },
  })
}
