import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
    ArrowUpRight,
    Check,
    FolderOpen,
    Layers,
    Pencil,
    Plus,
    Search,
    Share2,
    Trash2,
} from 'lucide-react'
import { API_BASE_URL } from '../config'
import { ConfirmationModal } from '../components/ConfirmationModal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import {
    InteractiveSurface,
    StaggerContainer,
    StaggerItem,
} from '../components/motion/MotionPrimitives'

interface DeckCard {
    area?: string
    quantity?: number
    imageUrl?: string
    image_url?: string
}

interface Deck {
    id: number
    name: string
    createdAt: string
    totalCards: number
    coverImageUrl?: string
    rawList: string
    cards: DeckCard[]
}

function getCroppedImage(url: string | undefined) {
    if (!url) return 'https://images.ygoprodeck.com/images/cards/back_high.jpg'
    if (url.includes('back_high')) return url
    return url
        .replace('/cards/', '/cards_cropped/')
        .replace('/cards_small/', '/cards_cropped/')
}

function getDeckSectionCounts(cards: DeckCard[] = []) {
    let main = 0
    let extra = 0
    let side = 0
    for (const c of cards) {
        const qty = Number(c.quantity) || 1
        if (c.area === 'MAIN') main += qty
        else if (c.area === 'EXTRA') extra += qty
        else if (c.area === 'SIDE') side += qty
    }
    return { main, extra, side }
}

function Decks() {
    const { user, session } = useAuth()
    const { showToast } = useToast()

    const [decks, setDecks] = useState<Deck[]>([])
    const [loading, setLoading] = useState(true)
    const [searchQuery, setSearchQuery] = useState('')
    const [copiedId, setCopiedId] = useState<number | null>(null)

    const [modalConfig, setModalConfig] = useState<{
        isOpen: boolean
        title: string
        message: string
        onConfirm: () => void
        type?: 'primary' | 'danger'
    }>({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: () => {},
    })

    useEffect(() => {
        fetchDecks()
    }, [user, session?.access_token])

    const fetchDecks = () => {
        if (!session?.access_token) {
            setDecks([])
            setLoading(false)
            return
        }
        setLoading(true)
        fetch(`${API_BASE_URL}/api/decks`, {
            headers: {
                Authorization: `Bearer ${session.access_token}`,
            },
        })
            .then((response) => (response.ok ? response.json() : []))
            .then((data) => {
                setDecks(Array.isArray(data) ? data : [])
                setLoading(false)
            })
            .catch((error) => {
                console.error('Error fetching decks:', error)
                setLoading(false)
            })
    }

    const filteredDecks = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return decks
        return decks.filter((d) => d.name.toLowerCase().includes(q))
    }, [decks, searchQuery])

    const handleShare = (deckId: number, deckName: string) => {
        navigator.clipboard.writeText(`${window.location.origin}/dashboard/${deckId}`)
        setCopiedId(deckId)
        showToast(`Link copied for "${deckName}"`, 'success')
        window.setTimeout(() => {
            setCopiedId((prev) => (prev === deckId ? null : prev))
        }, 2000)
    }

    const handleDelete = (id: number, name: string) => {
        setModalConfig({
            isOpen: true,
            title: 'Delete Deck',
            message: `Are you sure you want to delete "${name}"? This action cannot be undone.`,
            type: 'danger',
            onConfirm: async () => {
                if (!session?.access_token) {
                    showToast('Please sign in to delete decks', 'error')
                    setModalConfig((prev) => ({ ...prev, isOpen: false }))
                    return
                }
                try {
                    const response = await fetch(`${API_BASE_URL}/api/deck/${id}`, {
                        method: 'DELETE',
                        headers: {
                            Authorization: `Bearer ${session.access_token}`,
                        },
                    })

                    if (response.ok) {
                        setDecks((prev) => prev.filter((deck) => deck.id !== id))
                        showToast(`Deleted "${name}"`, 'info')
                    } else {
                        const err = await response.json().catch(() => ({}))
                        showToast(err.error || 'Failed to delete deck', 'error')
                    }
                } catch (error) {
                    console.error('Error deleting deck:', error)
                    showToast('Connection error while deleting deck', 'error')
                } finally {
                    setModalConfig((prev) => ({ ...prev, isOpen: false }))
                }
            },
        })
    }

    return (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Header */}
            <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 pb-5 border-b border-white/[0.06]">
                <div>
                    <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-primary/90 mb-2">
                        <span className="h-px w-5 bg-primary/70" />
                        <span>Deck Collection</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white leading-tight">
                            My Decks
                        </h1>
                        {!loading && (
                            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] font-mono text-xs text-slate-400 tabular-nums">
                                {decks.length}
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-slate-400 mt-1.5">
                        Create, tune, and simulate opening hand probabilities across your saved
                        lists.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {decks.length > 0 && (
                        <div className="relative flex-1 sm:w-60">
                            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search decks..."
                                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-surface-dark border border-white/[0.08] focus:border-primary/50 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
                            />
                        </div>
                    )}

                    <Link
                        to="/import"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors shadow-[0_8px_24px_-8px_rgba(212,175,55,0.45)] shrink-0"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Create Deck</span>
                    </Link>
                </div>
            </header>

            {/* Content */}
            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {[0, 1, 2].map((skeleton) => (
                        <div
                            key={skeleton}
                            className="surface-panel rounded-2xl overflow-hidden animate-pulse"
                        >
                            <div className="h-32 bg-white/[0.03]" />
                            <div className="p-5 space-y-3">
                                <div className="h-5 w-2/3 rounded bg-white/[0.06]" />
                                <div className="h-4 w-1/2 rounded bg-white/[0.04]" />
                                <div className="h-9 w-full rounded-xl bg-white/[0.04] mt-4" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : decks.length === 0 ? (
                <div className="surface-panel rounded-2xl py-20 px-6 text-center border-dashed">
                    <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mx-auto mb-4">
                        <FolderOpen className="w-6 h-6 text-slate-500" />
                    </div>
                    <h3 className="text-lg font-bold text-white mb-1.5">No decks saved yet</h3>
                    <p className="text-sm text-slate-400 max-w-sm mx-auto mb-6">
                        Build your first deck list to unlock live ratio checks, opening hand
                        simulations, and combo probability tracking.
                    </p>
                    <Link
                        to="/import"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Create Your First Deck</span>
                    </Link>
                </div>
            ) : filteredDecks.length === 0 ? (
                <div className="surface-panel rounded-2xl py-16 text-center">
                    <p className="font-mono text-xs text-slate-500">
                        No decks match "{searchQuery}"
                    </p>
                </div>
            ) : (
                <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filteredDecks.map((deck) => {
                        const coverCard =
                            (deck.cards || []).find((c) => c.imageUrl || c.image_url) ||
                            (deck.cards || [])[0]
                        const rawCoverImage =
                            deck.coverImageUrl || coverCard?.imageUrl || coverCard?.image_url
                        const coverImage = getCroppedImage(rawCoverImage)
                        const counts = getDeckSectionCounts(deck.cards)

                        return (
                            <StaggerItem key={deck.id}>
                                <InteractiveSurface className="surface-panel hover:border-primary/30 rounded-2xl overflow-hidden flex flex-col h-full group transition-colors">
                                    {/* Collections V22 Artwork Header Banner */}
                                    <Link
                                        to={`/dashboard/${deck.id}`}
                                        className="relative h-32 w-full overflow-hidden bg-black/60 block border-b border-white/[0.06]"
                                    >
                                        <img
                                            src={coverImage}
                                            alt={deck.name}
                                            className="w-full h-full object-cover opacity-55 group-hover:opacity-75 group-hover:scale-105 transition-all duration-500"
                                            loading="lazy"
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-[#111118] via-[#111118]/35 to-transparent" />

                                        {/* Top badges */}
                                        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                                            <span className="px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-md border border-white/[0.1] font-mono text-[10px] text-slate-300 tabular-nums">
                                                {new Date(deck.createdAt).toLocaleDateString()}
                                            </span>
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-md border border-primary/30 font-mono text-[10px] font-semibold text-primary tabular-nums">
                                                <Layers className="w-3 h-3" />
                                                {deck.totalCards} cards
                                            </span>
                                        </div>

                                        {/* Ace thumbnail & Title anchored at bottom of banner */}
                                        <div className="absolute bottom-3 left-4 right-4 flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl border border-primary/40 overflow-hidden bg-black shrink-0 shadow-lg">
                                                <img
                                                    src={coverImage}
                                                    alt=""
                                                    className="w-full h-full object-cover"
                                                />
                                            </div>
                                            <h3 className="text-base font-bold text-white truncate group-hover:text-primary transition-colors">
                                                {deck.name}
                                            </h3>
                                        </div>
                                    </Link>

                                    {/* Card Body: Section Pills + Action Bar */}
                                    <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.07] font-mono text-[11px] text-slate-300 tabular-nums">
                                                Main{' '}
                                                <strong className="text-primary">
                                                    {counts.main}
                                                </strong>
                                            </span>
                                            <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.07] font-mono text-[11px] text-slate-400 tabular-nums">
                                                Extra{' '}
                                                <strong className="text-slate-200">
                                                    {counts.extra}
                                                </strong>
                                            </span>
                                            <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.07] font-mono text-[11px] text-slate-400 tabular-nums">
                                                Side{' '}
                                                <strong className="text-slate-200">
                                                    {counts.side}
                                                </strong>
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-2 pt-3 border-t border-white/[0.06]">
                                            <Link
                                                to={`/dashboard/${deck.id}`}
                                                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-primary/14 hover:bg-primary text-primary hover:text-background-dark border border-primary/25 font-semibold text-xs transition-colors"
                                            >
                                                <span>Open Analysis</span>
                                                <ArrowUpRight className="w-3.5 h-3.5" />
                                            </Link>

                                            <button
                                                type="button"
                                                onClick={() => handleShare(deck.id, deck.name)}
                                                title="Copy deck link"
                                                className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-slate-400 hover:text-white transition-colors cursor-pointer"
                                            >
                                                {copiedId === deck.id ? (
                                                    <Check className="w-4 h-4 text-emerald-400" />
                                                ) : (
                                                    <Share2 className="w-4 h-4" />
                                                )}
                                            </button>

                                            <Link
                                                to={`/edit-deck/${deck.id}`}
                                                title="Edit deck"
                                                className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-slate-400 hover:text-white transition-colors"
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </Link>

                                            <button
                                                type="button"
                                                onClick={() => handleDelete(deck.id, deck.name)}
                                                title="Delete deck"
                                                className="p-2 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/30 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                </InteractiveSurface>
                            </StaggerItem>
                        )
                    })}
                </StaggerContainer>
            )}

            <ConfirmationModal
                {...modalConfig}
                onCancel={() => setModalConfig((prev) => ({ ...prev, isOpen: false }))}
            />
        </main>
    )
}

export default Decks
