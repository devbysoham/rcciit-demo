import { beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma } from '../src/lib/prisma.js'

const app = createApp()

describe('Learnly 2.0 Backend Integration', () => {
  const unique = Date.now().toString(36)
  const testEmail = `test.${unique}@learnly.dev`
  const testHandle = `tester_${unique}`

  beforeAll(async () => {
    const count = await prisma.skill.count()
    expect(count).toBeGreaterThanOrEqual(10)
  })

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const res = await request(app).get('/api/dashboard')
    expect(res.status).toBe(401)
  })

  it('registers a new user with zero fabricated progress, updates onboarding, and blocks admin routes', async () => {
    const agent = request.agent(app)

    const reg = await agent.post('/api/auth/register').send({
      email: testEmail,
      password: 'StrongPassword2026!',
      displayName: 'Test Engineer',
      handle: testHandle,
      headline: 'Systems Learner',
    })
    expect(reg.status).toBe(201)
    expect(reg.body.user.role).toBe('student')

    // Dashboard must reflect actual zero records for new user
    const dash = await agent.get('/api/dashboard')
    expect(dash.status).toBe(200)
    expect(dash.body.stats.streakDays).toBe(0)
    expect(dash.body.stats.completedLessonsCount).toBe(0)
    expect(dash.body.stats.activeCoursesCount).toBe(0)
    expect(dash.body.stats.assessmentsCompletedCount).toBe(0)

    // Complete onboarding
    const onboard = await agent.post('/api/auth/onboarding').send({
      headline: 'Backend & Distributed Systems',
      weeklyHours: 10,
      careerTrack: 'Backend Architect',
      skillRatings: [{ slug: 'programming', proficiency: 40 }],
    })
    expect(onboard.status).toBe(200)
    expect(onboard.body.user.onboardedAt).toBeTruthy()

    // Student cannot access admin audit logs or mentor moderation
    const adminRes = await agent.get('/api/admin/audit-logs')
    expect(adminRes.status).toBe(403)

    // Create and retrieve a project
    const proj = await agent.post('/api/projects').send({
      title: 'Mini Raft Engine',
      stack: 'TypeScript,Vitest',
      status: 'building',
      visibility: 'private',
    })
    expect(proj.status).toBe(201)
    const listProj = await agent.get('/api/projects')
    expect(listProj.body.projects.some((p: { id: string }) => p.id === proj.body.project.id)).toBe(true)

    // Clean up test user
    await prisma.user.delete({ where: { id: reg.body.user.id } })
  })

  it('grades assessments server-side, prevents duplicate submission, and updates assessed Skill Genome', async () => {
    const agent = request.agent(app)
    const login = await agent.post('/api/auth/login').send({
      email: 'alex@learnly.dev',
      password: 'LearnlyDemo2026!',
    })
    expect(login.status).toBe(200)

    const assessmentRes = await agent.get('/api/arena/assessments/security-web-tls-debug')
    expect(assessmentRes.status).toBe(200)
    const questions = assessmentRes.body.assessment.questions as Array<{
      id: string
      kind: string
      answerJson?: unknown
    }>
    // Never leak answerJson to client
    expect(questions[0].answerJson).toBeUndefined()

    const startRes = await agent.post('/api/arena/assessments/security-web-tls-debug/attempts')
    expect([200, 201]).toContain(startRes.status)
    const attemptId = startRes.body.attempt.id as string

    const key = `idem-${Date.now()}`
    const submitRes = await agent.post(`/api/arena/attempts/${attemptId}/submit`).send({
      idempotencyKey: key,
      answers: [
        { questionId: questions[0].id, selectedOptionId: 'a' },
        { questionId: questions[1].id, selectedOptionIds: ['a', 'b', 'd'] },
        { questionId: questions[2].id, text: 'Ephemeral keys provide forward secrecy for past sessions.' },
      ],
    })
    expect(submitRes.status).toBe(200)
    expect(submitRes.body.percentage).toBe(100)
    expect(submitRes.body.attempt.passed).toBe(true)

    // Duplicate idempotency key returns deduplicated attempt cleanly
    const dupRes = await agent.post(`/api/arena/attempts/${attemptId}/submit`).send({
      idempotencyKey: key,
      answers: [{ questionId: questions[0].id, selectedOptionId: 'b' }],
    })
    expect(dupRes.status).toBe(200)
    expect(dupRes.body.deduplicated).toBe(true)

    // Skill Genome now shows security as 'assessed'
    const genomeRes = await agent.get('/api/skills')
    const secSkill = (genomeRes.body.skills as Array<{ slug: string; confidence: string }>).find(
      (s) => s.slug === 'security',
    )
    expect(secSkill?.confidence).toBe('assessed')
  })

  it('streams demo AI Mentor responses clearly marked as sample demo mode and checks mentor RBAC', async () => {
    const agent = request.agent(app)
    await agent.post('/api/auth/login').send({
      email: 'maya@learnly.dev',
      password: 'LearnlyDemo2026!',
    })

    const statusRes = await agent.get('/api/mentor/status')
    expect(statusRes.status).toBe(200)
    expect(statusRes.body.isLive).toBe(false)
    expect(statusRes.body.provider).toBe('demo')

    const convRes = await agent.post('/api/mentor/conversations').send({
      mode: 'concept',
      subject: 'computer-science',
      difficulty: 'intermediate',
    })
    expect(convRes.status).toBe(201)

    const streamRes = await agent
      .post(`/api/mentor/conversations/${convRes.body.conversation.id}/messages`)
      .send({ content: 'How does virtual memory work?' })
    expect(streamRes.status).toBe(200)
    expect(streamRes.text).toContain('Sample Demo Response')

    // Mentor can moderate discussions (unlike student)
    const discs = await agent.get('/api/network/discussions')
    const firstId = discs.body.discussions[0].id as string
    const modRes = await agent
      .patch(`/api/network/discussions/${firstId}/moderate`)
      .send({ status: 'answered', reason: 'Verified answer' })
    expect(modRes.status).toBe(200)
  })
})
