import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiFetch } from '../lib/api'
import { formatRelativeDate } from '../lib/constants'
import { SkillGenomeRadar, type GenomeSkillPoint } from '../components/Visualizations'
import { Card, EmptyState, ErrorState, PageHeader, Pill, ProgressBar, SectionTitle, Skeleton } from './_ui'

interface Skill extends GenomeSkillPoint {
  skillId: string
  category: string
  estimatedProficiency: number | null
  evidenceCount: number
  latestEvidence: string | null
  lastRecordedAt: string | null
  recommendedAssessmentSlug: string | null
  recommendedAssessmentTitle: string | null
  history: Array<{ id: string; proficiency: number; confidence: string; source: string; evidence: string | null; recordedAt: string }>
}

interface GenomePayload {
  skills: Skill[]
  strongest: Skill[]
  weakest: Skill[]
  recommendedNext: Skill[]
  assessedCount: number
  estimatedCount: number
}

export default function SkillGenome() {
  const [selected, setSelected] = useState<string | undefined>()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['skills', 'genome'],
    queryFn: () => apiFetch<GenomePayload>('/api/skills'),
  })

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (error || !data) return <ErrorState message="Could not load your skill genome." onRetry={() => void refetch()} />

  const active = data.skills.find((s) => s.slug === selected) ?? null

  return (
    <div>
      <PageHeader
        eyebrow="Evidence"
        title="Skill Genome"
        description="Proficiency comes from assessments and graded work. Self-reported and estimated values are marked separately and never counted as verified."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-2xl font-extrabold" style={{ color: 'var(--accent-emerald)' }}>
            {data.assessedCount}
          </p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Assessed skills (verified)
          </p>
        </Card>
        <Card>
          <p className="text-2xl font-extrabold" style={{ color: 'var(--accent-amber)' }}>
            {data.estimatedCount}
          </p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Estimated or self-reported
          </p>
        </Card>
        <Card>
          <p className="text-2xl font-extrabold" style={{ color: 'var(--text-muted)' }}>
            {data.skills.length - data.assessedCount - data.estimatedCount}
          </p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            No evidence yet
          </p>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <Card>
          <SectionTitle>Proficiency map</SectionTitle>
          <SkillGenomeRadar skills={data.skills} selectedSlug={selected} onSelect={setSelected} />

          <ul className="mt-6 space-y-3">
            {data.skills.map((skill) => (
              <li key={skill.slug}>
                <button onClick={() => setSelected(skill.slug)} className="w-full text-left">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold">{skill.name}</span>
                    <span className="flex items-center gap-2">
                      <Pill
                        tone={
                          skill.assessedProficiency !== null
                            ? 'emerald'
                            : skill.proficiency > 0
                              ? 'amber'
                              : 'neutral'
                        }
                      >
                        {skill.assessedProficiency !== null ? 'assessed' : skill.confidence}
                      </Pill>
                      <span className="font-bold tabular-nums">{skill.proficiency}%</span>
                    </span>
                  </div>
                  <ProgressBar
                    percent={skill.proficiency}
                    color={skill.assessedProficiency !== null ? 'var(--accent-emerald)' : 'var(--accent-amber)'}
                  />
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-5">
          <Card>
            <SectionTitle>Strongest</SectionTitle>
            {data.strongest.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Nothing measured yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.strongest.map((s) => (
                  <li key={s.slug} className="flex items-center justify-between text-sm">
                    <span>{s.name}</span>
                    <span className="font-bold" style={{ color: 'var(--accent-emerald)' }}>
                      {s.proficiency}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <SectionTitle>Recommended next</SectionTitle>
            {data.recommendedNext.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Nothing to recommend.
              </p>
            ) : (
              <ul className="space-y-3">
                {data.recommendedNext.map((s) => (
                  <li key={s.slug}>
                    <p className="text-sm font-semibold">{s.name}</p>
                    {s.recommendedAssessmentSlug ? (
                      <Link
                        to={`/arena?assessment=${s.recommendedAssessmentSlug}`}
                        className="text-xs font-bold"
                        style={{ color: 'var(--accent-cyan)' }}
                      >
                        Verify with “{s.recommendedAssessmentTitle}” →
                      </Link>
                    ) : (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        No assessment available for this skill yet.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <SectionTitle>Evidence</SectionTitle>
            {!active ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Select a skill to see what its score is based on.
              </p>
            ) : active.history.length === 0 ? (
              <EmptyState
                icon="shield"
                title={`No evidence for ${active.name}`}
                body="This skill has never been measured, so it has no score to show."
              />
            ) : (
              <ol className="space-y-3">
                {active.history.map((h) => (
                  <li key={h.id} className="border-l-2 pl-3" style={{ borderColor: 'var(--accent-violet)' }}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">{h.proficiency}%</span>
                      <Pill tone={h.confidence === 'assessed' ? 'emerald' : 'amber'}>{h.confidence}</Pill>
                    </div>
                    {h.evidence && (
                      <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {h.evidence}
                      </p>
                    )}
                    <p className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {h.source} · {formatRelativeDate(h.recordedAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
