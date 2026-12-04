import { prisma } from '../lib/prisma.js'

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function computeStreak(dates: Date[]): number {
  if (dates.length === 0) return 0
  const days = new Set(dates.map(dateKey))
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)

  const todayKey = dateKey(today)
  const yesterday = new Date(today.getTime() - 86_400_000)
  const yesterdayKey = dateKey(yesterday)

  let cursor: Date
  if (days.has(todayKey)) {
    cursor = today
  } else if (days.has(yesterdayKey)) {
    cursor = yesterday
  } else {
    return 0
  }

  let streak = 0
  while (days.has(dateKey(cursor))) {
    streak += 1
    cursor = new Date(cursor.getTime() - 86_400_000)
  }
  return streak
}

export async function buildSkillGenome(userId: string) {
  const [allSkills, assessments, allPlatformAssessments] = await Promise.all([
    prisma.skill.findMany({ orderBy: { position: 'asc' } }),
    prisma.skillAssessment.findMany({
      where: { userId },
      orderBy: { recordedAt: 'desc' },
    }),
    prisma.assessment.findMany({
      where: { publishedAt: { not: null } },
      include: { skills: true },
    }),
  ])

  const bySkill = new Map<string, typeof assessments>()
  for (const row of assessments) {
    const list = bySkill.get(row.skillId) ?? []
    list.push(row)
    bySkill.set(row.skillId, list)
  }

  const genome = allSkills.map((skill) => {
    const history = bySkill.get(skill.id) ?? []
    const latestAssessed = history.find((h) => h.confidence === 'assessed') ?? null
    const latestAny = history[0] ?? null
    const matchingAssessment = allPlatformAssessments.find((a) =>
      a.skills.some((s) => s.skillId === skill.id),
    )

    return {
      skillId: skill.id,
      slug: skill.slug,
      name: skill.name,
      category: skill.category,
      description: skill.description,
      proficiency: latestAssessed?.proficiency ?? latestAny?.proficiency ?? 0,
      assessedProficiency: latestAssessed?.proficiency ?? null,
      estimatedProficiency: latestAny && latestAny.confidence !== 'assessed' ? latestAny.proficiency : null,
      confidence: latestAssessed ? 'assessed' : latestAny?.confidence ?? 'unassessed',
      evidenceCount: history.length,
      latestEvidence: latestAssessed?.evidence ?? latestAny?.evidence ?? null,
      lastRecordedAt: latestAny?.recordedAt ?? null,
      recommendedAssessmentSlug: matchingAssessment?.slug ?? null,
      recommendedAssessmentTitle: matchingAssessment?.title ?? null,
      history: history.slice(0, 8).reverse().map((h) => ({
        id: h.id,
        proficiency: h.proficiency,
        confidence: h.confidence,
        source: h.source,
        evidence: h.evidence,
        recordedAt: h.recordedAt,
      })),
    }
  })

  const scored = genome.filter((g) => g.proficiency > 0)
  const strongest = [...scored].sort((a, b) => b.proficiency - a.proficiency).slice(0, 3)
  const weakest = [...genome]
    .sort((a, b) => a.proficiency - b.proficiency)
    .slice(0, 3)
  const recommendedNext = genome
    .filter((g) => g.assessedProficiency === null || g.proficiency < 75)
    .sort((a, b) => a.proficiency - b.proficiency)
    .slice(0, 3)

  return {
    skills: genome,
    strongest,
    weakest,
    recommendedNext,
    assessedCount: genome.filter((g) => g.assessedProficiency !== null).length,
    estimatedCount: genome.filter(
      (g) => g.assessedProficiency === null && g.proficiency > 0,
    ).length,
  }
}

export async function buildDashboardAndAnalytics(userId: string) {
  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 6 * 86_400_000)
  sevenDaysAgo.setUTCHours(0, 0, 0, 0)

  const [
    user,
    enrollments,
    lessonProgress,
    activities,
    attempts,
    projects,
    upcomingMissions,
    activeGoal,
    availableAssessments,
    skillGenome,
    conversationsCount,
  ] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.enrollment.findMany({
      where: { userId, status: { in: ['active', 'completed'] } },
      include: {
        course: {
          include: {
            lessons: { orderBy: { position: 'asc' }, select: { id: true, title: true, slug: true, minutes: true } },
          },
        },
      },
      orderBy: { lastViewedAt: 'desc' },
    }),
    prisma.lessonProgress.findMany({ where: { userId } }),
    prisma.activityEvent.findMany({
      where: { userId },
      orderBy: { occurredAt: 'desc' },
      take: 120,
    }),
    prisma.quizAttempt.findMany({
      where: { userId, status: 'submitted' },
      include: { assessment: { select: { title: true, slug: true, topic: true, difficulty: true } } },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.project.findMany({
      where: { userId },
      include: { milestones: true },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.studyMission.findMany({
      where: { userId, status: 'scheduled', scheduledFor: { gte: new Date(now.getTime() - 86_400_000) } },
      orderBy: { scheduledFor: 'asc' },
      take: 6,
    }),
    prisma.learningGoal.findFirst({
      where: { userId, status: 'active' },
      include: { milestones: { orderBy: [{ stage: 'asc' }, { position: 'asc' }] } },
    }),
    prisma.assessment.findMany({
      where: { publishedAt: { not: null } },
      include: { questions: { select: { id: true } } },
      orderBy: { createdAt: 'asc' },
      take: 6,
    }),
    buildSkillGenome(userId),
    prisma.aiConversation.count({ where: { userId, archivedAt: null } }),
  ])

  const completedLessonIds = new Set(
    lessonProgress.filter((lp) => lp.status === 'completed').map((lp) => lp.lessonId),
  )

  const activePaths = enrollments.map((en) => {
    const totalLessons = en.course.lessons.length
    const completed = en.course.lessons.filter((l) => completedLessonIds.has(l.id)).length
    const pct = totalLessons > 0 ? Math.round((completed / totalLessons) * 100) : 0
    const nextLesson = en.course.lessons.find((l) => !completedLessonIds.has(l.id)) ?? null
    return {
      id: en.course.id,
      slug: en.course.slug,
      title: en.course.title,
      track: en.course.track,
      difficulty: en.course.difficulty,
      accentColor: en.course.accentColor,
      totalLessons,
      completedLessons: completed,
      progressPct: pct,
      nextLesson,
    }
  })

  // Weekly 7-day breakdown from actual ActivityEvent records
  const weeklySeries: Array<{ date: string; label: string; minutes: number; events: number }> = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000)
    const key = dateKey(d)
    const dayEvents = activities.filter((a) => dateKey(a.occurredAt) === key)
    const minutes = dayEvents.reduce((sum, a) => sum + a.minutes, 0)
    weeklySeries.push({
      date: key,
      label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      minutes,
      events: dayEvents.length,
    })
  }

  const weeklyMinutes = weeklySeries.reduce((sum, d) => sum + d.minutes, 0)
  const weeklyTargetMinutes = (user?.weeklyHours ?? 8) * 60
  const streakDays = computeStreak(activities.map((a) => a.occurredAt))

  const attemptedSlugs = new Set(attempts.map((a) => a.assessment.slug))
  const recommendedChallenges = availableAssessments
    .map((a) => ({
      id: a.id,
      slug: a.slug,
      title: a.title,
      topic: a.topic,
      difficulty: a.difficulty,
      kind: a.kind,
      questionCount: a.questions.length,
      attempted: attemptedSlugs.has(a.slug),
    }))
    .sort((a, b) => Number(a.attempted) - Number(b.attempted))
    .slice(0, 3)

  // Recommendations strictly derived from actual user state
  const recommendations: Array<{
    id: string
    kind: 'skill' | 'path' | 'challenge' | 'roadmap' | 'onboarding'
    title: string
    reason: string
    href: string
    cta: string
  }> = []

  if (enrollments.length === 0 && attempts.length === 0) {
    recommendations.push({
      id: 'start-first-path',
      kind: 'onboarding',
      title: 'Enroll in your first technical track',
      reason: 'You have 0 active learning paths. Choose a systems, backend, or AI track to begin tracking progress.',
      href: '/paths',
      cta: 'Browse Paths',
    })
  }

  for (const weak of skillGenome.recommendedNext.slice(0, 2)) {
    if (weak.recommendedAssessmentSlug) {
      recommendations.push({
        id: `verify-${weak.slug}`,
        kind: 'challenge',
        title: `Verify ${weak.name} via Challenge Arena`,
        reason:
          weak.assessedProficiency === null
            ? `${weak.name} currently has an unverified score (${weak.proficiency}% ${weak.confidence}). Complete "${weak.recommendedAssessmentTitle}" to earn an assessed rating.`
            : `${weak.name} is currently at ${weak.proficiency}%. Retake or advance with "${weak.recommendedAssessmentTitle}".`,
        href: `/arena?assessment=${weak.recommendedAssessmentSlug}`,
        cta: 'Open Challenge',
      })
    }
  }

  const nextPath = activePaths.find((p) => p.nextLesson)
  if (nextPath && nextPath.nextLesson) {
    recommendations.push({
      id: `continue-${nextPath.slug}`,
      kind: 'path',
      title: `Continue: ${nextPath.nextLesson.title}`,
      reason: `${nextPath.completedLessons}/${nextPath.totalLessons} lessons complete in ${nextPath.title}.`,
      href: `/paths?course=${nextPath.slug}`,
      cta: 'Resume Lesson',
    })
  }

  if (!activeGoal) {
    recommendations.push({
      id: 'create-roadmap',
      kind: 'roadmap',
      title: 'Generate an Adaptive Learning Roadmap',
      reason: 'Define your career goal and weekly study hours so milestones adapt to your progress.',
      href: '/paths?tab=roadmap',
      cta: 'Build Roadmap',
    })
  }

  const avgAssessmentScore =
    attempts.length > 0
      ? Math.round(
          attempts.reduce((s, a) => s + ((a.score ?? 0) / Math.max(a.maxScore, 1)) * 100, 0) /
            attempts.length,
        )
      : null

  return {
    stats: {
      streakDays,
      weeklyMinutes,
      weeklyTargetMinutes,
      activeCoursesCount: activePaths.filter((p) => p.progressPct < 100).length,
      completedCoursesCount: activePaths.filter((p) => p.progressPct === 100).length,
      completedLessonsCount: completedLessonIds.size,
      assessmentsCompletedCount: attempts.length,
      averageAssessmentScore: avgAssessmentScore,
      projectsCount: projects.length,
      conversationsCount,
    },
    weeklySeries,
    activePaths,
    recentActivity: activities.slice(0, 8),
    upcomingTasks: upcomingMissions,
    recommendedChallenges,
    recommendations: recommendations.slice(0, 4),
    recentProjects: projects.slice(0, 3).map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      status: p.status,
      stack: p.stack.split(',').map((s) => s.trim()).filter(Boolean),
      milestonesDone: p.milestones.filter((m) => m.status === 'done').length,
      milestonesTotal: p.milestones.length,
      updatedAt: p.updatedAt,
    })),
    skillSnapshot: skillGenome.skills.slice(0, 6),
    skillGenome,
    attemptsHistory: attempts.slice(0, 10).map((a) => ({
      id: a.id,
      title: a.assessment.title,
      topic: a.assessment.topic,
      score: a.score,
      maxScore: a.maxScore,
      passed: a.passed,
      submittedAt: a.submittedAt,
    })),
    activeGoal,
  }
}
