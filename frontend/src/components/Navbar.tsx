import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
    ChevronRight,
    LogIn,
    LogOut,
    Menu,
    PanelLeftClose,
    User as UserIcon,
    X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
    getPageTitle,
    isNavItemActive,
    NAV_ITEMS,
    type NavItem,
} from '../config/navigation'
import { EASE_OUT, SPRING_TACTILE } from './motion/MotionPrimitives'

interface NavbarProps {
    railExpanded: boolean
    onToggleRail: () => void
}

const GROUP_LABELS: Record<NavItem['group'], string> = {
    workspace: 'Workspace',
    competitive: 'Competitive',
    admin: 'Admin',
}

function Navbar({ railExpanded, onToggleRail }: NavbarProps) {
    const location = useLocation()
    const { user, isAdmin, signOut } = useAuth()
    const [mobileOpen, setMobileOpen] = useState(false)

    const visibleItems = NAV_ITEMS.filter((item) => {
        if (item.adminOnly) return isAdmin
        if (item.private) return !!user
        return true
    })

    const groupedItems = (['workspace', 'competitive', 'admin'] as const)
        .map((group) => ({
            group,
            label: GROUP_LABELS[group],
            items: visibleItems.filter((item) => item.group === group),
        }))
        .filter((section) => section.items.length > 0)

    // Close mobile drawer on route change or Escape key
    useEffect(() => {
        setMobileOpen(false)
    }, [location.pathname])

    useEffect(() => {
        if (!mobileOpen) return
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setMobileOpen(false)
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [mobileOpen])

    const displayName =
        user?.user_metadata?.username || user?.email?.split('@')[0] || 'Duelist'
    const avatarSrc =
        user?.user_metadata?.avatar_url ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=181822&color=d4af37`

    return (
        <>
            {/* ============================================================
                1. DESKTOP ALWAYS-ON FLOATING SIDEBAR / ICON RAIL
               ============================================================ */}
            <motion.aside
                aria-label="Primary navigation"
                initial={false}
                animate={{ width: railExpanded ? 236 : 72 }}
                transition={{ duration: 0.24, ease: EASE_OUT }}
                className="hidden md:flex flex-col fixed top-3 bottom-3 left-3 z-50 rounded-2xl border border-white/[0.08] bg-surface-dark/92 backdrop-blur-2xl shadow-[0_16px_40px_-16px_rgba(0,0,0,0.8)] select-none"
            >
                {/* Edge Collapse/Expand Pill Button when collapsed */}
                {!railExpanded && (
                    <button
                        type="button"
                        onClick={onToggleRail}
                        title="Expand menu"
                        aria-label="Expand menu"
                        className="absolute -right-3 top-5 z-20 w-6 h-6 rounded-full bg-surface-dark border border-white/[0.14] text-slate-300 hover:text-primary hover:border-primary/40 flex items-center justify-center shadow-lg transition-colors cursor-pointer"
                    >
                        <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                )}

                {/* Rail Header: Brand + Collapse Toggle */}
                <div className="h-14 px-3 flex items-center justify-between border-b border-white/[0.06] shrink-0 overflow-hidden">
                    <Link
                        to="/"
                        className="flex items-center gap-2.5 min-w-0 overflow-hidden"
                    >
                        <div className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-white/[0.03] border border-white/[0.08] p-1.5 hover:border-primary/40 transition-colors">
                            <img
                                src="/logo.png"
                                alt="SolemnStats"
                                className="w-full h-full object-contain"
                            />
                        </div>
                        <motion.span
                            initial={false}
                            animate={{
                                opacity: railExpanded ? 1 : 0,
                                x: railExpanded ? 0 : -6,
                            }}
                            transition={{ duration: 0.16, ease: EASE_OUT }}
                            className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap"
                        >
                            SOLEMN<span className="text-primary">STATS</span>
                        </motion.span>
                    </Link>

                    {railExpanded && (
                        <button
                            type="button"
                            onClick={onToggleRail}
                            title="Collapse to icon rail"
                            aria-label="Collapse to icon rail"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
                        >
                            <PanelLeftClose className="w-4 h-4" />
                        </button>
                    )}
                </div>

                {/* Rail Navigation Groups */}
                <div
                    className={`flex-1 py-3 px-2.5 space-y-4 custom-scrollbar ${
                        railExpanded ? 'overflow-y-auto overflow-x-hidden' : 'overflow-visible'
                    }`}
                >
                    {groupedItems.map((section, sectionIdx) => (
                        <div key={section.group}>
                            {/* Section label when expanded, subtle divider when collapsed */}
                            <div className="h-5 px-2.5 flex items-center mb-1">
                                {railExpanded ? (
                                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 whitespace-nowrap">
                                        {section.label}
                                    </span>
                                ) : sectionIdx > 0 ? (
                                    <div className="w-full h-px bg-white/[0.07]" />
                                ) : null}
                            </div>

                            <div className="space-y-1">
                                {section.items.map((item) => {
                                    const Icon = item.icon
                                    const active = isNavItemActive(item, location.pathname)
                                    return (
                                        <Link
                                            key={item.to}
                                            to={item.to}
                                            title={!railExpanded ? item.label : undefined}
                                            className={`group relative flex items-center h-10 rounded-xl transition-colors ${
                                                railExpanded
                                                    ? 'gap-3 px-2.5'
                                                    : 'justify-center px-0'
                                            } ${
                                                active
                                                    ? 'text-primary'
                                                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                                            }`}
                                        >
                                            {active && (
                                                <motion.span
                                                    layoutId="rail-active-bg"
                                                    transition={SPRING_TACTILE}
                                                    className="absolute inset-0 rounded-xl bg-primary/[0.11] border border-primary/25"
                                                />
                                            )}
                                            {active && (
                                                <motion.span
                                                    layoutId="rail-active-bar"
                                                    transition={SPRING_TACTILE}
                                                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-primary"
                                                />
                                            )}

                                            <Icon
                                                className={`w-[18px] h-[18px] shrink-0 relative z-10 transition-colors ${
                                                    active
                                                        ? 'text-primary'
                                                        : 'text-slate-400 group-hover:text-slate-100'
                                                }`}
                                            />

                                            {railExpanded ? (
                                                <span className="relative z-10 text-[13px] font-medium whitespace-nowrap truncate">
                                                    {item.label}
                                                </span>
                                            ) : (
                                                <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+12px)] z-50 px-2.5 py-1 rounded-lg bg-[#14141d] border border-white/[0.12] text-xs font-medium text-slate-100 whitespace-nowrap shadow-xl shadow-black/70">
                                                    {item.label}
                                                </span>
                                            )}
                                        </Link>
                                    )
                                })}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Rail Footer: User Profile & Auth */}
                <div className="p-2.5 border-t border-white/[0.06] shrink-0">
                    {!railExpanded && user && (
                        <button
                            type="button"
                            onClick={signOut}
                            title="Sign out"
                            aria-label="Sign out"
                            className="group relative w-full h-9 mb-2 rounded-xl flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                            <LogOut className="w-4 h-4" />
                            <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+12px)] z-50 px-2.5 py-1 rounded-lg bg-[#14141d] border border-white/[0.12] text-xs font-medium text-rose-300 whitespace-nowrap shadow-xl shadow-black/70">
                                Sign out
                            </span>
                        </button>
                    )}

                    {user ? (
                        <div
                            className={`flex items-center ${
                                railExpanded ? 'gap-2' : 'justify-center'
                            }`}
                        >
                            <Link
                                to="/profile"
                                title={!railExpanded ? `${displayName} — Profile` : undefined}
                                className={`flex items-center rounded-xl transition-colors ${
                                    railExpanded
                                        ? 'gap-2.5 p-1.5 flex-1 min-w-0'
                                        : 'p-1 justify-center'
                                } ${
                                    location.pathname === '/profile'
                                        ? 'bg-primary/[0.11] border border-primary/25'
                                        : 'hover:bg-white/[0.05] border border-transparent'
                                }`}
                            >
                                <img
                                    src={avatarSrc}
                                    alt={displayName}
                                    className="w-8 h-8 rounded-lg object-cover border border-primary/35 shrink-0"
                                />
                                {railExpanded && (
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-semibold text-white truncate leading-tight">
                                            {displayName}
                                        </p>
                                        <p className="text-[10px] font-mono text-slate-500 truncate">
                                            Profile
                                        </p>
                                    </div>
                                )}
                            </Link>

                            {railExpanded && (
                                <button
                                    type="button"
                                    onClick={signOut}
                                    title="Sign out"
                                    aria-label="Sign out"
                                    className="p-2 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                                >
                                    <LogOut className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    ) : (
                        <Link
                            to="/login"
                            title={!railExpanded ? 'Sign In' : undefined}
                            className={`flex items-center h-10 rounded-xl bg-primary/12 hover:bg-primary/20 border border-primary/25 text-primary transition-colors ${
                                railExpanded ? 'gap-3 px-3' : 'justify-center'
                            }`}
                        >
                            <LogIn className="w-[18px] h-[18px] shrink-0" />
                            {railExpanded && (
                                <span className="text-xs font-semibold whitespace-nowrap">
                                    Sign In
                                </span>
                            )}
                        </Link>
                    )}
                </div>
            </motion.aside>

            {/* ============================================================
                2. MOBILE COMPACT HEADER + FLOATING DRAWER (#8 from video)
               ============================================================ */}
            <header className="md:hidden sticky top-0 z-50 h-14 px-3 border-b border-white/[0.06] bg-background-dark/85 backdrop-blur-xl flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <button
                        type="button"
                        onClick={() => setMobileOpen(true)}
                        aria-label="Open menu"
                        className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-slate-200 hover:border-primary/40 transition-colors cursor-pointer"
                    >
                        <Menu className="w-4 h-4" />
                    </button>

                    <Link to="/" className="flex items-center gap-2 min-w-0">
                        <img
                            src="/logo.png"
                            alt="SolemnStats"
                            className="w-7 h-7 object-contain shrink-0"
                        />
                        <span className="font-display text-base font-bold tracking-tight text-white truncate">
                            SOLEMN<span className="text-primary">STATS</span>
                        </span>
                    </Link>

                    <span className="ml-1 px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.07] font-mono text-[10px] text-slate-400 truncate">
                        {getPageTitle(location.pathname)}
                    </span>
                </div>

                {user ? (
                    <Link
                        to="/profile"
                        className="w-8 h-8 rounded-full border border-primary/40 overflow-hidden shrink-0"
                        title={displayName}
                    >
                        <img
                            src={avatarSrc}
                            alt={displayName}
                            className="w-full h-full object-cover"
                        />
                    </Link>
                ) : (
                    <Link
                        to="/login"
                        className="px-3 py-1.5 rounded-lg bg-primary text-background-dark font-semibold text-xs shrink-0"
                    >
                        Sign In
                    </Link>
                )}
            </header>

            {/* Mobile Floating Drawer */}
            <AnimatePresence>
                {mobileOpen && (
                    <div className="md:hidden fixed inset-0 z-[100]">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            onClick={() => setMobileOpen(false)}
                            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
                        />

                        <motion.aside
                            aria-label="Mobile navigation"
                            initial={{ opacity: 0, x: -24, scale: 0.97 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            exit={{ opacity: 0, x: -20, scale: 0.97 }}
                            transition={{ duration: 0.24, ease: EASE_OUT }}
                            className="absolute top-3 bottom-3 left-3 w-[calc(100vw-24px)] max-w-[300px] rounded-2xl border border-white/[0.1] bg-surface-dark/95 backdrop-blur-2xl shadow-2xl shadow-black/90 flex flex-col overflow-hidden"
                        >
                            {/* Drawer Header */}
                            <div className="h-14 px-4 flex items-center justify-between border-b border-white/[0.06] shrink-0">
                                <Link
                                    to="/"
                                    onClick={() => setMobileOpen(false)}
                                    className="flex items-center gap-2.5"
                                >
                                    <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] p-1 flex items-center justify-center">
                                        <img
                                            src="/logo.png"
                                            alt="SolemnStats"
                                            className="w-full h-full object-contain"
                                        />
                                    </div>
                                    <span className="font-display text-base font-bold tracking-tight text-white">
                                        SOLEMN<span className="text-primary">STATS</span>
                                    </span>
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => setMobileOpen(false)}
                                    aria-label="Close menu"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Grouped Links */}
                            <div className="flex-1 overflow-y-auto p-3 space-y-5 custom-scrollbar">
                                {groupedItems.map((section) => (
                                    <div key={section.group}>
                                        <p className="px-2.5 mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">
                                            {section.label}
                                        </p>
                                        <div className="space-y-1">
                                            {section.items.map((item) => {
                                                const Icon = item.icon
                                                const active = isNavItemActive(
                                                    item,
                                                    location.pathname
                                                )
                                                return (
                                                    <Link
                                                        key={item.to}
                                                        to={item.to}
                                                        onClick={() => setMobileOpen(false)}
                                                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                                                            active
                                                                ? 'bg-primary/[0.12] border-primary/25 text-primary'
                                                                : 'border-transparent text-slate-300 hover:text-white hover:bg-white/[0.04]'
                                                        }`}
                                                    >
                                                        <Icon
                                                            className={`w-4 h-4 shrink-0 ${
                                                                active
                                                                    ? 'text-primary'
                                                                    : 'text-slate-400'
                                                            }`}
                                                        />
                                                        <span>{item.label}</span>
                                                    </Link>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Drawer Footer */}
                            <div className="p-3 border-t border-white/[0.06] shrink-0">
                                {user ? (
                                    <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                                        <Link
                                            to="/profile"
                                            onClick={() => setMobileOpen(false)}
                                            className="flex items-center gap-2.5 flex-1 min-w-0"
                                        >
                                            <img
                                                src={avatarSrc}
                                                alt={displayName}
                                                className="w-9 h-9 rounded-lg object-cover border border-primary/35 shrink-0"
                                            />
                                            <div className="min-w-0">
                                                <p className="text-xs font-semibold text-white truncate">
                                                    {displayName}
                                                </p>
                                                <p className="text-[10px] text-slate-500 flex items-center gap-1">
                                                    <UserIcon className="w-2.5 h-2.5" />
                                                    View Profile
                                                </p>
                                            </div>
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setMobileOpen(false)
                                                signOut()
                                            }}
                                            aria-label="Sign out"
                                            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                        >
                                            <LogOut className="w-4 h-4" />
                                        </button>
                                    </div>
                                ) : (
                                    <Link
                                        to="/login"
                                        onClick={() => setMobileOpen(false)}
                                        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-background-dark font-semibold text-xs"
                                    >
                                        <LogIn className="w-3.5 h-3.5" />
                                        <span>Sign In / Create Account</span>
                                    </Link>
                                )}
                            </div>
                        </motion.aside>
                    </div>
                )}
            </AnimatePresence>
        </>
    )
}

export default Navbar
