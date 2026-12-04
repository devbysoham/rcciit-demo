export const SUBJECTS = [
  { value: 'computer-science', label: 'Computer Science' },
  { value: 'programming', label: 'Programming' },
  { value: 'dsa', label: 'Data Structures & Algorithms' },
  { value: 'artificial-intelligence', label: 'Artificial Intelligence' },
  { value: 'machine-learning', label: 'Machine Learning' },
  { value: 'deep-learning', label: 'Deep Learning' },
  { value: 'mathematics', label: 'Mathematics' },
  { value: 'physics', label: 'Physics' },
  { value: 'quantum-computing', label: 'Quantum Computing' },
  { value: 'cybersecurity', label: 'Cybersecurity' },
  { value: 'web-development', label: 'Web Development' },
  { value: 'backend-engineering', label: 'Backend Engineering' },
  { value: 'databases', label: 'Databases' },
  { value: 'cloud-computing', label: 'Cloud Computing' },
  { value: 'networking', label: 'Networking' },
  { value: 'operating-systems', label: 'Operating Systems' },
  { value: 'system-design', label: 'System Design' },
  { value: 'robotics', label: 'Robotics' },
  { value: 'research-papers', label: 'Research Papers' },
] as const

export const SUBJECT_LABEL_MAP: Record<string, string> = Object.fromEntries(
  SUBJECTS.map((s) => [s.value, s.label]),
)

export const MENTOR_MODES = [
  { value: 'concept', label: 'Concept', desc: 'Theory, equations & mental models' },
  { value: 'build', label: 'Build', desc: 'Step-by-step practical code' },
  { value: 'debug', label: 'Debug', desc: 'Root-cause errors & fixes' },
  { value: 'interview', label: 'Interview', desc: 'Mock questions & evaluation' },
  { value: 'research', label: 'Research', desc: 'Papers & mathematical models' },
  { value: 'quiz', label: 'Quiz', desc: 'Interactive topic assessment' },
] as const

export const DIFFICULTIES = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
  { value: 'research', label: 'Research level' },
] as const

export function formatMinutes(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes}m`
  const hrs = (totalMinutes / 60).toFixed(1).replace(/\.0$/, '')
  return `${hrs}h`
}

export function formatRelativeDate(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso
  const diffMs = Date.now() - date.getTime()
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}
