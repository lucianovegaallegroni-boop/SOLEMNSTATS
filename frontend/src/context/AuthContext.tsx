import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

const LAST_ACTIVITY_KEY = 'solemnstats:last-activity'
const SESSION_STARTED_KEY = 'solemnstats:session-started'

const idleMinutes = Number(import.meta.env.VITE_SESSION_IDLE_MINUTES) || 30
const maxHours = Number(import.meta.env.VITE_SESSION_MAX_HOURS) || 8

export const SESSION_IDLE_TIMEOUT_MS = Math.max(1, idleMinutes) * 60 * 1000
export const SESSION_MAX_LIFETIME_MS = Math.max(1, maxHours) * 60 * 60 * 1000
const ACTIVITY_THROTTLE_MS = 15 * 1000
const CHECK_INTERVAL_MS = 15 * 1000

export type SessionExpiredReason = 'inactivity' | 'max_age' | 'expired' | null

const ADMIN_USER_IDS = new Set([
    '312cfd99-5941-4d9e-85e1-0cabbc263f4d', // SerSupremo
])

export function hasAdminRole(user: User | null | undefined): boolean {
    if (!user) return false
    if (ADMIN_USER_IDS.has(user.id)) return true

    const appRole =
        typeof user.app_metadata?.role === 'string'
            ? user.app_metadata.role.trim().toLowerCase()
            : ''
    if (appRole === 'admin') return true

    const appRoles = Array.isArray(user.app_metadata?.roles)
        ? user.app_metadata.roles
        : []
    if (
        appRoles.some(
            (r: unknown) => typeof r === 'string' && r.trim().toLowerCase() === 'admin'
        )
    ) {
        return true
    }

    const userRole =
        typeof user.user_metadata?.role === 'string'
            ? user.user_metadata.role.trim().toLowerCase()
            : ''
    return userRole === 'admin'
}

function readTimestamp(key: string): number | null {
    try {
        const raw = window.localStorage.getItem(key)
        if (!raw) return null
        const parsed = Number(raw)
        return Number.isFinite(parsed) && parsed > 0 ? parsed : null
    } catch {
        return null
    }
}

function writeTimestamp(key: string, value: number): void {
    try {
        window.localStorage.setItem(key, String(value))
    } catch {
        // ignore storage restrictions
    }
}

function clearSessionTimestamps(): void {
    try {
        window.localStorage.removeItem(LAST_ACTIVITY_KEY)
        window.localStorage.removeItem(SESSION_STARTED_KEY)
    } catch {
        // ignore storage restrictions
    }
}

function evaluateTimeout(now: number): SessionExpiredReason {
    const lastActivity = readTimestamp(LAST_ACTIVITY_KEY)
    if (lastActivity && now - lastActivity >= SESSION_IDLE_TIMEOUT_MS) {
        return 'inactivity'
    }

    const sessionStarted = readTimestamp(SESSION_STARTED_KEY)
    if (sessionStarted && now - sessionStarted >= SESSION_MAX_LIFETIME_MS) {
        return 'max_age'
    }

    return null
}

interface AuthContextType {
    session: Session | null
    user: User | null
    isAdmin: boolean
    loading: boolean
    sessionExpiredReason: SessionExpiredReason
    clearSessionExpiredReason: () => void
    signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
    session: null,
    user: null,
    isAdmin: false,
    loading: true,
    sessionExpiredReason: null,
    clearSessionExpiredReason: () => {},
    signOut: async () => {},
})

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    const [session, setSession] = useState<Session | null>(null)
    const [user, setUser] = useState<User | null>(null)
    const [loading, setLoading] = useState(true)
    const [sessionExpiredReason, setSessionExpiredReason] =
        useState<SessionExpiredReason>(null)

    const lastWriteRef = useRef<number>(0)
    const expiringRef = useRef<boolean>(false)

    const expireSession = useCallback(async (reason: Exclude<SessionExpiredReason, null>) => {
        if (expiringRef.current) return
        expiringRef.current = true
        try {
            clearSessionTimestamps()
            await supabase.auth.signOut()
            setSession(null)
            setUser(null)
            setSessionExpiredReason(reason)
        } finally {
            expiringRef.current = false
        }
    }, [])

    const signOut = useCallback(async () => {
        clearSessionTimestamps()
        setSessionExpiredReason(null)
        await supabase.auth.signOut()
    }, [])

    const clearSessionExpiredReason = useCallback(() => {
        setSessionExpiredReason(null)
    }, [])

    useEffect(() => {
        let mounted = true

        supabase.auth.getSession().then(async ({ data: { session: initialSession } }) => {
            if (!mounted) return

            if (initialSession) {
                const now = Date.now()
                const reason = evaluateTimeout(now)
                if (reason) {
                    await expireSession(reason)
                    if (mounted) setLoading(false)
                    return
                }

                if (!readTimestamp(SESSION_STARTED_KEY)) {
                    writeTimestamp(SESSION_STARTED_KEY, now)
                }
                writeTimestamp(LAST_ACTIVITY_KEY, now)
                lastWriteRef.current = now
            }

            setSession(initialSession)
            setUser(initialSession?.user ?? null)
            setLoading(false)
        })

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((event, nextSession) => {
            if (!mounted) return

            if (event === 'SIGNED_IN' && nextSession) {
                const now = Date.now()
                writeTimestamp(SESSION_STARTED_KEY, now)
                writeTimestamp(LAST_ACTIVITY_KEY, now)
                lastWriteRef.current = now
                setSessionExpiredReason(null)
            } else if (event === 'SIGNED_OUT') {
                clearSessionTimestamps()
            }

            setSession(nextSession)
            setUser(nextSession?.user ?? null)
            setLoading(false)
        })

        return () => {
            mounted = false
            subscription.unsubscribe()
        }
    }, [expireSession])

    // Active session idle + absolute timeout watcher (synced across tabs)
    useEffect(() => {
        if (!session) return

        const checkSessionTimeout = () => {
            const now = Date.now()
            const reason = evaluateTimeout(now)
            if (reason) {
                expireSession(reason)
                return
            }

            if (
                typeof session.expires_at === 'number' &&
                session.expires_at * 1000 <= now
            ) {
                supabase.auth.refreshSession().then(({ data, error }) => {
                    if (error || !data.session) {
                        expireSession('expired')
                    }
                })
            }
        }

        const recordActivity = () => {
            const now = Date.now()
            const reason = evaluateTimeout(now)
            if (reason) {
                expireSession(reason)
                return
            }
            if (now - lastWriteRef.current >= ACTIVITY_THROTTLE_MS) {
                writeTimestamp(LAST_ACTIVITY_KEY, now)
                lastWriteRef.current = now
            }
        }

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                checkSessionTimeout()
            }
        }

        const handleStorage = (e: StorageEvent) => {
            if (e.key === LAST_ACTIVITY_KEY && e.newValue === null) {
                checkSessionTimeout()
            }
        }

        const activityEvents: (keyof WindowEventMap)[] = [
            'pointerdown',
            'keydown',
            'scroll',
            'touchstart',
        ]
        activityEvents.forEach((evt) =>
            window.addEventListener(evt, recordActivity, { passive: true })
        )
        window.addEventListener('focus', checkSessionTimeout)
        window.addEventListener('storage', handleStorage)
        document.addEventListener('visibilitychange', handleVisibilityChange)

        const intervalId = window.setInterval(checkSessionTimeout, CHECK_INTERVAL_MS)

        return () => {
            window.clearInterval(intervalId)
            activityEvents.forEach((evt) =>
                window.removeEventListener(evt, recordActivity)
            )
            window.removeEventListener('focus', checkSessionTimeout)
            window.removeEventListener('storage', handleStorage)
            document.removeEventListener('visibilitychange', handleVisibilityChange)
        }
    }, [session, expireSession])

    const isAdmin = hasAdminRole(user)

    return (
        <AuthContext.Provider
            value={{
                session,
                user,
                isAdmin,
                loading,
                sessionExpiredReason,
                clearSessionExpiredReason,
                signOut,
            }}
        >
            {!loading ? (
                children
            ) : (
                <div className="flex items-center justify-center min-h-screen bg-background-dark text-white">
                    <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
                </div>
            )}
        </AuthContext.Provider>
    )
}

export const useAuth = () => useContext(AuthContext)
