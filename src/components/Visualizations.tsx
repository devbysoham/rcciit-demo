export interface WeeklyPoint {
  date: string
  label: string
  minutes: number
  events: number
}

export function WeeklyActivityChart({ series }: { series: WeeklyPoint[] }) {
  const maxMinutes = Math.max(60, ...series.map((d) => d.minutes))

  return (
    <div className="space-y-3">
      <div className="grid h-40 grid-cols-7 items-end gap-2 pt-4">
        {series.map((day) => {
          const heightPct = day.minutes > 0 ? Math.max(8, Math.round((day.minutes / maxMinutes) * 100)) : 4
          return (
            <div key={day.date} className="group flex h-full flex-col items-center justify-end gap-1.5">
              <span className="font-mono text-[10px] text-[var(--text-muted)] opacity-0 transition group-hover:opacity-100">
                {day.minutes}m
              </span>
              <div className="flex h-full w-full items-end justify-center">
                <div
                  title={`${day.date}: ${day.minutes} min (${day.events} events)`}
                  className={`w-full max-w-[34px] rounded-t-lg transition-all ${
                    day.minutes > 0
                      ? 'bg-gradient-to-t from-[#5b6cff] via-[#7c5cff] to-[#22d3ee]'
                      : 'bg-[var(--border-subtle)]'
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </div>
              <span className="font-mono text-[10px] text-[var(--text-secondary)]">{day.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export interface GenomeSkillPoint {
  slug: string
  name: string
  proficiency: number
  assessedProficiency: number | null
  confidence: string
}

export function SkillGenomeRadar({
  skills,
  selectedSlug,
  onSelect,
}: {
  skills: GenomeSkillPoint[]
  selectedSlug?: string
  onSelect?: (slug: string) => void
}) {
  const size = 340
  const center = size / 2
  const radius = 116
  const count = Math.max(skills.length, 3)

  const pointAt = (index: number, pct: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2
    const r = (pct / 100) * radius
    return {
      x: center + Math.cos(angle) * r,
      y: center + Math.sin(angle) * r,
    }
  }

  const totalPolygon = skills
    .map((s, idx) => {
      const p = pointAt(idx, s.proficiency)
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
    })
    .join(' ')

  const assessedPolygon = skills
    .map((s, idx) => {
      const p = pointAt(idx, s.assessedProficiency ?? 0)
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
    })
    .join(' ')

  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[340px]">
        {[25, 50, 75, 100].map((ring) => {
          const pts = skills
            .map((_, idx) => {
              const p = pointAt(idx, ring)
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
            })
            .join(' ')
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke="rgba(148,163,184,0.16)"
              strokeDasharray={ring === 100 ? undefined : '3 3'}
            />
          )
        })}

        {skills.map((s, idx) => {
          const outer = pointAt(idx, 100)
          const labelPt = pointAt(idx, 121)
          const dotPt = pointAt(idx, s.proficiency)
          const isSelected = selectedSlug === s.slug
          const isAssessed = s.confidence === 'assessed'
          return (
            <g
              key={s.slug}
              onClick={() => onSelect?.(s.slug)}
              className={onSelect ? 'cursor-pointer' : undefined}
            >
              <line
                x1={center}
                y1={center}
                x2={outer.x}
                y2={outer.y}
                stroke="rgba(148,163,184,0.16)"
              />
              <circle
                cx={dotPt.x}
                cy={dotPt.y}
                r={isSelected ? 5.5 : 3.8}
                fill={isAssessed ? '#22d3ee' : '#7c5cff'}
                stroke="#060913"
                strokeWidth="1.5"
              />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="9.5"
                fontWeight={isSelected ? '700' : '500'}
                fill={isSelected ? '#22d3ee' : 'currentColor'}
                className="text-[var(--text-secondary)]"
              >
                {s.name.split(' ')[0]}
              </text>
            </g>
          )
        })}

        {skills.length >= 3 && (
          <>
            <polygon
              points={totalPolygon}
              fill="rgba(124, 92, 255, 0.16)"
              stroke="#7c5cff"
              strokeWidth="1.75"
              strokeDasharray="4 3"
            />
            <polygon
              points={assessedPolygon}
              fill="rgba(34, 211, 238, 0.22)"
              stroke="#22d3ee"
              strokeWidth="2"
            />
          </>
        )}
      </svg>

      <div className="mt-1 flex flex-wrap items-center justify-center gap-4 text-[11px] text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#22d3ee]" />
          Assessed (verified quiz)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border border-[#7c5cff] bg-[#7c5cff]/30" />
          Estimated / self-reported
        </span>
      </div>
    </div>
  )
}
