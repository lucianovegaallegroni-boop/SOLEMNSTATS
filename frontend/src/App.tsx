import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider, useToast } from './context/ToastContext'

const RAIL_EXPANDED_STORAGE_KEY = 'solemnstats:rail-expanded'
const PRIVATE_ROUTE_PREFIXES = ['/decks', '/import', '/edit-deck', '/profile']

function AppShell() {
  const { user, isAdmin, loading, sessionExpiredReason, clearSessionExpiredReason } = useAuth()
  const { showToast } = useToast()
  const location = useLocation()
  const navigate = useNavigate()

  const [railExpanded, setRailExpanded] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(RAIL_EXPANDED_STORAGE_KEY)
      return saved === null ? true : saved === 'true'
    } catch {
      return true
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(RAIL_EXPANDED_STORAGE_KEY, String(railExpanded))
    } catch {
      // ignore storage errors
    }
  }, [railExpanded])

  // Notify user on automatic session timeout
  useEffect(() => {
    if (!sessionExpiredReason) return
    const message =
      sessionExpiredReason === 'inactivity'
        ? 'Your session timed out due to inactivity. Please sign in again.'
        : sessionExpiredReason === 'max_age'
        ? 'Your session reached its maximum duration. Please sign in again.'
        : 'Your session has expired. Please sign in again.'
    showToast(message, 'info')
    clearSessionExpiredReason()
  }, [sessionExpiredReason, showToast, clearSessionExpiredReason])

  // Protect private and admin-only routes when logged out or after timeout
  useEffect(() => {
    if (loading) return
    const path = location.pathname
    const isPrivateRoute = PRIVATE_ROUTE_PREFIXES.some(
      (prefix) => path === prefix || path.startsWith(`${prefix}/`)
    )
    if (isPrivateRoute && !user) {
      navigate('/login', { replace: true })
      return
    }
    if ((path === '/lobby' || path.startsWith('/lobby/')) && !isAdmin) {
      navigate('/', { replace: true })
    }
  }, [loading, user, isAdmin, location.pathname, navigate])

  return (
    <div className="bg-background-dark text-slate-100 font-sans min-h-screen flex flex-col relative overflow-x-hidden max-w-[100vw]">
      <Navbar
        railExpanded={railExpanded}
        onToggleRail={() => setRailExpanded((prev) => !prev)}
      />

      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-250 ease-out ${
          railExpanded ? 'md:pl-[256px]' : 'md:pl-[92px]'
        }`}
      >
        <div className="flex-1 flex flex-col min-w-0">
          <Outlet />
        </div>
        <Footer />
      </div>

      {/* Subtle architectural hairline grid backdrop */}
      <div className="fixed inset-0 pointer-events-none -z-10 tactical-grid opacity-60 [mask-image:radial-gradient(ellipse_70%_55%_at_50%_0%,#000_25%,transparent_100%)]" />
    </div>
  )
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </AuthProvider>
    </MotionConfig>
  )
}

export default App
