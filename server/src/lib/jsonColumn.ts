/**
 * The schema stores structured values as JSON text so the models stay portable
 * between SQLite and PostgreSQL. These helpers are the only place that parsing
 * happens, so a corrupt row degrades to a fallback instead of crashing a route.
 */
export function readJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export const writeJson = (value: unknown): string => JSON.stringify(value ?? null)
