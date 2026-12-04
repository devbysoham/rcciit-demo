import fs from 'node:fs'
import path from 'node:path'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import { pinoHttp } from 'pino-http'
import { env, isTest } from './config/env.js'
import { logger } from './lib/logger.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import { generalLimiter } from './middleware/rateLimit.js'
import { adminRouter } from './routes/admin.js'
import { arenaRouter } from './routes/arena.js'
import { authRouter } from './routes/auth.js'
import { calendarRouter } from './routes/calendar.js'
import { coursesRouter } from './routes/courses.js'
import { dashboardRouter } from './routes/dashboard.js'
import { mentorRouter } from './routes/mentor.js'
import { networkRouter } from './routes/network.js'
import { notificationsRouter } from './routes/notifications.js'
import { projectsRouter } from './routes/projects.js'
import { roadmapsRouter } from './routes/roadmaps.js'
import { skillsRouter } from './routes/skills.js'

export function createApp() {
  const app = express()

  app.set('trust proxy', 1)

  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  )

  app.use((req, res, next) => {
    const origin = req.headers.origin
    if (origin && (origin === env.CLIENT_ORIGIN || origin === 'http://localhost:5173')) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end()
      return
    }
    next()
  })

  if (!isTest) {
    app.use(pinoHttp({ logger }))
  }

  app.use(cookieParser())
  app.use(express.json({ limit: '1mb' }))

  app.use('/api', generalLimiter)

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'learnly-api', timestamp: new Date().toISOString() })
  })

  app.use('/api/auth', authRouter)
  app.use('/api', dashboardRouter)
  app.use('/api/courses', coursesRouter)
  app.use('/api/roadmaps', roadmapsRouter)
  app.use('/api/mentor', mentorRouter)
  app.use('/api/skills', skillsRouter)
  app.use('/api/arena', arenaRouter)
  app.use('/api/projects', projectsRouter)
  app.use('/api/network', networkRouter)
  app.use('/api/calendar', calendarRouter)
  app.use('/api/notifications', notificationsRouter)
  app.use('/api/admin', adminRouter)

  app.use('/api', notFoundHandler)

  const distDir = path.resolve(process.cwd(), 'dist')
  if (fs.existsSync(distDir) && !isTest) {
    app.use(express.static(distDir))
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'))
    })
  }

  app.use(errorHandler)

  return app
}
