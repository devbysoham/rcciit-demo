import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../lib/api'

export interface UserProfile {
  id: string
  email: string
  displayName: string
  handle: string
  role: 'student' | 'mentor' | 'admin'
  avatarColor: string
  headline: string | null
  bio: string | null
  githubUrl: string | null
  websiteUrl: string | null
  theme: 'dark' | 'light' | 'system'
  weeklyHours: number
  onboardedAt: string | null
  createdAt: string
}

interface AuthContextValue {
  user: UserProfile | null
  isLoading: boolean
  resolvedTheme: 'dark' | 'light'
  setThemeLocal: (theme: 'dark' | 'light' | 'system') => void
  login: (email: string, password: string) => Promise<UserProfile>
  register: (payload: {
    email: string
    password: string
    displayName: string
    handle: string
    headline?: string
  }) => Promise<UserProfile>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [localTheme, setLocalTheme] = useState<'dark' | 'light' | 'system'>(() => {
    const saved = localStorage.getItem('learnly-theme')
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
    return 'dark'
  })

  const { data, isLoading } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        const res = await apiFetch<{ user: UserProfile }>('/api/auth/me')
        return res.user
      } catch {
        return null
      }
    },
    retry: false,
    staleTime: 60_000,
  })

  const user = data ?? null

  useEffect(() => {
    if (user?.theme) {
      setLocalTheme(user.theme)
      localStorage.setItem('learnly-theme', user.theme)
    }
  }, [user?.theme])

  const resolvedTheme: 'dark' | 'light' =
    localTheme === 'system'
      ? window.matchMedia?.('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
      : localTheme

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme)
  }, [resolvedTheme])

  const setThemeLocal = (theme: 'dark' | 'light' | 'system') => {
    setLocalTheme(theme)
    localStorage.setItem('learnly-theme', theme)
  }

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    queryClient.setQueryData(['auth', 'me'], res.user)
    await queryClient.invalidateQueries()
    return res.user
  }

  const register = async (payload: {
    email: string
    password: string
    displayName: string
    handle: string
    headline?: string
  }) => {
    const res = await apiFetch<{ user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    queryClient.setQueryData(['auth', 'me'], res.user)
    await queryClient.invalidateQueries()
    return res.user
  }

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' })
    } finally {
      queryClient.setQueryData(['auth', 'me'], null)
      queryClient.clear()
    }
  }

  const refreshUser = async () => {
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        resolvedTheme,
        setThemeLocal,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
