import { PrismaClient } from '@prisma/client'
import { env } from '../config/env.js'

declare global {
  // eslint-disable-next-line no-var
  var __learnlyPrisma: PrismaClient | undefined
}

export const prisma =
  globalThis.__learnlyPrisma ??
  new PrismaClient({ log: env.LOG_LEVEL === 'debug' ? ['query', 'warn', 'error'] : ['warn', 'error'] })

if (env.NODE_ENV !== 'production') globalThis.__learnlyPrisma = prisma
