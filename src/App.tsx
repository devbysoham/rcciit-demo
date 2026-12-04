import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './context/AuthContext'
import { Shell } from './components/Shell'
import { OnboardingModal } from './components/OnboardingModal'
import { AuthPage } from './pages/AuthPage'

const CommandCenter = lazy(() => import('./pages/CommandCenter'))
const LearningPaths = lazy(() => import('./pages/LearningPaths'))
const Mentor = lazy(() => import('./pages/Mentor'))
const SkillGenome = lazy(() => import('./pages/SkillGenome'))
const Arena = lazy(() => import('./pages/Arena'))
const ProjectLab = lazy(() => import('./pages/ProjectLab'))
const Network = lazy(() => import('./pages/Network'))
const MissionCalendar = lazy(() => import('./pages/MissionCalendar'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Settings = lazy(() => import('./pages/Settings'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
})

function FullPageSpinner({ label }: { label: string }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div
          className="size-8 animate-spin rounded-full border-2 border-transparent"
          style={{ borderTopColor: 'var(--accent-violet)', borderRightColor: 'var(--accent-cyan)' }}
        />
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {label}
        </p>
      </div>
    </div>
  )
}

/** Routes behind the shell require a session; the server enforces this too. */
function Protected() {
  const { user, isLoading } = useAuth()

  if (isLoading) return <FullPageSpinner label="Restoring your session" />
  if (!user) return <Navigate to="/auth" replace />

  return (
    <Shell>
      <OnboardingModal />
      <Suspense fallback={<FullPageSpinner label="Loading workspace" />}>
        <Routes>
          <Route path="/" element={<CommandCenter />} />
          <Route path="/paths" element={<LearningPaths />} />
          <Route path="/mentor" element={<Mentor />} />
          <Route path="/skills" element={<SkillGenome />} />
          <Route path="/arena" element={<Arena />} />
          <Route path="/projects" element={<ProjectLab />} />
          <Route path="/network" element={<Network />} />
          <Route path="/calendar" element={<MissionCalendar />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Shell>
  )
}

function AuthRoute() {
  const { user, isLoading } = useAuth()
  if (isLoading) return <FullPageSpinner label="Checking session" />
  if (user) return <Navigate to="/" replace />
  return <AuthPage />
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<AuthRoute />} />
            <Route path="/*" element={<Protected />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
