import { config as loadEnv } from 'dotenv'
import { z } from 'zod'

loadEnv()

const booleanish = z
  .string()
  .optional()
  .transform((value) => value === 'true' || value === '1')

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SECURE: booleanish,
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  // AI provider. Leaving AI_PROVIDER unset (or set to "demo") runs the mentor in
  // clearly-labelled demo mode; no network call is made and no response is ever
  // presented as if it came from a live model.
  AI_PROVIDER: z.enum(['anthropic', 'openai', 'openai-compatible', 'demo']).default('demo'),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().optional(),
  AI_BASE_URL: z.string().optional(),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(1600),
  AI_REQUESTS_PER_HOUR: z.coerce.number().int().positive().default(60),

  // Programming challenges are never executed in this process. Point this at an
  // external sandbox (for example a Piston or Judge0 deployment) to enable them.
  CODE_RUNNER_URL: z.string().optional(),
  CODE_RUNNER_TOKEN: z.string().optional(),
})

const parsed = schema.safeParse(process.env)

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
  throw new Error(`Invalid environment configuration:\n${issues.join('\n')}\n\nCopy .env.example to .env and fill it in.`)
}

export const env = parsed.data

export const isProduction = env.NODE_ENV === 'production'
export const isTest = env.NODE_ENV === 'test'

/** True when a real model provider is configured and usable. */
export const aiIsLive = env.AI_PROVIDER !== 'demo' && Boolean(env.AI_API_KEY)
