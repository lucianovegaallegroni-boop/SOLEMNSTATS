import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
    ImagePlus,
    ListPlus,
    MessageCircle,
    Plus,
    Search,
    Send,
    Store,
    Trash2,
    X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { API_BASE_URL } from '../config'
import {
    EASE_OUT,
    InteractiveSurface,
    SPRING_TACTILE,
    StaggerContainer,
    StaggerItem,
} from '../components/motion/MotionPrimitives'

interface MarketItem {
    id: string
    userId?: string
    isOwner?: boolean
    type: 'sell' | 'buy'
    cardName: string
    price: string | number
    currency: string
    sellerName: string
    sellerPhone: string
    location: string
    imageUrl: string
    images?: string[]
    description?: string
    condition: string
    rarity: string
    postedAt: string
}

export default function Market() {
    const { user, session } = useAuth()
    const { showToast } = useToast()

    const [viewMode, setViewMode] = useState<'buy' | 'sell'>('sell')
    const [showListModal, setShowListModal] = useState(false)
    const [searchTerm, setSearchTerm] = useState('')
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [items, setItems] = useState<MarketItem[]>([])

    const [newItem, setNewItem] = useState<{
        type: 'sell' | 'buy'
        cardName: string
        price: string | number
        description: string
        condition: string
        rarity: string
        location: string
        images?: string[]
    }>({
        type: 'sell',
        cardName: '',
        price: '',
        description: '',
        condition: 'Near Mint',
        rarity: 'Common',
        location: '',
    })

    const [cardSuggestions, setCardSuggestions] = useState<any[]>([])
    const [selectedCardImage, setSelectedCardImage] = useState('')
    const [previewImages, setPreviewImages] = useState<string[]>([])
    const [skipSearch, setSkipSearch] = useState(false)
    const [buySearchTerm, setBuySearchTerm] = useState('')
    const [buyRarity, setBuyRarity] = useState('')

    useEffect(() => {
        fetchListings()
    }, [viewMode, session?.access_token])

    const fetchListings = async () => {
        setLoading(true)
        try {
            const headers: Record<string, string> = {}
            if (session?.access_token) {
                headers['Authorization'] = `Bearer ${session.access_token}`
            }
            const res = await fetch(`${API_BASE_URL}/api/market?type=${viewMode}`, { headers })
            const data = await res.json()
            setItems(Array.isArray(data) ? data : [])
        } catch (err) {
            console.error('Error fetching listings:', err)
            setItems([])
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        if (newItem.type !== 'buy') return
        const query = buySearchTerm.trim()
        if (
            query.length < 3 ||
            skipSearch ||
            (cardSuggestions[0] && cardSuggestions[0].name === query)
        ) {
            if (query.length < 3) setCardSuggestions([])
            setSkipSearch(false)
            return
        }

        const timer = setTimeout(() => {
            fetch(`${API_BASE_URL}/api/cards?q=${encodeURIComponent(query)}`)
                .then((res) => res.json())
                .then((data) => {
                    setCardSuggestions(Array.isArray(data) ? data.slice(0, 6) : [])
                })
                .catch((err) => console.error(err))
        }, 300)

        return () => clearTimeout(timer)
    }, [buySearchTerm, newItem.type])

    const handleListSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!user || !session?.access_token) {
            showToast('Please sign in to list items', 'error')
            return
        }

        if (newItem.type === 'buy') {
            const buyItems = newItem.description.split('\n').filter((line) => line.trim())
            if (buyItems.length === 0) {
                showToast('Add at least one card to your buy list', 'error')
                return
            }

            setSubmitting(true)
            try {
                const responses = await Promise.all(
                    buyItems.map((itemLine, index) => {
                        const img = previewImages[index] || ''
                        return fetch(`${API_BASE_URL}/api/market`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${session.access_token}`,
                            },
                            body: JSON.stringify({
                                type: 'buy',
                                card_name: itemLine,
                                price: '0',
                                description: 'Buying Request',
                                condition: newItem.condition,
                                rarity: 'Common',
                                location: newItem.location,
                                image_url: img,
                                images: img ? [img] : [],
                            }),
                        })
                    })
                )

                const failed = responses.find((r) => !r.ok)
                if (failed) {
                    const errData = await failed.json().catch(() => ({}))
                    throw new Error(errData.error || 'Failed to save buying request')
                }

                setShowListModal(false)
                setNewItem({
                    type: 'sell',
                    cardName: '',
                    price: '',
                    description: '',
                    condition: 'Near Mint',
                    rarity: 'Common',
                    location: '',
                })
                setPreviewImages([])
                setSelectedCardImage('')
                fetchListings()
                showToast(`Published ${buyItems.length} buying request(s)`, 'success')
            } catch (err: any) {
                console.error(err)
                showToast(err?.message || 'Error creating listings', 'error')
            } finally {
                setSubmitting(false)
            }
        } else {
            if (!newItem.cardName) {
                showToast('Please describe what you are selling', 'error')
                return
            }
            if (!newItem.price) {
                showToast('Please enter a price', 'error')
                return
            }

            setSubmitting(true)
            try {
                const res = await fetch(`${API_BASE_URL}/api/market`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${session.access_token}`,
                    },
                    body: JSON.stringify({
                        type: newItem.type,
                        card_name: newItem.cardName,
                        price: newItem.price,
                        description: newItem.description,
                        condition: newItem.condition,
                        rarity: newItem.rarity,
                        location: newItem.location,
                        image_url: previewImages[0] || selectedCardImage,
                        images:
                            previewImages.length > 0
                                ? previewImages
                                : selectedCardImage
                                ? [selectedCardImage]
                                : [],
                    }),
                })

                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}))
                    throw new Error(errData.error || 'Failed to save listing')
                }

                setShowListModal(false)
                setNewItem({
                    type: 'sell',
                    cardName: '',
                    price: '',
                    description: '',
                    condition: 'Near Mint',
                    rarity: 'Common',
                    location: '',
                })
                setPreviewImages([])
                setSelectedCardImage('')
                fetchListings()
                showToast('Listing published to marketplace', 'success')
            } catch (err: any) {
                console.error(err)
                showToast(err?.message || 'Error creating listing', 'error')
            } finally {
                setSubmitting(false)
            }
        }
    }

    const isListingOwner = (item: MarketItem) =>
        Boolean(item.isOwner ?? (user?.id && item.userId && item.userId === user.id))

    const handleDeleteItem = async (item: MarketItem) => {
        if (!user?.id || !session?.access_token || !isListingOwner(item)) {
            showToast('You can only delete your own listings', 'error')
            return
        }
        if (!window.confirm('Are you sure you want to delete this listing?')) return
        try {
            const res = await fetch(`${API_BASE_URL}/api/market?id=${encodeURIComponent(item.id)}`, {
                method: 'DELETE',
                headers: {
                    Authorization: `Bearer ${session.access_token}`,
                },
            })
            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}))
                throw new Error(errorData.error || 'Failed to delete listing')
            }
            fetchListings()
            showToast('Listing deleted', 'info')
        } catch (err: any) {
            console.error(err)
            showToast(err.message || 'Error deleting listing', 'error')
        }
    }

    const processImages = async (files: File[], isSellMode = false) => {
        const convertToBase64 = (file: File): Promise<string> =>
            new Promise((resolve, reject) => {
                const reader = new FileReader()
                reader.onload = (event) => {
                    const img = new Image()
                    img.onload = () => {
                        const canvas = document.createElement('canvas')
                        let width = img.width
                        let height = img.height
                        const maxSize = 600
                        if (width > height) {
                            if (width > maxSize) {
                                height = Math.round((height * maxSize) / width)
                                width = maxSize
                            }
                        } else if (height > maxSize) {
                            width = Math.round((width * maxSize) / height)
                            height = maxSize
                        }
                        canvas.width = width
                        canvas.height = height
                        const ctx = canvas.getContext('2d')
                        if (ctx) {
                            ctx.drawImage(img, 0, 0, width, height)
                            resolve(canvas.toDataURL('image/jpeg', 0.8))
                        } else {
                            resolve(reader.result as string)
                        }
                    }
                    img.onerror = reject
                    img.src = event.target?.result as string
                }
                reader.onerror = reject
                reader.readAsDataURL(file)
            })

        try {
            const base64Images = await Promise.all(files.map(convertToBase64))
            if (isSellMode && base64Images.length > 0) {
                setPreviewImages([base64Images[0]])
            } else {
                setPreviewImages((prev) => [...prev, ...base64Images])
            }
        } catch (err) {
            console.error('Error generating image preview:', err)
            showToast('Failed to process image', 'error')
        }
    }

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) processImages(Array.from(e.target.files), false)
    }

    const handleRemoveImage = (index: number) => {
        setPreviewImages((prev) => prev.filter((_, i) => i !== index))
    }

    const filteredItems = items.filter((item) =>
        item.cardName.toLowerCase().includes(searchTerm.toLowerCase())
    )

    return (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Unified Header */}
            <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-5 pb-5 border-b border-white/[0.06]">
                <div>
                    <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-primary/90 mb-2">
                        <span className="h-px w-5 bg-primary/70" />
                        <span>Community Trade Hub</span>
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white leading-tight">
                        Market
                    </h1>
                    <p className="text-sm text-slate-400 mt-1.5">
                        Browse local singles, bundles, and active buying requests from duelists.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Animated Sell / Buy Toggle */}
                    <div className="flex items-center p-1 rounded-xl bg-surface-dark border border-white/[0.08]">
                        {(
                            [
                                { id: 'sell', label: 'For Sale' },
                                { id: 'buy', label: 'Buying' },
                            ] as const
                        ).map((tab) => {
                            const active = viewMode === tab.id
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setViewMode(tab.id)}
                                    className={`relative px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                                        active
                                            ? 'text-background-dark font-semibold'
                                            : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="market-mode-pill"
                                            transition={SPRING_TACTILE}
                                            className="absolute inset-0 rounded-lg bg-primary"
                                        />
                                    )}
                                    <span className="relative z-10">{tab.label}</span>
                                </button>
                            )
                        })}
                    </div>

                    <div className="relative flex-1 sm:w-64">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            placeholder={`Search cards to ${viewMode === 'sell' ? 'buy' : 'sell'}...`}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-dark border border-white/[0.08] focus:border-primary/50 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
                        />
                    </div>

                    {user && (
                        <button
                            type="button"
                            onClick={() => setShowListModal(true)}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors shadow-[0_8px_24px_-8px_rgba(212,175,55,0.45)] cursor-pointer shrink-0"
                        >
                            <Plus className="w-4 h-4" />
                            <span>List Card</span>
                        </button>
                    )}
                </div>
            </header>

            {/* Listings Grid */}
            {loading ? (
                <div className="flex flex-col items-center justify-center py-28 gap-3">
                    <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <p className="font-mono text-xs uppercase tracking-widest text-slate-500">
                        Loading marketplace...
                    </p>
                </div>
            ) : filteredItems.length === 0 ? (
                <div className="surface-panel rounded-2xl py-20 px-6 text-center border-dashed">
                    <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mx-auto mb-4">
                        <Store className="w-6 h-6 text-slate-500" />
                    </div>
                    <h3 className="text-base font-bold text-white mb-1">
                        No listings in this category
                    </h3>
                    <p className="text-xs text-slate-400 mb-5">
                        {searchTerm
                            ? `No matches found for "${searchTerm}".`
                            : 'Be the first duelist to post an item here.'}
                    </p>
                    {user && (
                        <button
                            type="button"
                            onClick={() => setShowListModal(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors cursor-pointer"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Create Listing</span>
                        </button>
                    )}
                </div>
            ) : (
                <StaggerContainer className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
                    {filteredItems.map((item) => {
                        const displayImg =
                            item.images && item.images.length > 0
                                ? item.images[0]
                                : item.imageUrl
                        const badgeText =
                            item.cardName.match(/\(([^)]+)\)$/)?.[1] ||
                            item.rarity ||
                            'Any Rarity'

                        return (
                            <StaggerItem key={item.id}>
                                <InteractiveSurface className="surface-panel hover:border-primary/30 rounded-2xl overflow-hidden flex flex-col h-full group transition-colors">
                                    <div className="aspect-[3/4] relative bg-black/50 overflow-hidden border-b border-white/[0.06]">
                                        {displayImg ? (
                                            <img
                                                src={displayImg}
                                                alt={item.cardName}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                                loading="lazy"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-slate-600">
                                                <Store className="w-8 h-8" />
                                            </div>
                                        )}

                                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-primary/35 font-mono text-[9px] font-semibold uppercase text-primary max-w-[75%] truncate">
                                            {badgeText}
                                        </span>

                                        {isListingOwner(item) && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    handleDeleteItem(item)
                                                }}
                                                title="Delete listing"
                                                className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-black/75 hover:bg-rose-500 text-slate-200 hover:text-white border border-white/10 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="p-3.5 flex flex-col flex-1 gap-2.5">
                                        <div>
                                            <h3 className="text-xs font-bold text-white truncate group-hover:text-primary transition-colors">
                                                {item.cardName}
                                            </h3>
                                            {item.description && (
                                                <p className="text-[11px] text-slate-400 line-clamp-2 mt-1 leading-snug">
                                                    {item.description}
                                                </p>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-between">
                                            {item.type !== 'buy' ? (
                                                <span className="font-mono text-sm font-bold text-primary tabular-nums">
                                                    $
                                                    {typeof item.price === 'number'
                                                        ? item.price.toFixed(2)
                                                        : (parseFloat(item.price) || 0).toFixed(2)}
                                                </span>
                                            ) : (
                                                <span className="font-mono text-[10px] uppercase text-sky-400">
                                                    Buying
                                                </span>
                                            )}
                                            <span className="font-mono text-[9px] text-slate-500">
                                                {item.postedAt}
                                            </span>
                                        </div>

                                        <div className="mt-auto pt-3 border-t border-white/[0.06] space-y-2.5">
                                            <div className="flex items-center gap-2">
                                                <div className="w-6 h-6 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center font-mono text-[10px] font-bold text-primary shrink-0">
                                                    {item.sellerName?.[0] || 'D'}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-[11px] font-semibold text-slate-200 truncate">
                                                        {item.sellerName}
                                                    </p>
                                                    {item.location && (
                                                        <p className="text-[10px] text-slate-500 truncate">
                                                            {item.location}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            {item.sellerPhone ? (
                                                <a
                                                    href={`https://wa.me/${item.sellerPhone.replace(
                                                        /\D/g,
                                                        ''
                                                    )}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="w-full py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-background-dark border border-emerald-500/30 font-semibold text-[11px] transition-colors flex items-center justify-center gap-1.5"
                                                >
                                                    <MessageCircle className="w-3.5 h-3.5" />
                                                    <span>WhatsApp</span>
                                                </a>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled
                                                    className="w-full py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-slate-500 text-[11px] font-medium cursor-not-allowed"
                                                >
                                                    No Contact
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </InteractiveSurface>
                            </StaggerItem>
                        )
                    })}
                </StaggerContainer>
            )}

            {/* List New Item Modal */}
            <AnimatePresence>
                {showListModal && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                            onClick={() => setShowListModal(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.22, ease: EASE_OUT }}
                            className="surface-panel-gold rounded-2xl w-full max-w-2xl max-h-[88vh] overflow-y-auto custom-scrollbar relative z-10"
                        >
                            <div className="sticky top-0 z-10 px-6 py-4 bg-[#14131a]/95 backdrop-blur-md border-b border-white/[0.07] flex items-center justify-between">
                                <div>
                                    <h2 className="text-base font-bold text-white">
                                        Create Market Listing
                                    </h2>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Post cards for sale or request singles you need
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowListModal(false)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form onSubmit={handleListSubmit} className="p-6 space-y-6">
                                {/* Category Switch */}
                                <div className="grid grid-cols-2 p-1 rounded-xl bg-black/40 border border-white/[0.08]">
                                    {(
                                        [
                                            { id: 'sell', label: "I'm Selling" },
                                            { id: 'buy', label: "I'm Buying" },
                                        ] as const
                                    ).map((opt) => (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() =>
                                                setNewItem((prev) => ({ ...prev, type: opt.id }))
                                            }
                                            className={`relative py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                                                newItem.type === opt.id
                                                    ? 'text-background-dark font-semibold'
                                                    : 'text-slate-400 hover:text-slate-200'
                                            }`}
                                        >
                                            {newItem.type === opt.id && (
                                                <motion.span
                                                    layoutId="market-modal-type"
                                                    transition={SPRING_TACTILE}
                                                    className="absolute inset-0 rounded-lg bg-primary"
                                                />
                                            )}
                                            <span className="relative z-10">{opt.label}</span>
                                        </button>
                                    ))}
                                </div>

                                {newItem.type === 'buy' ? (
                                    <div className="space-y-4">
                                        <div className="flex justify-between items-center">
                                            <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                                Cards to Buy
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setNewItem((prev) => ({
                                                        ...prev,
                                                        description: '',
                                                        cardName: '',
                                                    }))
                                                    setPreviewImages([])
                                                    setBuySearchTerm('')
                                                }}
                                                className="font-mono text-[10px] text-rose-400 hover:text-rose-300 cursor-pointer"
                                            >
                                                Clear List
                                            </button>
                                        </div>

                                        <div className="flex gap-2">
                                            <div className="relative flex-1 z-30">
                                                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                <input
                                                    type="text"
                                                    placeholder="Search card to add..."
                                                    value={buySearchTerm}
                                                    onChange={(e) => {
                                                        setBuySearchTerm(e.target.value)
                                                        setSkipSearch(false)
                                                    }}
                                                    className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white outline-none"
                                                />

                                                {cardSuggestions.length > 0 && buySearchTerm && (
                                                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-[#12121a] border border-primary/30 rounded-xl p-1.5 shadow-2xl max-h-60 overflow-y-auto custom-scrollbar z-50">
                                                        {cardSuggestions.map((c) => (
                                                            <button
                                                                key={c.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    const currentDesc =
                                                                        newItem.description
                                                                            ? newItem.description +
                                                                              '\n'
                                                                            : ''
                                                                    const newEntry = `1x ${c.name}${
                                                                        buyRarity
                                                                            ? ` (${buyRarity})`
                                                                            : ''
                                                                    }`
                                                                    setNewItem((prev) => ({
                                                                        ...prev,
                                                                        description:
                                                                            currentDesc + newEntry,
                                                                        cardName:
                                                                            prev.cardName || c.name,
                                                                    }))
                                                                    setPreviewImages((prev) => [
                                                                        ...prev,
                                                                        c.image_url || '',
                                                                    ])
                                                                    setCardSuggestions([])
                                                                    setBuySearchTerm('')
                                                                    setBuyRarity('')
                                                                    setSkipSearch(true)
                                                                }}
                                                                className="w-full p-2 hover:bg-primary/10 rounded-lg flex items-center gap-3 text-left cursor-pointer"
                                                            >
                                                                <img
                                                                    src={c.image_url_small}
                                                                    alt=""
                                                                    className="w-7 h-10 object-cover rounded-sm shrink-0"
                                                                />
                                                                <span className="text-xs font-medium text-white truncate flex-1">
                                                                    {c.name}
                                                                </span>
                                                                <Plus className="w-4 h-4 text-primary shrink-0" />
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            <select
                                                value={buyRarity}
                                                onChange={(e) => setBuyRarity(e.target.value)}
                                                className="bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3 text-xs text-white outline-none w-32 cursor-pointer"
                                            >
                                                <option className="bg-[#12121a]" value="">
                                                    Any Rarity
                                                </option>
                                                <option className="bg-[#12121a]" value="Common">
                                                    Common
                                                </option>
                                                <option className="bg-[#12121a]" value="Rare">
                                                    Rare
                                                </option>
                                                <option className="bg-[#12121a]" value="Super Rare">
                                                    Super Rare
                                                </option>
                                                <option className="bg-[#12121a]" value="Ultra Rare">
                                                    Ultra Rare
                                                </option>
                                                <option
                                                    className="bg-[#12121a]"
                                                    value="Secret Rare"
                                                >
                                                    Secret Rare
                                                </option>
                                                <option
                                                    className="bg-[#12121a]"
                                                    value="Ultimate Rare"
                                                >
                                                    Ultimate Rare
                                                </option>
                                                <option className="bg-[#12121a]" value="Ghost Rare">
                                                    Ghost Rare
                                                </option>
                                                <option className="bg-[#12121a]" value="Starlight">
                                                    Starlight
                                                </option>
                                            </select>
                                        </div>

                                        <div className="bg-black/35 border border-white/[0.08] rounded-xl p-3 min-h-[110px] max-h-[240px] overflow-y-auto custom-scrollbar space-y-2">
                                            {newItem.description ? (
                                                newItem.description
                                                    .split('\n')
                                                    .filter((line) => line.trim())
                                                    .map((line, idx) => (
                                                        <div
                                                            key={idx}
                                                            className="flex items-center gap-3 bg-white/[0.03] p-2 rounded-lg border border-white/[0.06] group"
                                                        >
                                                            {previewImages[idx] && (
                                                                <img
                                                                    src={previewImages[idx]}
                                                                    className="w-7 h-10 object-cover rounded-sm"
                                                                    alt=""
                                                                />
                                                            )}
                                                            <input
                                                                className="flex-1 bg-transparent text-xs font-mono text-white outline-none"
                                                                value={line}
                                                                onChange={(e) => {
                                                                    const lines =
                                                                        newItem.description.split(
                                                                            '\n'
                                                                        )
                                                                    lines[idx] = e.target.value
                                                                    setNewItem((prev) => ({
                                                                        ...prev,
                                                                        description:
                                                                            lines.join('\n'),
                                                                    }))
                                                                }}
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const lines =
                                                                        newItem.description.split(
                                                                            '\n'
                                                                        )
                                                                    lines.splice(idx, 1)
                                                                    setNewItem((prev) => ({
                                                                        ...prev,
                                                                        description:
                                                                            lines.join('\n'),
                                                                    }))
                                                                    setPreviewImages((prev) =>
                                                                        prev.filter(
                                                                            (_, i) => i !== idx
                                                                        )
                                                                    )
                                                                }}
                                                                className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    ))
                                            ) : (
                                                <div className="py-6 flex flex-col items-center justify-center text-slate-600 gap-1.5">
                                                    <ListPlus className="w-5 h-5" />
                                                    <span className="font-mono text-[10px]">
                                                        Search cards above to add to your buy list
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-5">
                                        <div className="space-y-1.5">
                                            <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                                Description
                                            </label>
                                            <textarea
                                                value={newItem.description}
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setNewItem((prev) => ({
                                                        ...prev,
                                                        description: val,
                                                        cardName:
                                                            val.length > 0
                                                                ? val.substring(0, 50) +
                                                                  (val.length > 50 ? '...' : '')
                                                                : '',
                                                    }))
                                                }}
                                                required
                                                rows={3}
                                                placeholder="Describe the card or core you are selling, condition, rarity..."
                                                className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl p-3.5 text-sm text-white outline-none"
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                                Price (USD)
                                            </label>
                                            <div className="relative">
                                                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-primary font-bold">
                                                    $
                                                </span>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    required
                                                    value={newItem.price}
                                                    onChange={(e) =>
                                                        setNewItem((prev) => ({
                                                            ...prev,
                                                            price: e.target.value,
                                                        }))
                                                    }
                                                    placeholder="0.00"
                                                    className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl pl-8 pr-3.5 py-2.5 text-sm font-mono text-white outline-none"
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-2.5">
                                            <div className="flex items-center justify-between">
                                                <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                                    Photo (Max 1)
                                                </label>
                                                {previewImages.length === 0 && (
                                                    <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary-bright">
                                                        <ImagePlus className="w-3.5 h-3.5" />
                                                        <span>Add Photo</span>
                                                        <input
                                                            type="file"
                                                            className="hidden"
                                                            accept="image/*"
                                                            onChange={(e) => {
                                                                if (e.target.files?.[0]) {
                                                                    processImages(
                                                                        [e.target.files[0]],
                                                                        true
                                                                    )
                                                                } else {
                                                                    handleImageChange(e)
                                                                }
                                                            }}
                                                        />
                                                    </label>
                                                )}
                                            </div>

                                            {previewImages.length > 0 ? (
                                                <div className="grid grid-cols-4 gap-2">
                                                    {previewImages.map((img, idx) => (
                                                        <div
                                                            key={idx}
                                                            className="aspect-square rounded-xl overflow-hidden relative group border border-white/15"
                                                        >
                                                            <img
                                                                src={img}
                                                                alt=""
                                                                className="w-full h-full object-cover"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleRemoveImage(idx)
                                                                }
                                                                className="absolute top-1.5 right-1.5 p-1 rounded-full bg-rose-500 text-white cursor-pointer"
                                                            >
                                                                <X className="w-3 h-3" />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : (
                                                <div className="h-24 border border-dashed border-white/[0.1] rounded-xl flex flex-col items-center justify-center text-slate-500 gap-1">
                                                    <ImagePlus className="w-5 h-5 opacity-60" />
                                                    <span className="font-mono text-[10px]">
                                                        Optional cover photo
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full py-3 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                                >
                                    <Send className="w-3.5 h-3.5" />
                                    <span>
                                        {submitting ? 'Publishing...' : 'Publish Listing'}
                                    </span>
                                </button>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </main>
    )
}
