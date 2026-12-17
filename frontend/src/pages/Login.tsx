import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import * as CryptoJS from 'crypto-js'
import {
    AlertCircle,
    ArrowRight,
    Eye,
    EyeOff,
    Lock,
    Mail,
    Sparkles,
    User,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'
import { EASE_OUT, SPRING_TACTILE } from '../components/motion/MotionPrimitives'

const LIQUID_TRANSITION = {
    duration: 0.72,
    ease: [0.65, 0, 0.35, 1] as [number, number, number, number],
}

// Organic SVG wave curves for the trailing/leading edge of the sliding panel
const RIGHT_WAVE_FILL_IDLE =
    'M0,0 L48,0 C74,110 22,205 56,315 C84,415 30,500 46,600 L0,600 Z'
const RIGHT_WAVE_FILL_STRETCH =
    'M0,0 L48,0 C115,120 82,225 112,320 C120,420 88,510 46,600 L0,600 Z'
const RIGHT_WAVE_STROKE_IDLE =
    'M48,0 C74,110 22,205 56,315 C84,415 30,500 46,600'
const RIGHT_WAVE_STROKE_STRETCH =
    'M48,0 C115,120 82,225 112,320 C120,420 88,510 46,600'

const LEFT_WAVE_FILL_IDLE =
    'M120,0 L72,0 C46,110 98,205 64,315 C36,415 90,500 74,600 L120,600 Z'
const LEFT_WAVE_FILL_STRETCH =
    'M120,0 L72,0 C5,120 38,225 8,320 C0,420 32,510 74,600 L120,600 Z'
const LEFT_WAVE_STROKE_IDLE =
    'M72,0 C46,110 98,205 64,315 C36,415 90,500 74,600'
const LEFT_WAVE_STROKE_STRETCH =
    'M72,0 C5,120 38,225 8,320 C0,420 32,510 74,600'

export default function Login() {
    const [loading, setLoading] = useState(false)
    const [email, setEmail] = useState('')
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [isSignUp, setIsSignUp] = useState(false)
    const [errorMsg, setErrorMsg] = useState<string | null>(null)
    const [waveCycle, setWaveCycle] = useState(0)

    const navigate = useNavigate()
    const { showToast } = useToast()

    const switchMode = (nextSignUp: boolean) => {
        if (nextSignUp === isSignUp) return
        setErrorMsg(null)
        setIsSignUp(nextSignUp)
        setWaveCycle((c) => c + 1)
    }

    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault()
        setErrorMsg(null)

        if (isSignUp && password !== confirmPassword) {
            setErrorMsg('Passwords do not match.')
            return
        }

        setLoading(true)

        try {
            if (isSignUp) {
                const { error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        data: { username },
                        emailRedirectTo: `${window.location.origin}/login`,
                    },
                })
                if (error) throw error
                showToast('Check your email for the confirmation link!', 'success')
                switchMode(false)
            } else {
                const secretKey = import.meta.env.VITE_AES_SECRET_KEY
                if (!secretKey) throw new Error('Encryption configuration missing')

                const payload = JSON.stringify({ email, password })
                const encrypted = CryptoJS.AES.encrypt(payload, secretKey).toString()

                const response = await fetch(
                    `${import.meta.env.VITE_API_BASE_URL || ''}/api/login`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ payload: encrypted }),
                    }
                )

                const data = await response.json()
                if (!response.ok) {
                    throw new Error(data.error || 'Invalid credentials')
                }

                if (data.session) {
                    const { error } = await supabase.auth.setSession(data.session)
                    if (error) throw error
                }

                showToast('Welcome back, duelist!', 'success')
                navigate('/')
            }
        } catch (error: any) {
            const msg = error.error_description || error.message || 'Authentication failed'
            setErrorMsg(msg)
            showToast(msg, 'error')
        } finally {
            setLoading(false)
        }
    }

    const renderFormFields = (signupMode: boolean) => (
        <form onSubmit={handleAuth} className="space-y-4">
            {errorMsg && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{errorMsg}</span>
                </div>
            )}

            {signupMode && (
                <div className="space-y-1.5">
                    <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        Username
                    </label>
                    <div className="relative">
                        <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            required
                            placeholder="AncientDuelist"
                            className="w-full pl-10 pr-4 py-2.5 bg-black/40 border border-white/[0.09] focus:border-primary/60 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-colors"
                        />
                    </div>
                </div>
            )}

            <div className="space-y-1.5">
                <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Email
                </label>
                <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        placeholder="duelist@solemnstats.com"
                        className="w-full pl-10 pr-4 py-2.5 bg-black/40 border border-white/[0.09] focus:border-primary/60 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-colors"
                    />
                </div>
            </div>

            <div className="space-y-1.5">
                <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Password
                </label>
                <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={6}
                        placeholder="••••••••"
                        className="w-full pl-10 pr-10 py-2.5 bg-black/40 border border-white/[0.09] focus:border-primary/60 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-colors"
                    />
                    <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                    >
                        {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                        ) : (
                            <Eye className="w-4 h-4" />
                        )}
                    </button>
                </div>
            </div>

            {signupMode && (
                <div className="space-y-1.5">
                    <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        Confirm Password
                    </label>
                    <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type={showPassword ? 'text' : 'password'}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            minLength={6}
                            placeholder="••••••••"
                            className="w-full pl-10 pr-4 py-2.5 bg-black/40 border border-white/[0.09] focus:border-primary/60 rounded-xl text-sm text-white placeholder:text-slate-600 outline-none transition-colors"
                        />
                    </div>
                </div>
            )}

            <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-3 px-4 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-sm transition-colors shadow-[0_10px_28px_-10px_rgba(212,175,55,0.5)] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
            >
                <span>
                    {loading
                        ? 'Processing...'
                        : signupMode
                        ? 'Create Account'
                        : 'Sign In'}
                </span>
                {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
        </form>
    )

    return (
        <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
            {/* ============================================================
                DESKTOP SPLIT-SCREEN LIQUID TRANSITION (Reel 4 Inspired)
               ============================================================ */}
            <div className="hidden md:grid grid-cols-2 relative w-full max-w-[960px] min-h-[580px] rounded-3xl surface-panel-gold overflow-hidden shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)]">
                {/* LEFT SLOT: Sign Up Form */}
                <motion.div
                    initial={false}
                    animate={{
                        opacity: isSignUp ? 1 : 0,
                        x: isSignUp ? 0 : -18,
                    }}
                    transition={{ duration: 0.4, delay: isSignUp ? 0.16 : 0, ease: EASE_OUT }}
                    className={`p-10 lg:p-12 flex flex-col justify-center ${
                        isSignUp ? 'pointer-events-auto' : 'pointer-events-none'
                    }`}
                >
                    <div className="mb-6">
                        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">
                            New Duelist
                        </span>
                        <h1 className="text-3xl font-bold text-white tracking-tight mt-1">
                            Create Account
                        </h1>
                        <p className="text-xs text-slate-400 mt-1">
                            Save decklists, tag starters, and simulate opening hands.
                        </p>
                    </div>
                    {renderFormFields(true)}
                </motion.div>

                {/* RIGHT SLOT: Sign In Form */}
                <motion.div
                    initial={false}
                    animate={{
                        opacity: !isSignUp ? 1 : 0,
                        x: !isSignUp ? 0 : 18,
                    }}
                    transition={{ duration: 0.4, delay: !isSignUp ? 0.16 : 0, ease: EASE_OUT }}
                    className={`p-10 lg:p-12 flex flex-col justify-center ${
                        !isSignUp ? 'pointer-events-auto' : 'pointer-events-none'
                    }`}
                >
                    <div className="mb-6">
                        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">
                            Welcome Back
                        </span>
                        <h1 className="text-3xl font-bold text-white tracking-tight mt-1">
                            Sign In
                        </h1>
                        <p className="text-xs text-slate-400 mt-1">
                            Access your saved decks, combo lines, and league profile.
                        </p>
                    </div>
                    {renderFormFields(false)}
                </motion.div>

                {/* SLIDING LIQUID BRAND OVERLAY PANEL */}
                <motion.div
                    initial={false}
                    animate={{ x: isSignUp ? '100%' : '0%' }}
                    transition={LIQUID_TRANSITION}
                    className="absolute inset-y-0 left-0 w-1/2 z-20"
                >
                    {/* Seamless obsidian fill — no vertical border seam behind the SVG wave */}
                    <div className="relative w-full h-full bg-[#13121a] flex flex-col justify-between p-10 lg:p-12 overflow-visible">
                        {/* Subtle ambient gold glow inside panel */}
                        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(212,175,55,0.16),transparent_65%)] pointer-events-none" />

                        {/* RIGHT LIQUID SVG WAVE (visible when panel is on the left) */}
                        <svg
                            viewBox="0 0 120 600"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                            className={`absolute top-0 -right-[56px] w-[72px] h-full pointer-events-none transition-opacity duration-300 ${
                                isSignUp ? 'opacity-0' : 'opacity-100'
                            }`}
                        >
                            <motion.path
                                key={`right-wave-${waveCycle}`}
                                fill="#13121a"
                                initial={{ d: RIGHT_WAVE_FILL_IDLE }}
                                animate={{
                                    d: [
                                        RIGHT_WAVE_FILL_IDLE,
                                        RIGHT_WAVE_FILL_STRETCH,
                                        RIGHT_WAVE_FILL_IDLE,
                                    ],
                                }}
                                transition={{ duration: 0.72, ease: [0.45, 0, 0.25, 1] }}
                            />
                            <motion.path
                                key={`right-stroke-${waveCycle}`}
                                fill="none"
                                stroke="rgba(212, 175, 55, 0.35)"
                                strokeWidth="1.5"
                                initial={{ d: RIGHT_WAVE_STROKE_IDLE }}
                                animate={{
                                    d: [
                                        RIGHT_WAVE_STROKE_IDLE,
                                        RIGHT_WAVE_STROKE_STRETCH,
                                        RIGHT_WAVE_STROKE_IDLE,
                                    ],
                                }}
                                transition={{ duration: 0.72, ease: [0.45, 0, 0.25, 1] }}
                            />
                        </svg>

                        {/* LEFT LIQUID SVG WAVE (visible when panel is on the right) */}
                        <svg
                            viewBox="0 0 120 600"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                            className={`absolute top-0 -left-[56px] w-[72px] h-full pointer-events-none transition-opacity duration-300 ${
                                isSignUp ? 'opacity-100' : 'opacity-0'
                            }`}
                        >
                            <motion.path
                                key={`left-wave-${waveCycle}`}
                                fill="#13121a"
                                initial={{ d: LEFT_WAVE_FILL_IDLE }}
                                animate={{
                                    d: [
                                        LEFT_WAVE_FILL_IDLE,
                                        LEFT_WAVE_FILL_STRETCH,
                                        LEFT_WAVE_FILL_IDLE,
                                    ],
                                }}
                                transition={{ duration: 0.72, ease: [0.45, 0, 0.25, 1] }}
                            />
                            <motion.path
                                key={`left-stroke-${waveCycle}`}
                                fill="none"
                                stroke="rgba(212, 175, 55, 0.35)"
                                strokeWidth="1.5"
                                initial={{ d: LEFT_WAVE_STROKE_IDLE }}
                                animate={{
                                    d: [
                                        LEFT_WAVE_STROKE_IDLE,
                                        LEFT_WAVE_STROKE_STRETCH,
                                        LEFT_WAVE_STROKE_IDLE,
                                    ],
                                }}
                                transition={{ duration: 0.72, ease: [0.45, 0, 0.25, 1] }}
                            />
                        </svg>

                        {/* Top Brand Mark */}
                        <div className="relative z-10 flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-black/50 border border-primary/30 p-1.5 flex items-center justify-center">
                                <img
                                    src="/logo.png"
                                    alt="SolemnStats"
                                    className="w-full h-full object-contain"
                                />
                            </div>
                            <span className="font-display text-lg font-bold tracking-tight text-white">
                                SOLEMN<span className="text-primary">STATS</span>
                            </span>
                        </div>

                        {/* Center Editorial Visual */}
                        <div className="relative z-10 my-auto py-6">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/12 border border-primary/25 font-mono text-[10px] uppercase tracking-wider text-primary mb-4">
                                <Sparkles className="w-3 h-3" />
                                <span>Hypergeometric Engine</span>
                            </div>

                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={isSignUp ? 'overlay-signup' : 'overlay-signin'}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    transition={{ duration: 0.25, ease: EASE_OUT }}
                                >
                                    <h2 className="text-3xl font-bold text-white tracking-tight leading-tight mb-3">
                                        {isSignUp
                                            ? 'Already have your lists tuned?'
                                            : 'Turn every opening hand into math.'}
                                    </h2>
                                    <p className="text-sm text-slate-400 leading-relaxed mb-7">
                                        {isSignUp
                                            ? 'Sign in to open your saved deck analytics, combo probabilities, and league profile.'
                                            : 'Create a free duelist account to save unlimited decks, tag ratios, and track tournament cuts.'}
                                    </p>

                                    <button
                                        type="button"
                                        onClick={() => switchMode(!isSignUp)}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-primary hover:text-background-dark text-white border border-white/[0.14] hover:border-primary font-semibold text-xs transition-all cursor-pointer"
                                    >
                                        <span>
                                            {isSignUp ? 'Sign In Instead' : 'Create Free Account'}
                                        </span>
                                        <ArrowRight className="w-3.5 h-3.5" />
                                    </button>
                                </motion.div>
                            </AnimatePresence>
                        </div>

                        {/* Bottom Mini Stat Strip */}
                        <div className="relative z-10 pt-4 border-t border-white/[0.07] flex items-center justify-between font-mono text-[10px] text-slate-500">
                            <span>Exact Combinatorics</span>
                            <span className="text-primary">40 · 45 · 60 Cards</span>
                        </div>
                    </div>
                </motion.div>
            </div>

            {/* ============================================================
                MOBILE COMPACT AUTH CARD
               ============================================================ */}
            <div className="md:hidden w-full max-w-md surface-panel-gold rounded-2xl p-6 space-y-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <img src="/logo.png" alt="SolemnStats" className="w-8 h-8 object-contain" />
                        <span className="font-display text-base font-bold text-white">
                            SOLEMN<span className="text-primary">STATS</span>
                        </span>
                    </div>

                    <div className="flex p-1 rounded-xl bg-black/40 border border-white/[0.08]">
                        {[
                            { label: 'Sign In', val: false },
                            { label: 'Sign Up', val: true },
                        ].map((tab) => (
                            <button
                                key={tab.label}
                                type="button"
                                onClick={() => switchMode(tab.val)}
                                className={`relative px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                                    isSignUp === tab.val
                                        ? 'text-background-dark font-semibold'
                                        : 'text-slate-400'
                                }`}
                            >
                                {isSignUp === tab.val && (
                                    <motion.span
                                        layoutId="mobile-auth-tab"
                                        transition={SPRING_TACTILE}
                                        className="absolute inset-0 rounded-lg bg-primary"
                                    />
                                )}
                                <span className="relative z-10">{tab.label}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div>
                    <h1 className="text-2xl font-bold text-white">
                        {isSignUp ? 'Create Account' : 'Welcome Back'}
                    </h1>
                    <p className="text-xs text-slate-400 mt-1">
                        {isSignUp
                            ? 'Save decks and calculate opening hand odds.'
                            : 'Sign in to access your saved decks and analytics.'}
                    </p>
                </div>

                {renderFormFields(isSignUp)}
            </div>
        </main>
    )
}
