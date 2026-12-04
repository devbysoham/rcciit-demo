import { env } from '../config/env.js'
import { logger } from '../lib/logger.js'

export interface CodeSubmissionInput {
  language: string
  sourceCode: string
  tests: Array<{ input: string; expected: string }>
}

export interface CodeExecutionResult {
  executed: boolean
  status: 'passed' | 'failed' | 'pending_review' | 'sandbox_error'
  passedCount: number
  totalCount: number
  message: string
}

/**
 * Secure code execution abstraction.
 * Student code is NEVER evaluated inside the Express server process.
 * When CODE_RUNNER_URL is configured, we forward code to the external sandbox;
 * otherwise we store the submission cleanly with `pending_review`.
 */
export async function evaluateCodeSubmission(
  input: CodeSubmissionInput,
): Promise<CodeExecutionResult> {
  if (!env.CODE_RUNNER_URL) {
    return {
      executed: false,
      status: 'pending_review',
      passedCount: 0,
      totalCount: input.tests.length,
      message:
        'External code execution sandbox (CODE_RUNNER_URL) is not configured. Your code has been recorded securely for mentor review.',
    }
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8_000)
    const response = await fetch(env.CODE_RUNNER_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(env.CODE_RUNNER_TOKEN ? { Authorization: `Bearer ${env.CODE_RUNNER_TOKEN}` } : {}),
      },
      body: JSON.stringify({
        language: input.language,
        sourceCode: input.sourceCode,
        tests: input.tests,
      }),
    })
    clearTimeout(timeout)

    if (!response.ok) {
      return {
        executed: false,
        status: 'sandbox_error',
        passedCount: 0,
        totalCount: input.tests.length,
        message: `External sandbox returned HTTP ${response.status}. Solution saved for review.`,
      }
    }

    const data = (await response.json()) as {
      passed?: boolean
      passedCount?: number
      totalCount?: number
      message?: string
    }
    const passedCount = Number(data.passedCount ?? 0)
    const totalCount = Number(data.totalCount ?? input.tests.length)
    return {
      executed: true,
      status: data.passed ? 'passed' : 'failed',
      passedCount,
      totalCount,
      message: data.message ?? `Passed ${passedCount}/${totalCount} sandbox test cases.`,
    }
  } catch (err) {
    logger.warn({ err }, 'External code sandbox unreachable')
    return {
      executed: false,
      status: 'sandbox_error',
      passedCount: 0,
      totalCount: input.tests.length,
      message: 'External code sandbox was unreachable. Solution saved securely for review.',
    }
  }
}
