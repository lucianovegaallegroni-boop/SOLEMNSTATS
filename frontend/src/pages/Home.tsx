import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import {
    ArrowRight,
    BarChart3,
    Calculator,
    Layers,
    SlidersHorizontal,
    Trophy,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
    EASE_OUT,
    FadeIn,
    InteractiveSurface,
    SPRING_TACTILE,
    StaggerContainer,
    StaggerItem,
} from '../components/motion/MotionPrimitives'

// Exact hypergeometric combinatorics
function combinations(n: number, k: number): number {
    if (k < 0 || k > n) return 0
    if (k === 0 || k === n) return 1
    const r = k > n / 2 ? n - k : k
    let res = 1
    for (let i = 1; i <= r; i++) {
        res = (res * (n - i + 1)) / i
    }
    return res
}

function hypergeometricAtLeast(
    deckSize: number,
    copies: number,
    handSize: number,
    minWanted: number
): number {
    if (minWanted <= 0) return 100
    if (copies < minWanted || handSize < minWanted) return 0
    const totalWays = combinations(deckSize, handSize)
    if (totalWays === 0) return 0

    let prob = 0
    const maxDraw = Math.min(copies, handSize)
    for (let k = minWanted; k <= maxDraw; k++) {
        prob +=
            (combinations(copies, k) *
                combinations(deckSize - copies, handSize - k)) /
            totalWays
    }
    return Math.min(100, Math.max(0, prob * 100))
}

const SAMPLE_META = [
    { name: 'Snake-Eye Fiendsmith', share: 28.4 },
    { name: 'Yubel Unchained', share: 21.0 },
    { name: 'Tenpai Dragon', share: 16.5 },
    { name: 'Voiceless Voice', share: 11.2 },
]

const SAMPLE_ROLES = [
    { label: 'Starter', count: 12, color: 'bg-emerald-400', pct: '85.1%' },
    { label: 'Handtrap', count: 15, color: 'bg-rose-400', pct: '91.5%' },
    { label: 'Extender', count: 8, color: 'bg-sky-400', pct: '69.3%' },
    { label: 'Brick', count: 2, color: 'bg-slate-300', pct: '23.7%' },
]

export default function Home() {
    const { user } = useAuth()

    // Interactive Probability Sandbox state
    const [deckSize, setDeckSize] = useState<40 | 45 | 60>(40)
    const [handSize, setHandSize] = useState<5 | 6>(5)
    const [copies, setCopies] = useState<number>(12)

    const odds = useMemo(() => {
        const atLeastOne = hypergeometricAtLeast(deckSize, copies, handSize, 1)
        const atLeastTwo = hypergeometricAtLeast(deckSize, copies, handSize, 2)
        const zeroCopies = Math.max(0, 100 - atLeastOne)
        return { atLeastOne, atLeastTwo, zeroCopies }
    }, [deckSize, copies, handSize])

    // Scroll Craft ref for the fanned card showcase
    const scrollStageRef = useRef<HTMLDivElement>(null)
    const { scrollYProgress } = useScroll({
        target: scrollStageRef,
        offset: ['start end', 'end start'],
    })

    const leftCardX = useTransform(scrollYProgress, [0, 0.5, 1], [-12, -34, -46])
    const leftCardRotate = useTransform(scrollYProgress, [0, 0.5, 1], [-5, -13, -16])
    const centerCardY = useTransform(scrollYProgress, [0, 0.5, 1], [18, -6, -18])
    const rightCardX = useTransform(scrollYProgress, [0, 0.5, 1], [12, 34, 46])
    const rightCardRotate = useTransform(scrollYProgress, [0, 0.5, 1], [5, 13, 16])

    return (
        <div className="flex flex-col w-full">
            {/* Editorial Asymmetric Hero + Live Hypergeometric Sandbox */}
            <section className="relative pt-14 pb-20 sm:pt-20 sm:pb-28 px-4 sm:px-6">
                <div className="max-w-[1320px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
                    {/* Left: Typography & CTAs */}
                    <div className="lg:col-span-7 flex flex-col items-start">
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.36, ease: EASE_OUT }}
                            className="inline-flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.22em] text-primary/90 mb-6"
                        >
                            <span className="h-px w-6 bg-primary/70" />
                            <span>Yu-Gi-Oh! Competitive Analytics</span>
                        </motion.div>

                        <motion.h1
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.42, delay: 0.05, ease: EASE_OUT }}
                            className="text-4xl sm:text-6xl xl:text-[68px] font-bold tracking-[-0.035em] text-white leading-[1.02] mb-6"
                        >
                            Master the math.
                            <br />
                            <span className="text-primary">Rule the duel.</span>
                        </motion.h1>

                        <motion.p
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.42, delay: 0.1, ease: EASE_OUT }}
                            className="text-base sm:text-lg text-slate-400 max-w-xl leading-relaxed mb-9"
                        >
                            Stop guessing ratios. Calculate exact hypergeometric opening odds, tag
                            starters and handtraps, simulate test hands, and track real tournament
                            meta shares from one workspace.
                        </motion.p>

                        <motion.div
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.42, delay: 0.15, ease: EASE_OUT }}
                            className="flex flex-wrap items-center gap-3.5 mb-12"
                        >
                            <Link
                                to={user ? '/decks' : '/login'}
                                className="group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-sm transition-colors shadow-[0_10px_30px_-10px_rgba(212,175,55,0.45)]"
                            >
                                <span>{user ? 'Open My Decks' : 'Start Analyzing'}</span>
                                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                            </Link>
                            <Link
                                to="/meta-report"
                                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] text-slate-200 border border-white/[0.09] font-medium text-sm transition-colors"
                            >
                                <BarChart3 className="w-4 h-4 text-primary" />
                                <span>View Meta Report</span>
                            </Link>
                        </motion.div>

                        {/* Spec strip instead of fake vanity metrics */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.5, delay: 0.22, ease: EASE_OUT }}
                            className="w-full pt-6 border-t border-white/[0.07] grid grid-cols-3 gap-4 max-w-lg"
                        >
                            <div>
                                <div className="font-mono text-xs text-slate-200 font-semibold">
                                    Hypergeometric
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                    Exact combinatorics
                                </div>
                            </div>
                            <div>
                                <div className="font-mono text-xs text-slate-200 font-semibold">
                                    YDK & Text
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                    Instant deck import
                                </div>
                            </div>
                            <div>
                                <div className="font-mono text-xs text-slate-200 font-semibold">
                                    Live Meta
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                    League & top cuts
                                </div>
                            </div>
                        </motion.div>
                    </div>

                    {/* Right: Live Interactive Odds Widget */}
                    <motion.div
                        initial={{ opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.48, delay: 0.12, ease: EASE_OUT }}
                        className="lg:col-span-5"
                    >
                        <div className="surface-panel-gold rounded-2xl p-5 sm:p-6 relative overflow-hidden">
                            <div className="flex items-center justify-between mb-5 pb-4 border-b border-white/[0.07]">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-lg bg-primary/12 border border-primary/25 flex items-center justify-center">
                                        <Calculator className="w-4 h-4 text-primary" />
                                    </div>
                                    <div>
                                        <h2 className="text-sm font-semibold text-white leading-tight">
                                            Opening Hand Odds
                                        </h2>
                                        <p className="text-[11px] text-slate-500">
                                            Interactive hypergeometric sandbox
                                        </p>
                                    </div>
                                </div>
                                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-1 rounded bg-white/[0.04] border border-white/[0.08] text-slate-400">
                                    Live Math
                                </span>
                            </div>

                            {/* Controls */}
                            <div className="space-y-4 mb-6">
                                {/* Deck Size + Turn Order */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1.5">
                                            Deck Size
                                        </span>
                                        <div className="grid grid-cols-3 p-1 rounded-lg bg-black/40 border border-white/[0.06]">
                                            {([40, 45, 60] as const).map((size) => (
                                                <button
                                                    key={size}
                                                    type="button"
                                                    onClick={() => setDeckSize(size)}
                                                    className={`relative py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                                                        deckSize === size
                                                            ? 'text-background-dark'
                                                            : 'text-slate-400 hover:text-slate-200'
                                                    }`}
                                                >
                                                    {deckSize === size && (
                                                        <motion.span
                                                            layoutId="hero-deck-size"
                                                            transition={SPRING_TACTILE}
                                                            className="absolute inset-0 bg-primary rounded-md"
                                                        />
                                                    )}
                                                    <span className="relative z-10">{size}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div>
                                        <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1.5">
                                            Turn Order
                                        </span>
                                        <div className="grid grid-cols-2 p-1 rounded-lg bg-black/40 border border-white/[0.06]">
                                            {(
                                                [
                                                    { size: 5, label: '1st (5)' },
                                                    { size: 6, label: '2nd (6)' },
                                                ] as const
                                            ).map((opt) => (
                                                <button
                                                    key={opt.size}
                                                    type="button"
                                                    onClick={() => setHandSize(opt.size)}
                                                    className={`relative py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                                                        handSize === opt.size
                                                            ? 'text-white'
                                                            : 'text-slate-400 hover:text-slate-200'
                                                    }`}
                                                >
                                                    {handSize === opt.size && (
                                                        <motion.span
                                                            layoutId="hero-hand-size"
                                                            transition={SPRING_TACTILE}
                                                            className="absolute inset-0 bg-white/[0.11] border border-white/10 rounded-md"
                                                        />
                                                    )}
                                                    <span className="relative z-10">{opt.label}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {/* Copies Slider */}
                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                                            Target Copies (e.g. Starters)
                                        </span>
                                        <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                                            {copies} / {deckSize}
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min={1}
                                        max={24}
                                        value={copies}
                                        onChange={(e) => setCopies(Number(e.target.value))}
                                        aria-label="Number of target copies in deck"
                                        className="w-full accent-primary cursor-pointer h-1.5 bg-white/10 rounded-lg"
                                    />
                                    <div className="flex justify-between mt-1.5">
                                        {[3, 6, 9, 12, 15, 18].map((preset) => (
                                            <button
                                                key={preset}
                                                type="button"
                                                onClick={() => setCopies(preset)}
                                                className={`text-[10px] font-mono px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                                                    copies === preset
                                                        ? 'text-primary bg-primary/15'
                                                        : 'text-slate-500 hover:text-slate-300'
                                                }`}
                                            >
                                                {preset}x
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Live Readout */}
                            <div className="space-y-3 pt-4 border-t border-white/[0.07]">
                                {[
                                    {
                                        label: 'Draw ≥ 1 Copy',
                                        value: odds.atLeastOne,
                                        barClass: 'bg-primary',
                                        textClass: 'text-white',
                                    },
                                    {
                                        label: 'Draw ≥ 2 Copies',
                                        value: odds.atLeastTwo,
                                        barClass: 'bg-emerald-400/80',
                                        textClass: 'text-slate-200',
                                    },
                                    {
                                        label: '0 Copies (Miss)',
                                        value: odds.zeroCopies,
                                        barClass: 'bg-rose-400/75',
                                        textClass: 'text-slate-400',
                                    },
                                ].map((row) => (
                                    <div key={row.label}>
                                        <div className="flex justify-between items-baseline text-xs mb-1">
                                            <span className="text-slate-400">{row.label}</span>
                                            <span
                                                className={`font-mono font-semibold tabular-nums ${row.textClass}`}
                                            >
                                                {row.value.toFixed(1)}%
                                            </span>
                                        </div>
                                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                            <motion.div
                                                className={`h-full rounded-full ${row.barClass}`}
                                                initial={false}
                                                animate={{ width: `${row.value}%` }}
                                                transition={{ duration: 0.28, ease: EASE_OUT }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Scroll Craft Visual Stage: Fanned Card Depth + Asymmetric Bento Showcase */}
            <section ref={scrollStageRef} className="py-16 sm:py-24 px-4 sm:px-6 border-t border-white/[0.06]">
                <div className="max-w-[1320px] mx-auto">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center mb-16">
                        <FadeIn className="lg:col-span-6">
                            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary/90">
                                Built For Tournament Prep
                            </span>
                            <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white mt-3 mb-4 leading-tight">
                                Every deck decision, backed by numbers instead of gut feeling.
                            </h2>
                            <p className="text-slate-400 text-sm sm:text-base leading-relaxed max-w-lg">
                                Tag each card by competitive role, simulate thousands of opening
                                hands, and benchmark your list against live local and regional
                                tournament results.
                            </p>
                        </FadeIn>

                        {/* Scroll-linked Card Fan */}
                        <div className="lg:col-span-6 flex items-center justify-center h-[230px] sm:h-[260px] relative select-none">
                            <motion.div
                                style={{ x: leftCardX, rotate: leftCardRotate }}
                                className="w-28 sm:w-36 aspect-[2.5/3.6] rounded-lg overflow-hidden border border-white/15 shadow-2xl shadow-black/80 absolute"
                            >
                                <img
                                    src="https://images.ygoprodeck.com/images/cards/14558127.jpg"
                                    alt="Ash Blossom & Joyous Spring"
                                    className="w-full h-full object-cover"
                                    loading="lazy"
                                />
                                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-2">
                                    <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-300">
                                        Handtrap
                                    </span>
                                </div>
                            </motion.div>

                            <motion.div
                                style={{ y: centerCardY }}
                                className="w-32 sm:w-40 aspect-[2.5/3.6] rounded-lg overflow-hidden border border-primary/50 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.95)] relative z-10"
                            >
                                <img
                                    src="https://images.ygoprodeck.com/images/cards/46986414.jpg"
                                    alt="Featured Card"
                                    className="w-full h-full object-cover"
                                    loading="lazy"
                                />
                                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-2 flex items-center justify-between">
                                    <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
                                        Starter
                                    </span>
                                    <span className="font-mono text-[10px] font-semibold text-primary tabular-nums">
                                        85.1%
                                    </span>
                                </div>
                            </motion.div>

                            <motion.div
                                style={{ x: rightCardX, rotate: rightCardRotate }}
                                className="w-28 sm:w-36 aspect-[2.5/3.6] rounded-lg overflow-hidden border border-white/15 shadow-2xl shadow-black/80 absolute"
                            >
                                <img
                                    src="https://images.ygoprodeck.com/images/cards/10045474.jpg"
                                    alt="Infinite Impermanence"
                                    className="w-full h-full object-cover"
                                    loading="lazy"
                                />
                                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-2">
                                    <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300">
                                        Non-Engine
                                    </span>
                                </div>
                            </motion.div>
                        </div>
                    </div>

                    {/* Asymmetric Bento Grid (replaces 3 generic AI icon-tile cards) */}
                    <StaggerContainer className="grid grid-cols-1 md:grid-cols-12 gap-5">
                        {/* Bento 1: Role Tagging & Odds (7 cols) */}
                        <StaggerItem className="md:col-span-7">
                            <InteractiveSurface className="surface-panel rounded-2xl p-6 h-full flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                                            <SlidersHorizontal className="w-3.5 h-3.5" />
                                            Deck Diagnostics
                                        </span>
                                        <span className="font-mono text-[11px] text-slate-500">
                                            40-Card Main
                                        </span>
                                    </div>
                                    <h3 className="text-xl font-bold text-white mb-2">
                                        Role Tagging & Consistency Breakdown
                                    </h3>
                                    <p className="text-sm text-slate-400 leading-relaxed mb-6 max-w-lg">
                                        Paint starters, extenders, handtraps, and bricks directly
                                        onto your decklist. Ratios and draw odds recalculate
                                        instantly as you tune slots.
                                    </p>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                    {SAMPLE_ROLES.map((role) => (
                                        <div
                                            key={role.label}
                                            className="p-3 rounded-xl bg-black/35 border border-white/[0.06]"
                                        >
                                            <div className="flex items-center gap-1.5 mb-2">
                                                <span
                                                    className={`w-1.5 h-1.5 rounded-full ${role.color}`}
                                                />
                                                <span className="text-[11px] font-medium text-slate-300">
                                                    {role.label}
                                                </span>
                                            </div>
                                            <div className="font-mono text-base font-semibold text-white tabular-nums">
                                                {role.pct}
                                            </div>
                                            <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                                                {role.count} cards
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </InteractiveSurface>
                        </StaggerItem>

                        {/* Bento 2: Live Meta Report (5 cols) */}
                        <StaggerItem className="md:col-span-5">
                            <InteractiveSurface className="surface-panel rounded-2xl p-6 h-full flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                                            <BarChart3 className="w-3.5 h-3.5" />
                                            Meta Report
                                        </span>
                                        <Link
                                            to="/meta-report"
                                            className="text-xs text-slate-400 hover:text-primary transition-colors inline-flex items-center gap-1"
                                        >
                                            Explore <ArrowRight className="w-3 h-3" />
                                        </Link>
                                    </div>
                                    <h3 className="text-xl font-bold text-white mb-2">
                                        Format Representation
                                    </h3>
                                    <p className="text-sm text-slate-400 leading-relaxed mb-5">
                                        Filter top-cut breakdowns by format, tournament, or month to
                                        prep your side deck with real data.
                                    </p>
                                </div>

                                <div className="space-y-2.5">
                                    {SAMPLE_META.map((item) => (
                                        <div key={item.name}>
                                            <div className="flex justify-between text-xs mb-1">
                                                <span className="text-slate-300 font-medium truncate pr-2">
                                                    {item.name}
                                                </span>
                                                <span className="font-mono text-slate-400 tabular-nums">
                                                    {item.share.toFixed(1)}%
                                                </span>
                                            </div>
                                            <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-primary/80"
                                                    style={{ width: `${item.share * 3}%` }}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </InteractiveSurface>
                        </StaggerItem>

                        {/* Bento 3: League Standings (5 cols) */}
                        <StaggerItem className="md:col-span-5">
                            <InteractiveSurface className="surface-panel rounded-2xl p-6 h-full flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                                            <Trophy className="w-3.5 h-3.5" />
                                            League System
                                        </span>
                                        <Link
                                            to="/league"
                                            className="text-xs text-slate-400 hover:text-primary transition-colors inline-flex items-center gap-1"
                                        >
                                            Standings <ArrowRight className="w-3 h-3" />
                                        </Link>
                                    </div>
                                    <h3 className="text-xl font-bold text-white mb-2">
                                        Local & Seasonal Rankings
                                    </h3>
                                    <p className="text-sm text-slate-400 leading-relaxed">
                                        Track cumulative league points, podium finishes, and player
                                        consistency across every event in the season.
                                    </p>
                                </div>

                                <div className="mt-6 pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs font-mono text-slate-400">
                                    <span>Auto-scored podiums</span>
                                    <span className="text-primary">Advance · Edison · Genesis</span>
                                </div>
                            </InteractiveSurface>
                        </StaggerItem>

                        {/* Bento 4: Combo Calculator & Deck Workflow (7 cols) */}
                        <StaggerItem className="md:col-span-7">
                            <InteractiveSurface className="surface-panel rounded-2xl p-6 h-full flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary">
                                            <Layers className="w-3.5 h-3.5" />
                                            Multi-Card Combos
                                        </span>
                                        <Link
                                            to={user ? '/import' : '/login'}
                                            className="text-xs text-slate-400 hover:text-primary transition-colors inline-flex items-center gap-1"
                                        >
                                            Import List <ArrowRight className="w-3 h-3" />
                                        </Link>
                                    </div>
                                    <h3 className="text-xl font-bold text-white mb-2">
                                        2-Card Combo Odds & Drag-and-Drop Builder
                                    </h3>
                                    <p className="text-sm text-slate-400 leading-relaxed max-w-xl">
                                        Import from YDK or plain text, reorder your Main, Extra, and
                                        Side Deck visually, and save custom multi-card combo
                                        conditions with exact opening probabilities.
                                    </p>
                                </div>

                                <div className="mt-6 flex flex-wrap gap-2">
                                    {[
                                        '1-Card Starter ≥ 1',
                                        'Starter + Extender',
                                        '≥ 2 Handtraps Going 2nd',
                                        'Zero Garnets in Hand',
                                    ].map((chip) => (
                                        <span
                                            key={chip}
                                            className="px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] font-mono text-[11px] text-slate-300"
                                        >
                                            {chip}
                                        </span>
                                    ))}
                                </div>
                            </InteractiveSurface>
                        </StaggerItem>
                    </StaggerContainer>
                </div>
            </section>
        </div>
    )
}
