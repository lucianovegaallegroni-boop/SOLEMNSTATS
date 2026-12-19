import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Lenis from 'lenis'
import {
    ArrowDown,
    ArrowRight,
    BarChart3,
    Check,
    FlaskConical,
    Layers,
    Sparkles,
    Store,
    Trophy,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { EASE_OUT } from '../components/motion/MotionPrimitives'
import {
    Home3DStage,
    type ScrollChoreographyState,
} from '../components/home/Home3DStage'
import {
    ACCESS_PILLARS,
    MENU_SHOWCASE_MODULES,
    TELEMETRY_PROOFS,
    WORKFLOW_STEPS,
    type MenuShowcaseModule,
} from '../components/home/homeData'

const MODULE_ICONS: Record<MenuShowcaseModule['iconKey'], typeof Layers> = {
    decks: Layers,
    combos: FlaskConical,
    meta: BarChart3,
    league: Trophy,
    market: Store,
}

const ACT_LABELS = [
    { id: 'act-hero', label: 'Intro' },
    { id: 'act-modules', label: 'Menu Modules' },
    { id: 'act-proof', label: 'Telemetry' },
    { id: 'act-workflow', label: 'Workflow' },
    { id: 'act-pillars', label: 'Quick Access' },
    { id: 'act-finale', label: 'Launch' },
] as const

function clamp(v: number, min: number, max: number) {
    return Math.max(min, Math.min(max, v))
}

function smoothstep(edge0: number, edge1: number, x: number) {
    if (edge0 === edge1) return x < edge0 ? 0 : 1
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
    return t * t * (3 - 2 * t)
}

function getSectionProgress(el: HTMLElement | null): number {
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const scrollable = el.offsetHeight - window.innerHeight
    if (scrollable <= 0) return rect.top <= 0 ? 1 : 0
    return clamp(-rect.top / scrollable, 0, 1)
}

// Act 3 opens with the card activation: this much scroll (in viewport heights) before the numbers
const SUMMON_SCROLL_VH = 1.5

export default function Home() {
    const { user } = useAuth()

    // Section refs for 1:1 DOM-synchronized 3D choreography (zero hardcoded scroll fractions!)
    const pageRef = useRef<HTMLDivElement | null>(null)
    const heroRef = useRef<HTMLElement | null>(null)
    const modulesRef = useRef<HTMLElement | null>(null)
    const proofRef = useRef<HTMLElement | null>(null)
    const workflowRef = useRef<HTMLElement | null>(null)
    const pillarsRef = useRef<HTMLElement | null>(null)
    const finaleRef = useRef<HTMLElement | null>(null)
    const finaleBandRef = useRef<HTMLDivElement | null>(null)
    const lenisRef = useRef<Lenis | null>(null)

    // Shared mutable ref read at 60fps by Three.js WebGL stage
    const stageStateRef = useRef<ScrollChoreographyState>({
        progress: 0,
        actWeights: [1, 0, 0, 0, 0, 0],
        finaleDrawProgress: 0,
        moduleProgress: 0,
        summonProgress: 0,
        proofProgress: 0,
        workflowProgress: 0,
        activeModuleIndex: 0,
        activeProofIndex: 0,
        activeWorkflowStep: 0,
        activePillarIndex: 0,
    })

    // React UI state (only updates when discrete index/act changes -> zero scroll jank)
    const [activeAct, setActiveAct] = useState(0)
    const [activeModuleIdx, setActiveModuleIdx] = useState(0)
    const [summonDone, setSummonDone] = useState(false)
    const [activeProofIdx, setActiveProofIdx] = useState(0)
    const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0)
    const [activePillarIdx, setActivePillarIdx] = useState(0)

    const resolveRoute = useCallback(
        (to: string, requiresAuth?: boolean) => {
            if (requiresAuth && !user) return '/login'
            return to
        },
        [user]
    )

    // Sync pillar selection into 3D stage immediately
    useEffect(() => {
        stageStateRef.current.activePillarIndex = activePillarIdx
    }, [activePillarIdx])

    // Lenis smooth scroll + scroll choreography updater
    useEffect(() => {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

        let lenis: Lenis | null = null
        let rafId = 0

        if (!reducedMotion) {
            lenis = new Lenis({
                duration: 1.1,
                easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
                smoothWheel: true,
                touchMultiplier: 1.35,
            })
            lenisRef.current = lenis

            const raf = (time: number) => {
                lenis?.raf(time)
                rafId = window.requestAnimationFrame(raf)
            }
            rafId = window.requestAnimationFrame(raf)
        }

        const updateChoreography = () => {
            const pageEl = pageRef.current
            if (!pageEl) return

            const vh = window.innerHeight
            const maxScroll = Math.max(1, pageEl.scrollHeight - vh)
            const scrollY = window.scrollY
            const overall = clamp(scrollY / maxScroll, 0, 1)

            // Exact DOM-measured section weights (100% locked to where each HTML section actually is!)
            const sectionEls = [
                heroRef.current,
                modulesRef.current,
                proofRef.current,
                workflowRef.current,
                pillarsRef.current,
                finaleRef.current,
            ]
            const halfBlend = vh * 0.2
            const viewCenter = vh * 0.54
            const rawWeights: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0]

            sectionEls.forEach((el, idx) => {
                if (!el) return
                const rect = el.getBoundingClientRect()
                const enterW =
                    idx === 0 ? 1 : smoothstep(viewCenter + halfBlend, viewCenter - halfBlend, rect.top)
                const exitW =
                    idx === sectionEls.length - 1
                        ? 1
                        : 1 - smoothstep(viewCenter + halfBlend, viewCenter - halfBlend, rect.bottom)
                rawWeights[idx] = enterW * exitW
            })

            const sumW =
                rawWeights[0] +
                rawWeights[1] +
                rawWeights[2] +
                rawWeights[3] +
                rawWeights[4] +
                rawWeights[5]

            const actWeights: [number, number, number, number, number, number] =
                sumW > 0.0001
                    ? [
                          rawWeights[0] / sumW,
                          rawWeights[1] / sumW,
                          rawWeights[2] / sumW,
                          rawWeights[3] / sumW,
                          rawWeights[4] / sumW,
                          rawWeights[5] / sumW,
                      ]
                    : [1, 0, 0, 0, 0, 0]

            // Dominant act index directly from real DOM visibility
            let nextAct = 0
            let bestW = -1
            for (let i = 0; i < 6; i++) {
                if (actWeights[i] > bestW) {
                    bestW = actWeights[i]
                    nextAct = i
                }
            }

            // Exact finale draw progress across the sticky finale stage:
            // 0..0.12 as finale rises into view -> 0.12..1.0 scrubbed smoothly through the 2-hand top-deck draw!
            let finaleDrawProgress = 0
            if (finaleBandRef.current) {
                const bandRect = finaleBandRef.current.getBoundingClientRect()
                const scrollable = Math.max(1, finaleBandRef.current.offsetHeight - vh)
                const enterP = clamp((vh * 0.65 - bandRect.top) / Math.max(1, vh * 0.65), 0, 1) * 0.12
                const stickyP = clamp(-bandRect.top / scrollable, 0, 1) * 0.88
                finaleDrawProgress = clamp(enterP + stickyP, 0, 1)
                if (overall >= 0.992) finaleDrawProgress = 1
            }

            // Exact continuous per-section progress for silky-smooth interpolation
            const modP = getSectionProgress(modulesRef.current)
            // Act 3 = card activation first, then the three telemetry proofs over the remaining scroll
            let summonProgress = 0
            let proofP = 0
            if (proofRef.current) {
                const scrolled = -proofRef.current.getBoundingClientRect().top
                const summonPx = vh * SUMMON_SCROLL_VH
                const proofPx = Math.max(1, proofRef.current.offsetHeight - vh - summonPx)
                summonProgress = clamp(scrolled / summonPx, 0, 1)
                proofP = clamp((scrolled - summonPx) / proofPx, 0, 1)
            }
            const wfP = getSectionProgress(workflowRef.current)

            // Balanced 3-stop pacing in Act 3: clean holds on 1M, 85.4%, and 360° + silky glide between each!
            const moduleProgress = modP * (MENU_SHOWCASE_MODULES.length - 1)
            const proofProgress = smoothstep(0.18, 0.42, proofP) + smoothstep(0.56, 0.80, proofP)
            const workflowProgress = wfP * (WORKFLOW_STEPS.length - 1)

            const nextModIdx = clamp(Math.round(moduleProgress), 0, MENU_SHOWCASE_MODULES.length - 1)
            const nextProofIdx = clamp(Math.round(proofProgress), 0, TELEMETRY_PROOFS.length - 1)
            const nextWfIdx = clamp(Math.round(workflowProgress), 0, WORKFLOW_STEPS.length - 1)

            stageStateRef.current.progress = overall
            stageStateRef.current.actWeights = actWeights
            stageStateRef.current.finaleDrawProgress = finaleDrawProgress
            stageStateRef.current.moduleProgress = moduleProgress
            stageStateRef.current.summonProgress = summonProgress
            stageStateRef.current.proofProgress = proofProgress
            stageStateRef.current.workflowProgress = workflowProgress
            stageStateRef.current.activeModuleIndex = nextModIdx
            stageStateRef.current.activeProofIndex = nextProofIdx
            stageStateRef.current.activeWorkflowStep = nextWfIdx

            setActiveAct((prev) => (prev === nextAct ? prev : nextAct))
            setActiveModuleIdx((prev) => (prev === nextModIdx ? prev : nextModIdx))
            // The numbers appear with the flash of the card landing
            setSummonDone(summonProgress >= 0.47)
            setActiveProofIdx((prev) => (prev === nextProofIdx ? prev : nextProofIdx))
            setActiveWorkflowIdx((prev) => (prev === nextWfIdx ? prev : nextWfIdx))
        }

        if (lenis) {
            lenis.on('scroll', updateChoreography)
        }

        updateChoreography()
        window.addEventListener('scroll', updateChoreography, { passive: true })
        window.addEventListener('resize', updateChoreography, { passive: true })

        return () => {
            window.cancelAnimationFrame(rafId)
            window.removeEventListener('scroll', updateChoreography)
            window.removeEventListener('resize', updateChoreography)
            lenis?.destroy()
            lenisRef.current = null
        }
    }, [])

    const scrollToElement = (selectorOrY: string | number) => {
        if (typeof selectorOrY === 'number') {
            if (lenisRef.current) {
                lenisRef.current.scrollTo(selectorOrY)
            } else {
                window.scrollTo({ top: selectorOrY, behavior: 'smooth' })
            }
            return
        }
        const el = document.getElementById(selectorOrY)
        if (!el) return
        if (lenisRef.current) {
            lenisRef.current.scrollTo(el)
        } else {
            el.scrollIntoView({ behavior: 'smooth' })
        }
    }

    const scrollToSectionStep = (
        sectionEl: HTMLElement | null,
        stepIdx: number,
        totalSteps: number,
        introPx = 0
    ) => {
        if (!sectionEl) return
        const top = sectionEl.offsetTop + introPx
        const scrollable = Math.max(0, sectionEl.offsetHeight - window.innerHeight - introPx)
        const fraction = totalSteps > 1 ? stepIdx / (totalSteps - 1) : 0
        const targetY = top + fraction * scrollable
        scrollToElement(targetY)
    }

    const handleTileSelect = useCallback((moduleIndex: number) => {
        const { actWeights, activeModuleIndex, activePillarIndex } = stageStateRef.current

        // If already viewing this module in Act 2 and user clicks it again, return to top
        if (actWeights[1] > 0.5 && moduleIndex === activeModuleIndex) {
            scrollToElement(0)
            return
        }

        // If user is in Act 5 (Three Pillars): clicking the selected pillar returns to top; otherwise selects it
        if (actWeights[4] > 0.5) {
            const pillarSlot = [0, 2, 4].indexOf(moduleIndex)
            if (pillarSlot !== -1) {
                if (pillarSlot === activePillarIndex) {
                    scrollToElement(0)
                } else {
                    setActivePillarIdx(pillarSlot)
                }
                return
            }
        }

        // From Hero (or any other tile), smoothly scroll straight to that module in the Menu Showcase
        scrollToSectionStep(
            modulesRef.current,
            moduleIndex,
            MENU_SHOWCASE_MODULES.length
        )
    }, [])

    const activeModule = MENU_SHOWCASE_MODULES[activeModuleIdx] || MENU_SHOWCASE_MODULES[0]
    const ActiveModuleIcon = MODULE_ICONS[activeModule.iconKey]
    const activeProof = TELEMETRY_PROOFS[activeProofIdx] || TELEMETRY_PROOFS[0]
    const activeWorkflow = WORKFLOW_STEPS[activeWorkflowIdx] || WORKFLOW_STEPS[0]
    const activePillar = ACCESS_PILLARS[activePillarIdx] || ACCESS_PILLARS[0]

    return (
        <div
            ref={pageRef}
            className="relative w-full text-slate-100 bg-[#07070c] overflow-x-clip"
        >
            {/* Dynamic Atmospheric Backdrop Layer (smoothly shifts hue per act) */}
            <div
                aria-hidden="true"
                className="fixed inset-0 z-0 pointer-events-none transition-colors duration-700"
                style={{
                    background:
                        activeAct === 3
                            ? 'radial-gradient(ellipse 90% 70% at 70% 45%, rgba(37,99,235,0.28), rgba(10,16,46,0.92) 60%, #06091a 100%)'
                            : activeAct === 2
                            ? `radial-gradient(ellipse 75% 65% at 30% 50%, ${activeProof.glowHex}26, rgba(8,8,14,0.94) 65%, #07070c 100%)`
                            : activeAct === 1
                            ? `radial-gradient(ellipse 70% 60% at 72% 48%, ${activeModule.accentHex}22, rgba(8,8,14,0.94) 64%, #07070c 100%)`
                            : activeAct === 5
                            ? 'linear-gradient(155deg, #070b14 0%, #0b2733 38%, #134e5e 74%, #1c6b78 100%)'
                            : 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(122,162,255,0.16), rgba(212,175,55,0.06) 35%, #07070c 72%)',
                }}
            />

            {/* Full-Viewport 3D WebGL Choreographed Stage */}
            <Home3DStage
                stateRef={stageStateRef}
                contentRef={pageRef}
                onTileSelect={handleTileSelect}
            />

            {/* Floating Right-Edge Act Progress Rail (minimalist dots at rest; frosted tooltip ONLY on hover so it never overlaps cards or 3D) */}
            <nav
                aria-label="Home sections"
                className="hidden xl:flex fixed right-3.5 top-1/2 -translate-y-1/2 z-40 flex-col items-end gap-3 pointer-events-none"
            >
                {ACT_LABELS.map((act, idx) => {
                    const isCurrent = activeAct === idx
                    return (
                        <button
                            key={act.id}
                            type="button"
                            onClick={() => scrollToElement(act.id)}
                            aria-label={`Jump to ${act.label}`}
                            className="group relative flex items-center gap-2 cursor-pointer py-0.5 pointer-events-auto focus:outline-none"
                        >
                            <span className="pointer-events-none px-2.5 py-1 rounded-lg bg-[#0b0c14]/92 border border-white/15 backdrop-blur-md shadow-xl font-mono text-[10px] uppercase tracking-widest text-white whitespace-nowrap opacity-0 translate-x-1.5 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-all duration-200">
                                {act.label}
                            </span>
                            <span
                                className={`block rounded-full transition-all duration-300 ${
                                    isCurrent
                                        ? 'w-2 h-6 bg-primary shadow-[0_0_12px_rgba(212,175,55,0.85)]'
                                        : 'w-2 h-2 bg-white/25 group-hover:bg-white/70'
                                }`}
                            />
                        </button>
                    )
                })}
            </nav>

            {/* ================================================================
                ACT 1: HERO — "The meta, at your fingertips."
               ================================================================ */}
            <section
                id="act-hero"
                ref={heroRef}
                className="relative z-10 h-[115vh] flex flex-col justify-between"
            >
                <div className="sticky top-0 h-screen flex flex-col justify-between px-6 sm:px-10 lg:px-14 pt-8 sm:pt-12 pb-10">
                    {/* Top center hero lockup — crisp, zero overlap with floating 3D arc */}
                    <div className="max-w-3xl mx-auto text-center space-y-3">
                        <motion.div
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.55, ease: EASE_OUT }}
                            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.05] border border-white/[0.1] backdrop-blur-md"
                        >
                            <Sparkles className="w-3.5 h-3.5 text-primary" />
                            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-slate-200">
                                SolemnStats · Competitive TCG Suite
                            </span>
                        </motion.div>

                        <motion.h1
                            initial={{ opacity: 0, y: 18 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.65, delay: 0.08, ease: EASE_OUT }}
                            className="text-4xl sm:text-6xl lg:text-[4.25rem] font-bold tracking-[-0.04em] text-white leading-[1.03] drop-shadow-[0_12px_40px_rgba(0,0,0,0.65)]"
                        >
                            The meta, at your{' '}
                            <span className="bg-gradient-to-r from-[#f6dd8a] via-primary to-[#93c5fd] bg-clip-text text-transparent">
                                fingertips.
                            </span>
                        </motion.h1>
                    </div>

                    {/* Bottom HUD bar */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 max-w-6xl w-full mx-auto">
                        <button
                            type="button"
                            onClick={() => scrollToElement('act-modules')}
                            className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-black/45 border border-white/[0.1] backdrop-blur-md text-xs text-slate-300 hover:text-white hover:border-primary/40 transition-colors cursor-pointer"
                        >
                            <ArrowDown className="w-3.5 h-3.5 text-primary animate-bounce" />
                            <span className="font-mono text-[11px] uppercase tracking-wider">
                                Scroll to explore menu modules
                            </span>
                        </button>

                        <div className="flex items-center gap-2.5">
                            <Link
                                to={resolveRoute('/decks', true)}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors shadow-[0_10px_28px_-8px_rgba(212,175,55,0.55)]"
                            >
                                <span>{user ? 'Open My Decks' : 'Start Free'}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                            <Link
                                to="/meta-report"
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-black/50 hover:bg-white/[0.08] border border-white/[0.12] backdrop-blur-md text-xs font-medium text-white transition-colors"
                            >
                                <span>Meta Report</span>
                            </Link>
                        </div>
                    </div>
                </div>
            </section>

            {/* ================================================================
                ACT 2: MENU MODULES CAROUSEL (5 Sticky Stages — 3D Hand on Right)
               ================================================================ */}
            <section
                id="act-modules"
                ref={modulesRef}
                className="relative z-10 h-[440vh]"
            >
                <div className="sticky top-0 h-screen flex items-center px-6 sm:px-10 lg:px-14">
                    <div className="max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                        {/* Left Column: Active Menu Module Details (5 cols -> generous 7-col stage for all 5 3D tiles!) */}
                        <div className="lg:col-span-5 space-y-5">
                            {/* Interactive Menu Module Selector Strip */}
                            <div className="flex flex-wrap items-center gap-1.5">
                                {MENU_SHOWCASE_MODULES.map((mod, idx) => {
                                    const active = idx === activeModuleIdx
                                    return (
                                        <button
                                            key={mod.id}
                                            type="button"
                                            onClick={() => {
                                                if (active) {
                                                    scrollToElement(0)
                                                } else {
                                                    scrollToSectionStep(
                                                        modulesRef.current,
                                                        idx,
                                                        MENU_SHOWCASE_MODULES.length
                                                    )
                                                }
                                            }}
                                            className={`px-3 py-1.5 rounded-full font-mono text-[10px] uppercase tracking-wider border transition-all cursor-pointer ${
                                                active
                                                    ? 'bg-white text-background-dark border-white font-bold shadow-[0_0_24px_rgba(255,255,255,0.28)]'
                                                    : 'bg-black/45 text-slate-400 border-white/[0.09] hover:text-white hover:border-white/25 backdrop-blur-md'
                                            }`}
                                        >
                                            {mod.title}
                                        </button>
                                    )
                                })}
                            </div>

                            {/* Persistent Glassmorphic Shell (zero dark flash during fast scroll!) */}
                            <div
                                className="p-6 sm:p-8 rounded-3xl bg-[#0b0c14]/82 border backdrop-blur-xl shadow-[0_24px_80px_-24px_rgba(0,0,0,0.85)] transition-colors duration-300"
                                style={{ borderColor: `${activeModule.accentHex}33` }}
                            >
                                <AnimatePresence mode="wait" initial={false}>
                                    <motion.div
                                        key={activeModule.id}
                                        initial={{ opacity: 0, y: 6 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -4 }}
                                        transition={{ duration: 0.11, ease: EASE_OUT }}
                                        className="space-y-5"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="inline-flex items-center gap-2.5">
                                                <span
                                                    className="w-8 h-8 rounded-xl flex items-center justify-center border"
                                                    style={{
                                                        backgroundColor: `${activeModule.accentHex}1c`,
                                                        borderColor: `${activeModule.accentHex}55`,
                                                        color: activeModule.accentHex,
                                                    }}
                                                >
                                                    <ActiveModuleIcon className="w-4 h-4" />
                                                </span>
                                                <span
                                                    className="font-mono text-[11px] uppercase tracking-[0.2em]"
                                                    style={{ color: activeModule.accentHex }}
                                                >
                                                    {activeModule.eyebrow}
                                                </span>
                                            </div>
                                            <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                                                0{activeModuleIdx + 1} / 0{MENU_SHOWCASE_MODULES.length}
                                            </span>
                                        </div>

                                        <div>
                                            <h2 className="text-3xl sm:text-4xl xl:text-5xl font-bold tracking-[-0.035em] text-white leading-[1.06]">
                                                {activeModule.title}
                                            </h2>
                                            <p className="text-sm font-medium text-slate-300 mt-1.5">
                                                {activeModule.subtitle}
                                            </p>
                                        </div>

                                        <p className="text-sm text-slate-400 leading-relaxed">
                                            {activeModule.description}
                                        </p>

                                        <ul className="space-y-2.5 pt-1">
                                            {activeModule.highlights.map((item) => (
                                                <li
                                                    key={item}
                                                    className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-200"
                                                >
                                                    <span
                                                        className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                                                        style={{
                                                            backgroundColor: `${activeModule.accentHex}24`,
                                                            color: activeModule.accentHex,
                                                        }}
                                                    >
                                                        <Check className="w-2.5 h-2.5" />
                                                    </span>
                                                    <span>{item}</span>
                                                </li>
                                            ))}
                                        </ul>

                                        <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
                                            <div>
                                                <span className="block font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                                    {activeModule.statLabel}
                                                </span>
                                                <span
                                                    className="font-mono text-sm font-bold"
                                                    style={{ color: activeModule.accentHex }}
                                                >
                                                    {activeModule.statValue}
                                                </span>
                                            </div>

                                            <Link
                                                to={resolveRoute(
                                                    activeModule.to,
                                                    activeModule.requiresAuth
                                                )}
                                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs text-background-dark transition-transform hover:scale-[1.02]"
                                                style={{
                                                    backgroundColor: activeModule.accentHex,
                                                    boxShadow: `0 10px 28px -8px ${activeModule.accentHex}88`,
                                                }}
                                            >
                                                <span>{activeModule.ctaLabel}</span>
                                                <ArrowRight className="w-3.5 h-3.5" />
                                            </Link>
                                        </div>
                                    </motion.div>
                                </AnimatePresence>
                            </div>
                        </div>

                        {/* Right 7 cols reserved cleanly for the 3D Hand + 5-Tile Depth Carousel */}
                        <div className="hidden lg:block lg:col-span-7" />
                    </div>
                </div>
            </section>

            {/* ================================================================
                ACT 3: TELEMETRY PROOF — "Numbers that win rounds." (Hand on Left)
               ================================================================ */}
            <section
                id="act-proof"
                ref={proofRef}
                className="relative z-10 h-[420vh] mt-[12vh]"
            >
                <div className="sticky top-0 h-screen flex items-center px-6 sm:px-10 lg:px-14">
                    <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                        {/* Left 6 cols reserved for the summon, then the hand holding the luminous Proof Card */}
                        <div className="hidden lg:block lg:col-span-6" />

                        {/* Right Column: Telemetry Proof Readout */}
                        <div className="lg:col-span-6 space-y-6">
                            <div>
                                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-slate-400">
                                    Competitive Proof
                                </span>
                                <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.035em] text-white mt-2 leading-tight">
                                    Numbers that move{' '}
                                    <span className="text-slate-400">your win rate.</span>
                                </h2>
                            </div>

                            <div className="relative">
                            {/* Shown while the card is played; its flash reveals the numbers */}
                            <motion.div
                                aria-hidden={summonDone}
                                initial={false}
                                animate={{ opacity: summonDone ? 0 : 1, x: summonDone ? 24 : 0 }}
                                transition={{ duration: 0.2, ease: EASE_OUT }}
                                className="absolute inset-x-0 -top-60 lg:top-0 space-y-1.5 lg:space-y-3 pointer-events-none"
                            >
                                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-amber-300">
                                    Your move
                                </span>
                                <p className="text-xl sm:text-3xl font-bold text-white tracking-tight">
                                    One card. Every number behind it.
                                </p>
                            </motion.div>
                            <motion.div
                                aria-hidden={!summonDone}
                                inert={!summonDone}
                                initial={false}
                                animate={{
                                    opacity: summonDone ? 1 : 0,
                                    scale: summonDone ? 1 : 0.94,
                                    boxShadow: summonDone
                                        ? '0 0 0px rgba(255,205,120,0)'
                                        : '0 0 90px rgba(255,205,120,0.9)',
                                }}
                                transition={{ duration: 0.45, ease: EASE_OUT }}
                                className="p-6 sm:p-8 rounded-3xl bg-[#0b0c14]/82 border backdrop-blur-xl transition-colors duration-300"
                                style={{ borderColor: `${activeProof.accentHex}33` }}
                            >
                                <AnimatePresence mode="wait" initial={false}>
                                    <motion.div
                                        key={activeProof.id}
                                        initial={{ opacity: 0, y: 6 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -4 }}
                                        transition={{ duration: 0.11, ease: EASE_OUT }}
                                        className="space-y-4"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span
                                                className="px-2.5 py-1 rounded-full border font-mono text-[10px] uppercase tracking-widest"
                                                style={{
                                                    backgroundColor: `${activeProof.accentHex}1c`,
                                                    borderColor: `${activeProof.accentHex}55`,
                                                    color: activeProof.accentHex,
                                                }}
                                            >
                                                {activeProof.tag}
                                            </span>
                                            <div className="flex items-center gap-1.5">
                                                {TELEMETRY_PROOFS.map((p, idx) => (
                                                    <button
                                                        key={p.id}
                                                        type="button"
                                                        onClick={() =>
                                                            scrollToSectionStep(
                                                                proofRef.current,
                                                                idx,
                                                                TELEMETRY_PROOFS.length,
                                                                window.innerHeight * SUMMON_SCROLL_VH
                                                            )
                                                        }
                                                        aria-label={p.title}
                                                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                                            idx === activeProofIdx
                                                                ? 'w-7 bg-white'
                                                                : 'w-2 bg-white/25 hover:bg-white/50'
                                                        }`}
                                                    />
                                                ))}
                                            </div>
                                        </div>

                                        <div
                                            className="font-mono text-6xl sm:text-7xl font-bold tracking-[-0.04em] leading-none tabular-nums"
                                            style={{ color: activeProof.accentHex }}
                                        >
                                            {activeProof.metric}
                                        </div>

                                        <h3 className="text-xl sm:text-2xl font-bold text-white">
                                            {activeProof.title}
                                        </h3>

                                        <p className="text-sm text-slate-400 leading-relaxed">
                                            {activeProof.description}
                                        </p>

                                        <div className="pt-2">
                                            <Link
                                                to={resolveRoute(
                                                    activeProof.to,
                                                    activeProof.to === '/decks'
                                                )}
                                                className="inline-flex items-center gap-2 text-xs font-semibold hover:gap-3 transition-all"
                                                style={{ color: activeProof.accentHex }}
                                            >
                                                <span>Inspect live module</span>
                                                <ArrowRight className="w-3.5 h-3.5" />
                                            </Link>
                                        </div>
                                    </motion.div>
                                </AnimatePresence>
                            </motion.div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ================================================================
                ACT 4: FOUR STEPS — "Four steps. Count them." (Hand counts 1-2-3-4)
               ================================================================ */}
            <section
                id="act-workflow"
                ref={workflowRef}
                className="relative z-10 h-[310vh] mt-[14vh]"
            >
                <div className="sticky top-0 h-screen flex flex-col justify-between px-6 sm:px-10 lg:px-14 py-12 sm:py-16">
                    <div className="max-w-6xl w-full mx-auto">
                        <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-sky-300/80">
                            End-to-End Competitive Flow
                        </span>
                        <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.035em] text-white mt-2">
                            Four steps.{' '}
                            <span className="text-sky-300/90">Count them.</span>
                        </h2>
                    </div>

                    <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 items-center">
                        <div className="lg:col-span-6 space-y-6">
                            <AnimatePresence mode="wait" initial={false}>
                                <motion.div
                                    key={activeWorkflow.number}
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.14, ease: EASE_OUT }}
                                    className="space-y-3 max-w-lg"
                                >
                                    <span
                                        className="font-mono text-xs uppercase tracking-[0.2em]"
                                        style={{ color: activeWorkflow.accentHex }}
                                    >
                                        {activeWorkflow.kicker}
                                    </span>
                                    <h3 className="text-4xl sm:text-6xl font-bold tracking-[-0.035em] text-white leading-[1.04]">
                                        {activeWorkflow.title}
                                    </h3>
                                    <p className="text-sm sm:text-base text-slate-300/90 leading-relaxed">
                                        {activeWorkflow.description}
                                    </p>
                                </motion.div>
                            </AnimatePresence>
                        </div>
                        <div className="hidden lg:block lg:col-span-6" />
                    </div>

                    {/* Giant 1 2 3 4 Numerals matching DIGIT's bottom-left counter */}
                    <div className="max-w-6xl w-full mx-auto flex items-baseline gap-6 sm:gap-10">
                        {WORKFLOW_STEPS.map((step, idx) => {
                            const isCurrent = idx === activeWorkflowIdx
                            const isPassed = idx < activeWorkflowIdx
                            return (
                                <button
                                    key={step.number}
                                    type="button"
                                    onClick={() =>
                                        scrollToSectionStep(
                                            workflowRef.current,
                                            idx,
                                            WORKFLOW_STEPS.length
                                        )
                                    }
                                    className="relative font-display text-6xl sm:text-8xl font-bold leading-none transition-all duration-300 cursor-pointer select-none"
                                    style={{
                                        color: isCurrent
                                            ? '#ffffff'
                                            : isPassed
                                            ? 'rgba(255,255,255,0.34)'
                                            : 'rgba(255,255,255,0.12)',
                                        textShadow: isCurrent
                                            ? `0 0 36px ${step.accentHex}99`
                                            : 'none',
                                        transform: isCurrent ? 'translateY(-6px)' : 'none',
                                    }}
                                >
                                    {step.number}
                                </button>
                            )
                        })}
                    </div>
                </div>
            </section>

            {/* ================================================================
                ACT 5: THREE PILLARS — "Three ways to use SolemnStats." (Open Palm Center)
               ================================================================ */}
            <section
                id="act-pillars"
                ref={pillarsRef}
                className="relative z-10 min-h-[135vh] mt-[14vh]"
            >
                <div className="sticky top-0 min-h-screen flex flex-col justify-between px-6 sm:px-10 lg:px-12 pt-12 pb-16">
                    <div className="max-w-7xl w-full mx-auto flex-1 flex flex-col justify-between gap-8">
                        <div className="text-center space-y-2">
                            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary/90">
                                Everything Connected
                            </span>
                            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.035em] text-white">
                                Three ways to use SolemnStats.
                            </h2>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,330px)_1fr_minmax(0,350px)] gap-6 items-end mt-auto">
                            {/* Left Column: Selectable Pillars */}
                            <div className="space-y-3">
                                {ACCESS_PILLARS.map((pillar, idx) => {
                                    const selected = idx === activePillarIdx
                                    return (
                                        <button
                                            key={pillar.id}
                                            type="button"
                                            onClick={() => setActivePillarIdx(idx)}
                                            onMouseEnter={() => setActivePillarIdx(idx)}
                                            className={`w-full text-left p-5 rounded-2xl border backdrop-blur-xl transition-all cursor-pointer ${
                                                selected
                                                    ? 'bg-[#121320]/90 border-primary/55 shadow-[0_14px_40px_-14px_rgba(212,175,55,0.45)]'
                                                    : 'bg-black/45 border-white/[0.08] hover:border-white/25'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-base font-bold text-white">
                                                    {pillar.title}
                                                </span>
                                                <span
                                                    className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md border"
                                                    style={{
                                                        color: pillar.accentHex,
                                                        borderColor: `${pillar.accentHex}44`,
                                                        backgroundColor: `${pillar.accentHex}14`,
                                                    }}
                                                >
                                                    {pillar.priceOrBadge}
                                                </span>
                                            </div>
                                            <p className="font-mono text-[11px] text-slate-400 mt-1">
                                                {pillar.tag}
                                            </p>
                                        </button>
                                    )
                                })}
                            </div>

                            {/* Wide Center Stage: Open-Palm 3D Hand + Duel Disk + 3 Front-Facing Tiles */}
                            <div className="hidden lg:block h-[380px]" />

                            {/* Right Column: Persistent Glassmorphic Pillar Detail Card */}
                            <div
                                className="p-6 rounded-3xl bg-[#0c0d16]/86 border backdrop-blur-xl transition-colors duration-300"
                                style={{ borderColor: `${activePillar.accentHex}33` }}
                            >
                                <AnimatePresence mode="wait" initial={false}>
                                    <motion.div
                                        key={activePillar.id}
                                        initial={{ opacity: 0, y: 6 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -4 }}
                                        transition={{ duration: 0.14, ease: EASE_OUT }}
                                        className="space-y-4"
                                    >
                                        <span
                                            className="font-mono text-[10px] uppercase tracking-[0.2em]"
                                            style={{ color: activePillar.accentHex }}
                                        >
                                            {activePillar.tag}
                                        </span>
                                        <h3 className="text-2xl font-bold text-white">
                                            {activePillar.title}
                                        </h3>
                                        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                                            {activePillar.summary}
                                        </p>
                                        <ul className="space-y-2 pt-1">
                                            {activePillar.bullets.map((b) => (
                                                <li
                                                    key={b}
                                                    className="flex items-start gap-2 text-xs text-slate-300"
                                                >
                                                    <Check
                                                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                                                        style={{ color: activePillar.accentHex }}
                                                    />
                                                    <span>{b}</span>
                                                </li>
                                            ))}
                                        </ul>
                                        <div className="pt-3">
                                            <Link
                                                to={resolveRoute(
                                                    activePillar.to,
                                                    activePillar.to === '/decks'
                                                )}
                                                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-semibold text-xs text-background-dark transition-transform hover:scale-[1.01]"
                                                style={{ backgroundColor: activePillar.accentHex }}
                                            >
                                                <span>{activePillar.ctaLabel}</span>
                                                <ArrowRight className="w-3.5 h-3.5" />
                                            </Link>
                                        </div>
                                    </motion.div>
                                </AnimatePresence>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ================================================================
                ACT 6: CONSTELLATION NAVIGATION & GIANT BRAND FINALE
               ================================================================ */}
            <section id="act-finale" ref={finaleRef} className="relative z-10 mt-[12vh]">
                {/* Quick Menu Constellation Band */}
                <div className="min-h-[42vh] flex items-center justify-center px-6 sm:px-10 lg:px-14 py-16">
                    <div className="max-w-5xl w-full mx-auto text-center space-y-6">
                        <span className="font-mono text-[11px] uppercase tracking-[0.24em] text-sky-300/80">
                            Full Suite Directory
                        </span>
                        <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight">
                            Jump straight into any workspace.
                        </h2>
                        <div className="flex flex-wrap items-center justify-center gap-3">
                            {MENU_SHOWCASE_MODULES.map((mod) => {
                                const Icon = MODULE_ICONS[mod.iconKey]
                                return (
                                    <Link
                                        key={mod.id}
                                        to={resolveRoute(mod.to, mod.requiresAuth)}
                                        className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-black/55 hover:bg-white/[0.08] border border-white/[0.1] hover:border-primary/40 backdrop-blur-xl text-xs font-medium text-white transition-all"
                                    >
                                        <Icon
                                            className="w-4 h-4"
                                            style={{ color: mod.accentHex }}
                                        />
                                        <span>{mod.title}</span>
                                    </Link>
                                )
                            })}
                        </div>
                    </div>
                </div>

                {/* Giant Sticky Edge-to-Edge Brand Finale — 215vh scroll track lets you scrub the full 2-hand anime top-deck draw of Solemn Judgment! */}
                <div
                    ref={finaleBandRef}
                    className="relative h-[215vh] border-t border-white/[0.12]"
                >
                    <div className="sticky top-0 h-screen overflow-hidden flex flex-col justify-between px-6 sm:px-10 lg:px-14 pt-12 sm:pt-16 pb-8 sm:pb-12">
                        <div className="max-w-7xl w-full mx-auto flex-1 flex flex-col justify-between gap-8">
                            <div className="max-w-lg space-y-5">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/35 border border-primary/40 backdrop-blur-md">
                                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                                    <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
                                        Top Deck · Solemn Judgment
                                    </span>
                                </div>

                                <div className="space-y-2">
                                    <h3 className="text-3xl sm:text-5xl font-bold text-white tracking-tight leading-[1.06]">
                                        Ready for round one?
                                    </h3>
                                    <p className="font-mono text-xs sm:text-sm text-teal-100/80">
                                        solemnstats.lucianovega.com
                                    </p>
                                </div>

                                <Link
                                    to={user ? '/decks' : '/login'}
                                    className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-white text-[#08202a] hover:bg-[#f6dd8a] font-bold text-xs uppercase tracking-wider transition-colors shadow-2xl"
                                >
                                    <span>{user ? 'Open My Decks' : 'Sign In & Build'}</span>
                                    <ArrowRight className="w-4 h-4" />
                                </Link>
                            </div>

                            {/* Giant full-bleed wordmark */}
                            <div className="relative pt-4">
                                <div className="font-display font-bold tracking-[-0.055em] leading-[0.86] text-white/95 select-none text-[clamp(3.2rem,11.6vw,11.5rem)] drop-shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
                                    SOLEMNSTATS
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    )
}
