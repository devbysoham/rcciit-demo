/**
 * Values that would be Prisma enums on PostgreSQL. They live here so SQLite and
 * PostgreSQL share one schema, and so Zod and the UI agree on the same strings.
 */
export const ROLES = ['student', 'mentor', 'admin'] as const
export type Role = (typeof ROLES)[number]

export const MENTOR_MODES = ['concept', 'build', 'debug', 'interview', 'research', 'quiz'] as const
export type MentorMode = (typeof MENTOR_MODES)[number]

export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced', 'research'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export const SUBJECTS = [
  'computer-science',
  'programming',
  'dsa',
  'artificial-intelligence',
  'machine-learning',
  'deep-learning',
  'mathematics',
  'physics',
  'quantum-computing',
  'cybersecurity',
  'web-development',
  'backend-engineering',
  'databases',
  'cloud-computing',
  'networking',
  'operating-systems',
  'system-design',
  'robotics',
  'research-papers',
] as const
export type Subject = (typeof SUBJECTS)[number]

export const SUBJECT_LABELS: Record<Subject, string> = {
  'computer-science': 'Computer Science',
  programming: 'Programming',
  dsa: 'Data Structures & Algorithms',
  'artificial-intelligence': 'Artificial Intelligence',
  'machine-learning': 'Machine Learning',
  'deep-learning': 'Deep Learning',
  mathematics: 'Mathematics',
  physics: 'Physics',
  'quantum-computing': 'Quantum Computing',
  cybersecurity: 'Cybersecurity',
  'web-development': 'Web Development',
  'backend-engineering': 'Backend Engineering',
  databases: 'Databases',
  'cloud-computing': 'Cloud Computing',
  networking: 'Networking',
  'operating-systems': 'Operating Systems',
  'system-design': 'System Design',
  robotics: 'Robotics',
  'research-papers': 'Research Papers',
}

export const SKILL_CATEGORIES = [
  'programming',
  'algorithms',
  'frontend',
  'backend',
  'database',
  'ai-ml',
  'mathematics',
  'security',
  'systems',
  'cloud-devops',
] as const
export type SkillCategory = (typeof SKILL_CATEGORIES)[number]

export const CONFIDENCE = ['assessed', 'estimated', 'self_reported'] as const
export type Confidence = (typeof CONFIDENCE)[number]

export const QUESTION_KINDS = ['single_choice', 'multi_choice', 'short_answer', 'code'] as const
export const ASSESSMENT_KINDS = ['quiz', 'programming', 'debugging', 'short_answer'] as const
export const PROJECT_STATUSES = ['planning', 'building', 'shipped', 'archived'] as const
export const DISCUSSION_CATEGORIES = ['help', 'showcase', 'career', 'theory', 'tooling'] as const
