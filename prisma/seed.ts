/**
 * Seed script — idempotent, safe to re-run.
 *
 * Content lives in prisma/seed-data/content.json so the catalogue can change
 * without touching code. Two kinds of data are written:
 *
 *   Reference data  — skills and the Mentor question bank. Real application
 *                     data that every environment needs.
 *   Demo content    — courses, lessons and assessments. Written with
 *                     isDemoData: true and labelled "Demo data" in the UI, so a
 *                     seeded figure is never shown as a learner's own record.
 *
 * No learner progress is ever seeded: streaks, scores, skill proficiency and
 * activity all start empty and are produced only by real use.
 *
 * Run with: pnpm db:seed
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()
const here = dirname(fileURLToPath(import.meta.url))

type Content = {
  skills: Array<{ slug: string; name: string; category: string; description: string | null; position: number }>
  prompts: Array<{ subject: string; difficulty: string; question: string; rationale: string | null; position: number }>
  courses: Array<{
    slug: string
    title: string
    subtitle: string | null
    description: string
    track: string
    difficulty: string
    accentColor: string
    estimatedHours: number
    skills: string[]
    lessons: Array<{ slug: string; title: string; summary: string | null; content: string | null; kind: string; minutes: number; position: number }>
  }>
  assessments: Array<{
    slug: string
    title: string
    description: string
    kind: string
    difficulty: string
    topic: string
    timeLimitSec: number | null
    passingScore: number
    maxAttempts: number
    skills: string[]
    questions: Array<{
      kind: string
      prompt: string
      starterCode: string | null
      language: string | null
      options: unknown
      answer: unknown
      explanation: string | null
      points: number
      position: number
    }>
  }>
}

/**
 * Local development accounts. These are seeded fixtures with a published
 * password, not secrets: they exist only in a developer's own database and the
 * sign-in screen offers them as one-click logins. Never seed these in
 * production — `pnpm db:seed` is a development command.
 */
const DEMO_PASSWORD = 'LearnlyDemo2026!'
const DEMO_ACCOUNTS = [
  {
    email: 'alex@learnly.dev',
    handle: 'alexmorgan',
    displayName: 'Alex Morgan',
    role: 'student',
    headline: 'Demo account - seeded for local development',
    avatarColor: '#7c5cff',
  },
  {
    email: 'maya@learnly.dev',
    handle: 'mayalin',
    displayName: 'Dr. Maya Lin',
    role: 'mentor',
    headline: 'Demo mentor account - seeded for local development',
    avatarColor: '#22d3ee',
  },
  {
    email: 'admin@learnly.dev',
    handle: 'admin',
    displayName: 'Platform Admin',
    role: 'admin',
    headline: 'Demo admin account - seeded for local development',
    avatarColor: '#f59e0b',
  },
]

/**
 * Accounts are seeded with NO progress: no enrolments, attempts, skill readings
 * or activity. Every figure the dashboard shows must be earned by real use, so
 * a fresh database shows the Command Center's onboarding state rather than
 * invented telemetry.
 */

async function main() {
  const content = JSON.parse(readFileSync(join(here, 'seed-data', 'content.json'), 'utf8')) as Content

  console.log('Reference data')
  for (const skill of content.skills) {
    await prisma.skill.upsert({
      where: { slug: skill.slug },
      create: skill,
      update: { name: skill.name, category: skill.category, description: skill.description, position: skill.position },
    })
  }

  // The question bank is replaced wholesale; bookmarks cascade, so only do this
  // when the bank actually differs from what is stored.
  const existingPrompts = await prisma.mentorPrompt.count()
  if (existingPrompts !== content.prompts.length) {
    await prisma.mentorPrompt.deleteMany({})
    await prisma.mentorPrompt.createMany({ data: content.prompts })
  }
  console.log(`  ${content.skills.length} skills · ${content.prompts.length} mentor questions`)

  const skillRows = await prisma.skill.findMany({ select: { id: true, slug: true } })
  const skillId = new Map(skillRows.map((s) => [s.slug, s.id]))

  console.log('Demo content (isDemoData: true)')
  for (const course of content.courses) {
    const row = await prisma.course.upsert({
      where: { slug: course.slug },
      update: {
        title: course.title,
        subtitle: course.subtitle,
        description: course.description,
        track: course.track,
        difficulty: course.difficulty,
        accentColor: course.accentColor,
        estimatedHours: course.estimatedHours,
        publishedAt: new Date(),
      },
      create: {
        slug: course.slug,
        title: course.title,
        subtitle: course.subtitle,
        description: course.description,
        track: course.track,
        difficulty: course.difficulty,
        accentColor: course.accentColor,
        estimatedHours: course.estimatedHours,
        isDemoData: true,
        publishedAt: new Date(),
      },
    })

    for (const lesson of course.lessons) {
      await prisma.lesson.upsert({
        where: { courseId_slug: { courseId: row.id, slug: lesson.slug } },
        update: { title: lesson.title, summary: lesson.summary, content: lesson.content, kind: lesson.kind, minutes: lesson.minutes, position: lesson.position },
        create: { courseId: row.id, ...lesson },
      })
    }

    for (const slug of course.skills) {
      const id = skillId.get(slug)
      if (!id) continue
      await prisma.courseSkill.upsert({
        where: { courseId_skillId: { courseId: row.id, skillId: id } },
        update: {},
        create: { courseId: row.id, skillId: id },
      })
    }
  }

  for (const assessment of content.assessments) {
    const row = await prisma.assessment.upsert({
      where: { slug: assessment.slug },
      update: {
        title: assessment.title,
        description: assessment.description,
        kind: assessment.kind,
        difficulty: assessment.difficulty,
        topic: assessment.topic,
        timeLimitSec: assessment.timeLimitSec,
        passingScore: assessment.passingScore,
        maxAttempts: assessment.maxAttempts,
        publishedAt: new Date(),
      },
      create: {
        slug: assessment.slug,
        title: assessment.title,
        description: assessment.description,
        kind: assessment.kind,
        difficulty: assessment.difficulty,
        topic: assessment.topic,
        timeLimitSec: assessment.timeLimitSec,
        passingScore: assessment.passingScore,
        maxAttempts: assessment.maxAttempts,
        isDemoData: true,
        publishedAt: new Date(),
      },
    })

    // Questions are keyed by position within the assessment.
    const existing = await prisma.question.findMany({ where: { assessmentId: row.id }, select: { id: true, position: true } })
    const byPosition = new Map(existing.map((q) => [q.position, q.id]))

    for (const question of assessment.questions) {
      const data = {
        kind: question.kind,
        prompt: question.prompt,
        starterCode: question.starterCode,
        language: question.language,
        optionsJson: JSON.stringify(question.options ?? []),
        answerJson: JSON.stringify(question.answer ?? {}),
        explanation: question.explanation,
        points: question.points,
        position: question.position,
      }
      const id = byPosition.get(question.position)
      if (id) await prisma.question.update({ where: { id }, data })
      else await prisma.question.create({ data: { assessmentId: row.id, ...data } })
    }

    for (const slug of assessment.skills) {
      const id = skillId.get(slug)
      if (!id) continue
      await prisma.assessmentSkill.upsert({
        where: { assessmentId_skillId: { assessmentId: row.id, skillId: id } },
        update: {},
        create: { assessmentId: row.id, skillId: id },
      })
    }
  }

  const questionCount = content.assessments.reduce((n, a) => n + a.questions.length, 0)
  console.log(`  ${content.courses.length} learning paths · ${content.assessments.length} assessments · ${questionCount} questions`)

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12)
  for (const account of DEMO_ACCOUNTS) {
    await prisma.user.upsert({
      where: { email: account.email },
      update: { displayName: account.displayName, role: account.role, headline: account.headline },
      create: { ...account, passwordHash, weeklyHours: 10 },
    })
  }
  console.log(
    `  ${DEMO_ACCOUNTS.length} demo accounts (${DEMO_ACCOUNTS.map((a) => a.email).join(', ')}) ` +
      `password ${DEMO_PASSWORD} - no progress seeded`,
  )
  console.log('Done.')
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
