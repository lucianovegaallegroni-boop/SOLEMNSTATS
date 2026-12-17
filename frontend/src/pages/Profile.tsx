import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
    ArrowUpRight,
    Calendar,
    Camera,
    Check,
    Layers,
    Mail,
    Plus,
    Save,
    Search,
    Shield,
    Sparkles,
    X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { supabase } from '../lib/supabase'
import { API_BASE_URL } from '../config'
import {
    EASE_OUT,
    InteractiveSurface,
    StaggerContainer,
    StaggerItem,
} from '../components/motion/MotionPrimitives'

interface ProfileDeck {
    id: number
    name: string
    createdAt: string
    totalCards: number
    coverImageUrl?: string
    cards?: Array<{
        area?: string
        quantity?: number
        imageUrl?: string
        image_url?: string
    }>
}

function getCroppedCover(deck: ProfileDeck): string {
    const firstImg = deck.cards?.find((c) => c.imageUrl || c.image_url)
    const raw = deck.coverImageUrl || firstImg?.imageUrl || firstImg?.image_url
    if (!raw) return 'https://images.ygoprodeck.com/images/cards/back_high.jpg'
    if (raw.includes('back_high')) return raw
    return raw
        .replace('/cards/', '/cards_cropped/')
        .replace('/cards_small/', '/cards_cropped/')
}

export default function Profile() {
    const { user, session } = useAuth()
    const { showToast } = useToast()

    const [saving, setSaving] = useState(false)
    const [username, setUsername] = useState(user?.user_metadata?.username || '')
    const [fullName, setFullName] = useState(user?.user_metadata?.full_name || '')
    const [phoneNumber, setPhoneNumber] = useState(user?.user_metadata?.phone_number || '')
    const [rank, setRank] = useState(user?.user_metadata?.rank || 'Legendary Duelist')
    const [avatarUrl, setAvatarUrl] = useState(user?.user_metadata?.avatar_url || '')

    const [decks, setDecks] = useState<ProfileDeck[]>([])
    const [loadingDecks, setLoadingDecks] = useState(true)

    // Card Avatar Picker Modal
    const [showSearch, setShowSearch] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<any[]>([])
    const [isSearching, setIsSearching] = useState(false)

    // Sync state if user finishes loading after mount
    useEffect(() => {
        if (!user) return
        setUsername(user.user_metadata?.username || '')
        setFullName(user.user_metadata?.full_name || '')
        setPhoneNumber(user.user_metadata?.phone_number || '')
        setRank(user.user_metadata?.rank || 'Legendary Duelist')
        setAvatarUrl(user.user_metadata?.avatar_url || '')
        fetchUserDecks()
    }, [user, session?.access_token])

    // Card search for avatar
    useEffect(() => {
        if (searchQuery.trim().length < 2) {
            setSearchResults([])
            return
        }
        const timer = setTimeout(() => {
            setIsSearching(true)
            fetch(`${API_BASE_URL}/api/cards?q=${encodeURIComponent(searchQuery.trim())}`)
                .then((res) => res.json())
                .then((data) => setSearchResults(Array.isArray(data) ? data.slice(0, 20) : []))
                .catch((err) => console.error('Search error:', err))
                .finally(() => setIsSearching(false))
        }, 350)
        return () => clearTimeout(timer)
    }, [searchQuery])

    const fetchUserDecks = async () => {
        if (!user || !session?.access_token) {
            setLoadingDecks(false)
            return
        }
        setLoadingDecks(true)
        try {
            const deckRes = await fetch(`${API_BASE_URL}/api/decks`, {
                headers: {
                    Authorization: `Bearer ${session.access_token}`,
                },
            })
            const deckData = deckRes.ok ? await deckRes.json() : []
            setDecks(Array.isArray(deckData) ? deckData : [])
        } catch (err) {
            console.error('Error fetching profile decks:', err)
        } finally {
            setLoadingDecks(false)
        }
    }

    const deckStats = useMemo(() => {
        const totalDecks = decks.length
        const totalCards = decks.reduce((acc, d) => acc + (Number(d.totalCards) || 0), 0)
        const mainCounts = decks.map((d) =>
            (d.cards || [])
                .filter((c) => c.area === 'MAIN')
                .reduce((acc, c) => acc + (Number(c.quantity) || 1), 0)
        )
        const avgMain =
            mainCounts.length > 0
                ? Math.round(mainCounts.reduce((a, b) => a + b, 0) / mainCounts.length)
                : 0
        return { totalDecks, totalCards, avgMain, recent: decks.slice(0, 4) }
    }, [decks])

    const handleUpdateProfile = async (e?: React.FormEvent) => {
        if (e) e.preventDefault()
        setSaving(true)

        try {
            const { error: authError } = await supabase.auth.updateUser({
                data: {
                    username,
                    full_name: fullName,
                    phone_number: phoneNumber,
                    rank,
                    avatar_url: avatarUrl,
                },
            })
            if (authError) throw authError

            const { error: profileError } = await supabase.from('profiles').upsert({
                id: user?.id,
                username,
                full_name: fullName,
                phone_number: phoneNumber,
                avatar_url: avatarUrl,
                updated_at: new Date().toISOString(),
            })
            if (profileError) throw profileError

            showToast('Profile updated successfully', 'success')
        } catch (error: any) {
            console.error('Update profile error:', error)
            showToast(error.message || 'Failed to update profile', 'error')
        } finally {
            setSaving(false)
        }
    }

    const selectCardAsAvatar = async (card: any) => {
        const croppedUrl = `https://images.ygoprodeck.com/images/cards_cropped/${card.id}.jpg`
        setAvatarUrl(croppedUrl)
        setShowSearch(false)
        setSearchQuery('')
        setSearchResults([])

        try {
            await supabase.auth.updateUser({
                data: {
                    username,
                    full_name: fullName,
                    phone_number: phoneNumber,
                    rank,
                    avatar_url: croppedUrl,
                },
            })

            await supabase.from('profiles').upsert({
                id: user?.id,
                avatar_url: croppedUrl,
                updated_at: new Date().toISOString(),
            })

            showToast(`Avatar updated to ${card.name}`, 'success')
        } catch (e) {
            console.error(e)
            showToast('Failed to save avatar', 'error')
        }
    }

    const displayName = fullName || username || user?.email?.split('@')[0] || 'Duelist'
    const displayAvatar =
        avatarUrl ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(
            displayName
        )}&background=181822&color=d4af37&size=200&bold=true`

    return (
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Header */}
            <header className="pb-5 border-b border-white/[0.06]">
                <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-primary/90 mb-2">
                    <span className="h-px w-5 bg-primary/70" />
                    <span>Duelist Profile</span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white leading-tight">
                    Account & Overview
                </h1>
            </header>

            {/* Row 1: V22 Bento Profile Hero + Real Stats */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Hero Identity Card (8 cols) */}
                <section className="lg:col-span-8 surface-panel-gold rounded-2xl p-6 flex flex-col sm:flex-row items-center sm:items-start gap-6">
                    <button
                        type="button"
                        onClick={() => setShowSearch(true)}
                        className="relative group shrink-0 cursor-pointer"
                        title="Change card avatar"
                    >
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-primary/50 p-1 bg-black/50 overflow-hidden shadow-2xl">
                            <img
                                src={displayAvatar}
                                alt={displayName}
                                className="w-full h-full rounded-xl object-cover"
                            />
                        </div>
                        <span className="absolute -bottom-2 -right-2 w-8 h-8 rounded-xl bg-primary text-background-dark flex items-center justify-center shadow-lg border-2 border-surface-dark group-hover:scale-105 transition-transform">
                            <Camera className="w-4 h-4" />
                        </span>
                    </button>

                    <div className="flex-1 text-center sm:text-left min-w-0">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/12 border border-primary/25 font-mono text-[10px] uppercase tracking-wider text-primary mb-2">
                            <Shield className="w-3 h-3" />
                            <span>{rank || 'Duelist'}</span>
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-bold text-white truncate">
                            {displayName}
                        </h2>
                        {username && (
                            <p className="font-mono text-xs text-slate-400 mt-0.5">@{username}</p>
                        )}

                        <div className="flex flex-wrap justify-center sm:justify-start gap-2.5 mt-4">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/30 border border-white/[0.07] text-xs text-slate-300">
                                <Mail className="w-3.5 h-3.5 text-slate-500" />
                                {user?.email || 'Not signed in'}
                            </span>
                            {user?.created_at && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/30 border border-white/[0.07] font-mono text-xs text-slate-400">
                                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                                    Joined {new Date(user.created_at).toLocaleDateString()}
                                </span>
                            )}
                        </div>
                    </div>
                </section>

                {/* Real Deck Metrics Bento Stack (4 cols) */}
                <StaggerContainer className="lg:col-span-4 grid grid-cols-3 lg:grid-cols-1 gap-3">
                    <StaggerItem>
                        <InteractiveSurface className="surface-panel rounded-2xl p-4 flex items-center justify-between">
                            <div>
                                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                    Saved Decks
                                </p>
                                <p className="font-mono text-2xl font-bold text-primary tabular-nums mt-0.5">
                                    {loadingDecks ? '—' : deckStats.totalDecks}
                                </p>
                            </div>
                            <Layers className="w-5 h-5 text-primary/70 hidden sm:block" />
                        </InteractiveSurface>
                    </StaggerItem>

                    <StaggerItem>
                        <InteractiveSurface className="surface-panel rounded-2xl p-4 flex items-center justify-between">
                            <div>
                                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                    Total Cards
                                </p>
                                <p className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5">
                                    {loadingDecks ? '—' : deckStats.totalCards}
                                </p>
                            </div>
                            <Sparkles className="w-5 h-5 text-slate-500 hidden sm:block" />
                        </InteractiveSurface>
                    </StaggerItem>

                    <StaggerItem>
                        <InteractiveSurface className="surface-panel rounded-2xl p-4 flex items-center justify-between">
                            <div>
                                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                    Avg Main Size
                                </p>
                                <p className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5">
                                    {loadingDecks
                                        ? '—'
                                        : deckStats.avgMain > 0
                                        ? `${deckStats.avgMain}`
                                        : '0'}
                                </p>
                            </div>
                            <span className="font-mono text-[10px] text-slate-500 hidden sm:block">
                                cards
                            </span>
                        </InteractiveSurface>
                    </StaggerItem>
                </StaggerContainer>
            </div>

            {/* Row 2: Account Settings (7 cols) + Recent Decks V22 Collection (5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Account Settings Form */}
                <section className="lg:col-span-7 surface-panel rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-white/[0.06]">
                        <h3 className="text-base font-bold text-white">Account Settings</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Manage your public duelist identity and contact details
                        </p>
                    </div>

                    <form onSubmit={handleUpdateProfile} className="p-6 space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                    Username
                                </label>
                                <input
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    placeholder="AncientDuelist"
                                    className="w-full bg-black/35 border border-white/[0.09] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                    Full Name
                                </label>
                                <input
                                    type="text"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    placeholder="Seto Kaiba"
                                    className="w-full bg-black/35 border border-white/[0.09] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                    Phone / WhatsApp
                                </label>
                                <input
                                    type="text"
                                    value={phoneNumber}
                                    onChange={(e) => setPhoneNumber(e.target.value)}
                                    placeholder="+507 6000-0000"
                                    className="w-full bg-black/35 border border-white/[0.09] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                    Duelist Rank
                                </label>
                                <input
                                    type="text"
                                    value={rank}
                                    onChange={(e) => setRank(e.target.value)}
                                    placeholder="Legendary Duelist"
                                    className="w-full bg-black/35 border border-white/[0.09] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Email (read-only)
                            </label>
                            <input
                                type="text"
                                value={user?.email || ''}
                                disabled
                                className="w-full bg-black/20 border border-white/[0.05] rounded-xl px-3.5 py-2.5 text-sm text-slate-500 cursor-not-allowed"
                            />
                        </div>

                        <div className="pt-3 border-t border-white/[0.06] flex justify-end">
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors shadow-[0_8px_24px_-8px_rgba(212,175,55,0.45)] disabled:opacity-50 cursor-pointer"
                            >
                                <Save className="w-4 h-4" />
                                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                            </button>
                        </div>
                    </form>
                </section>

                {/* Recent Decks V22 Collection Strip */}
                <section className="lg:col-span-5 surface-panel rounded-2xl overflow-hidden flex flex-col">
                    <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
                        <div>
                            <h3 className="text-base font-bold text-white">Recent Decks</h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Jump straight into deck analysis
                            </p>
                        </div>
                        <Link
                            to="/decks"
                            className="text-xs text-primary hover:text-primary-bright transition-colors inline-flex items-center gap-1"
                        >
                            View All
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>

                    <div className="p-4 flex-1 flex flex-col gap-2.5">
                        {loadingDecks ? (
                            <div className="py-12 flex justify-center">
                                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                            </div>
                        ) : deckStats.recent.length > 0 ? (
                            deckStats.recent.map((deck) => (
                                <Link
                                    key={deck.id}
                                    to={`/dashboard/${deck.id}`}
                                    className="group flex items-center gap-3.5 p-3 rounded-xl bg-black/25 border border-white/[0.06] hover:border-primary/35 hover:bg-white/[0.03] transition-colors"
                                >
                                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-white/[0.1] bg-black shrink-0">
                                        <img
                                            src={getCroppedCover(deck)}
                                            alt={deck.name}
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                        />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold text-white group-hover:text-primary transition-colors truncate">
                                            {deck.name}
                                        </p>
                                        <p className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
                                            {deck.totalCards} cards ·{' '}
                                            {new Date(deck.createdAt).toLocaleDateString()}
                                        </p>
                                    </div>
                                    <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-primary transition-colors shrink-0" />
                                </Link>
                            ))
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
                                <p className="text-xs text-slate-500 mb-3">No saved decks yet</p>
                                <Link
                                    to="/import"
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary/14 hover:bg-primary text-primary hover:text-background-dark border border-primary/25 text-xs font-semibold transition-colors"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    Create Deck
                                </Link>
                            </div>
                        )}
                    </div>
                </section>
            </div>

            {/* Card Avatar Picker Modal */}
            <AnimatePresence>
                {showSearch && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                            onClick={() => setShowSearch(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="surface-panel-gold rounded-2xl w-full max-w-2xl overflow-hidden relative z-10"
                        >
                            <div className="px-6 py-4 border-b border-white/[0.07] flex justify-between items-center">
                                <div>
                                    <h3 className="text-base font-bold text-white">
                                        Select Card Avatar
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Search any Yu-Gi-Oh! card to crop its artwork as your avatar
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowSearch(false)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="p-6 space-y-5">
                                <div className="relative">
                                    <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        autoFocus
                                        type="text"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Search card name (e.g. Dark Magician, Ash Blossom)..."
                                        className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none"
                                    />
                                </div>

                                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-[50vh] overflow-y-auto custom-scrollbar pr-1">
                                    {isSearching ? (
                                        <div className="col-span-full py-16 text-center">
                                            <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                                            <p className="font-mono text-xs text-slate-500">
                                                Searching cards...
                                            </p>
                                        </div>
                                    ) : searchResults.length > 0 ? (
                                        searchResults.map((card) => (
                                            <button
                                                key={card.id}
                                                type="button"
                                                onClick={() => selectCardAsAvatar(card)}
                                                className="relative aspect-[2.5/3.6] group rounded-lg overflow-hidden border border-white/[0.1] hover:border-primary transition-all cursor-pointer"
                                            >
                                                <img
                                                    src={card.image_url_small}
                                                    alt={card.name}
                                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                                />
                                                <div className="absolute inset-0 bg-primary/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                    <span className="w-7 h-7 rounded-full bg-primary text-background-dark flex items-center justify-center shadow-lg">
                                                        <Check className="w-4 h-4" />
                                                    </span>
                                                </div>
                                            </button>
                                        ))
                                    ) : searchQuery.trim().length >= 2 ? (
                                        <div className="col-span-full py-16 text-center font-mono text-xs text-slate-500">
                                            No cards found for "{searchQuery}"
                                        </div>
                                    ) : (
                                        <div className="col-span-full py-16 text-center font-mono text-xs text-slate-500">
                                            Type at least 2 characters to search
                                        </div>
                                    )}
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </main>
    )
}
