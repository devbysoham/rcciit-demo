import rateLimit from 'express-rate-limit'
import { env, isTest } from '../config/env.js'

const disabled = isTest

const make = (windowMs: number, max: number, message: string) =>
  rateLimit({
    windowMs,
    limit: disabled ? 0 : max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => disabled,
    handler: (_req, res) => res.status(429).json({ error: { code: 'rate_limited', message } }),
  })

export const generalLimiter = make(60_000, 300, 'Too many requests. Slow down for a minute.')

export const authLimiter = make(
  15 * 60_000,
  20,
  'Too many sign-in attempts. Try again in a few minutes.',
)

export const aiLimiter = make(
  60 * 60_000,
  env.AI_REQUESTS_PER_HOUR,
  'You have reached the hourly AI Mentor limit. Try again later.',
)
