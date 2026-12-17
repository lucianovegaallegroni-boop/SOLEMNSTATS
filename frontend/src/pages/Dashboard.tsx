import { Link, useParams } from 'react-router-dom'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { debounce } from 'lodash'
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    ChevronDown,
    Eye,
    EyeOff,
    FlaskConical,
    Layers,
    Pencil,
    Plus,
    Shield,
    Shuffle,
    Sparkles,
    Star,
    Tag,
    X,
} from 'lucide-react'
import {
    doesHandSatisfyCombo,
    SavedCombosWidget,
    type SavedCombo,
} from '../components/SavedCombosWidget'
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

const TAG_CONFIGS = [
    { name: 'Starter', dot: 'bg-emerald-400', border: 'border-emerald-400', text: 'text-emerald-400' },
    { name: 'Extender', dot: 'bg-sky-400', border: 'border-sky-400', text: 'text-sky-400' },
    { name: 'Handtrap', dot: 'bg-rose-400', border: 'border-rose-400', text: 'text-rose-400' },
    { name: 'Board Breaker', dot: 'bg-amber-400', border: 'border-amber-400', text: 'text-amber-400' },
    { name: 'Engine', dot: 'bg-violet-400', border: 'border-violet-400', text: 'text-violet-400' },
    { name: 'Non-Engine', dot: 'bg-slate-400', border: 'border-slate-400', text: 'text-slate-300' },
    { name: 'Brick', dot: 'bg-white', border: 'border-white', text: 'text-white' },
] as const

const TAG_BORDER_MAP: Record<string, string> = Object.fromEntries(
    TAG_CONFIGS.map((t) => [t.name, t.border])
)

const TAG_DOT_MAP: Record<string, string> = Object.fromEntries(
    TAG_CONFIGS.map((t) => [t.name, t.dot])
)

function safeMsgParse(input: string | string[]): string[] {
    if (Array.isArray(input)) return input
    try {
        const parsed = JSON.parse(input || '[]')
        return Array.isArray(parsed) ? parsed : []
    } catch {
        return []
    }
}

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

function getHypergeometric(N: number, K: number, n: number, k: number): number {
    if (n > N || k > K || k > n || n - k > N - K) return 0
    return (combinations(K, k) * combinations(N - K, n - k)) / combinations(N, n)
}

function atLeastOneChance(N: number, K: number, n: number): number {
    if (K <= 0 || N <= 0) return 0
    return Math.max(0, (1 - getHypergeometric(N, K, Math.min(n, N), 0)) * 100)
}

function Dashboard() {
    const { id } = useParams<{ id: string }>()
    const { user, session } = useAuth()
    const { showToast } = useToast()

    const [deck, setDeck] = useState<any>(null)
    const isOwner = Boolean(
        deck?.isOwner ?? (deck?.user_id && user?.id === deck.user_id)
    )

    const [loading, setLoading] = useState(true)
    const [hand, setHand] = useState<any[]>([])
    const [handDrawKey, setHandDrawKey] = useState(0)
    const [deckStack, setDeckStack] = useState<any[]>([])
    const [showSixth, setShowSixth] = useState(false)
    const [probHandSize, setProbHandSize] = useState<5 | 6>(5)
    const [savedCombos, setSavedCombos] = useState<SavedCombo[]>([])

    // Visual Deck UX controls
    const [activeRoleFilter, setActiveRoleFilter] = useState<string | null>(null)
    const [showFullTagLabels, setShowFullTagLabels] = useState(false)

    const [selectedCard, setSelectedCard] = useState<any>(null)
    const [isTagModalOpen, setIsTagModalOpen] = useState(false)
    const [tagMode, setTagMode] = useState<string | null>(null)
    const [cardDetailsCache, setCardDetailsCache] = useState<Record<string, any>>({})
    const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['MAIN']))
    const [isSaving, setIsSaving] = useState(false)

    // Drag-and-drop state
    const [extraOrder, setExtraOrder] = useState<any[]>([])
    const [sideOrder, setSideOrder] = useState<any[]>([])
    const [mainOrder, setMainOrder] = useState<any[]>([])

    const dragItem = useRef<{ area: string; index: number } | null>(null)
    const dragOverItem = useRef<{ area: string; index: number } | null>(null)
    const [dragOverIndex, setDragOverIndex] = useState<{ area: string; index: number } | null>(null)
    const [isDragging, setIsDragging] = useState(false)

    const expandCards = (cards: any[]) =>
        cards.flatMap((card: any) =>
            Array(Math.max(1, parseInt(card.quantity, 10) || 1))
                .fill(null)
                .map((_, i) => ({
                    ...card,
                    _instanceId: `${card.id}-${i}`,
                    card_name: card.cardName || card.card_name,
                    image_url: card.imageUrl || card.image_url,
                    card_type: card.cardType || card.card_type,
                    custom_tags: card.customTags || card.custom_tags,
                }))
        )

    const shuffleAndDraw = (cards: any[]) => {
        const shuffled = [...cards].sort(() => Math.random() - 0.5)
        setHand(shuffled.slice(0, 5))
        setDeckStack(shuffled.slice(5))
        setShowSixth(false)
        setHandDrawKey((prev) => prev + 1)
    }

    const drawSixth = () => {
        if (deckStack.length > 0 && !showSixth) {
            setHand((prev) => [...prev, deckStack[0]])
            setShowSixth(true)
        }
    }

    const fetchDeck = () => {
        setLoading(true)
        const headers: Record<string, string> = {}
        if (session?.access_token) {
            headers['Authorization'] = `Bearer ${session.access_token}`
        }
        fetch(`${API_BASE_URL}/api/deck/${id}`, { headers })
            .then((res) => res.json())
            .then((data) => {
                setDeck(data)
                if (data.cards && Array.isArray(data.cards)) {
                    const rawMainCards = data.cards.filter((c: any) => c.area === 'MAIN')
                    const mainCards = rawMainCards.flatMap((card: any) =>
                        Array(Math.max(1, parseInt(card.quantity, 10) || 1)).fill({
                            ...card,
                            card_name: card.cardName,
                            image_url: card.imageUrl,
                            card_type: card.cardType,
                            custom_tags: card.customTags,
                        })
                    )
                    shuffleAndDraw(mainCards)

                    const extraCards = data.cards.filter((c: any) => c.area === 'EXTRA')
                    const sideCards = data.cards.filter((c: any) => c.area === 'SIDE')
                    setExtraOrder(expandCards(extraCards))
                    setSideOrder(expandCards(sideCards))
                    setMainOrder(expandCards(rawMainCards))
                }
                setLoading(false)
            })
            .catch((err) => {
                console.error('Error fetching deck:', err)
                setLoading(false)
            })
    }

    useEffect(() => {
        if (!id) return
        fetchDeck()
    }, [id, session?.access_token])

    const toggleTag = async (card: any, tag: string) => {
        const currentTags = safeMsgParse(card.custom_tags || card.customTags)
        const newTags = currentTags.includes(tag)
            ? currentTags.filter((t) => t !== tag)
            : [...currentTags, tag]

        const targetName = (card.cardName || card.card_name || card.name || '').toLowerCase()

        const updateOrder = (order: any[], setOrder: Function) => {
            setOrder(
                order.map((c) => {
                    if ((c.cardName || c.card_name || c.name || '').toLowerCase() === targetName) {
                        return { ...c, custom_tags: newTags, customTags: newTags }
                    }
                    return c
                })
            )
        }

        updateOrder(mainOrder, setMainOrder)
        updateOrder(extraOrder, setExtraOrder)
        updateOrder(sideOrder, setSideOrder)

        setDeck((prevDeck: any) => {
            if (!prevDeck) return prevDeck
            const newCards = (prevDeck.cards || []).map((c: any) => {
                if ((c.cardName || c.card_name || c.name || '').toLowerCase() === targetName) {
                    return { ...c, custom_tags: newTags, customTags: newTags }
                }
                return c
            })
            return { ...prevDeck, cards: newCards }
        })

        try {
            const headers: Record<string, string> = { 'Content-Type': 'application/json' }
            if (session?.access_token) {
                headers['Authorization'] = `Bearer ${session.access_token}`
            }
            const res = await fetch(`${API_BASE_URL}/api/batch-update-tags`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    deckId: id,
                    cardName: card.cardName || card.card_name || card.name,
                    tags: newTags,
                    userId: user?.id,
                }),
            })
            if (!res.ok) throw new Error('Failed to update tags')
        } catch (error) {
            console.error('Error updating tags:', error)
            showToast('Failed to save card tag', 'error')
        }
    }

    const handleCardClick = (card: any) => {
        if (tagMode) {
            if (!isOwner) return
            toggleTag(card, tagMode)
            return
        }
        const cardName = card.cardName || card.card_name
        if (cardDetailsCache[cardName]) {
            setSelectedCard(cardDetailsCache[cardName])
            setIsTagModalOpen(true)
            return
        }
        fetch(`${API_BASE_URL}/api/cards?q=${encodeURIComponent(cardName)}`)
            .then((res) => res.json())
            .then((data) => {
                const match =
                    (Array.isArray(data) &&
                        (data.find((c: any) => c.name.toLowerCase() === cardName.toLowerCase()) ||
                            data[0])) ||
                    null
                if (match) {
                    const fullCard = { ...card, ...match }
                    setCardDetailsCache((prev) => ({ ...prev, [cardName]: fullCard }))
                    setSelectedCard(fullCard)
                } else {
                    setSelectedCard(card)
                }
                setIsTagModalOpen(true)
            })
            .catch(() => {
                setSelectedCard(card)
                setIsTagModalOpen(true)
            })
    }

    // Drag and Drop reordering
    const handleDragStart = useCallback((area: string, index: number) => {
        dragItem.current = { area, index }
        setIsDragging(true)
    }, [])

    const handleDragEnter = useCallback((area: string, index: number) => {
        if (!dragItem.current || dragItem.current.area !== area) return
        dragOverItem.current = { area, index }
        setDragOverIndex({ area, index })
    }, [])

    const collapseCards = (cards: any[]) =>
        cards
            .map((c) => {
                let name = c.cardName || c.card_name
                name = name.replace(/^(\d+x\s*)+/, '').replace(/(\s*x\d+)+$/, '')
                return `${name} x1`
            })
            .join('\n')

    const saveDeckOrder = useCallback(
        async (newMain: any[], newExtra: any[], newSide: any[]) => {
            if (!deck || !session?.access_token) return
            try {
                await fetch(`${API_BASE_URL}/api/deck/${id}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${session.access_token}`,
                    },
                    body: JSON.stringify({
                        name: deck.name,
                        main_list: collapseCards(newMain),
                        extra_list: collapseCards(newExtra),
                        side_list: collapseCards(newSide),
                    }),
                })
            } catch (e) {
                console.error('Failed to save deck order', e)
            } finally {
                setIsSaving(false)
            }
        },
        [deck, id, session?.access_token]
    )

    const latestSaveDeckOrder = useRef(saveDeckOrder)
    useEffect(() => {
        latestSaveDeckOrder.current = saveDeckOrder
    }, [saveDeckOrder])

    const debouncedSaveDeckOrder = useRef(
        debounce((newMain: any[], newExtra: any[], newSide: any[]) => {
            latestSaveDeckOrder.current(newMain, newExtra, newSide)
        }, 1000)
    ).current

    const handleDragEnd = useCallback(() => {
        if (dragItem.current && dragOverItem.current) {
            const { area: srcArea, index: srcIndex } = dragItem.current
            const { area: destArea, index: destIndex } = dragOverItem.current

            if (srcArea === destArea && srcIndex !== destIndex) {
                const newMain = [...mainOrder]
                const newExtra = [...extraOrder]
                const newSide = [...sideOrder]

                if (srcArea === 'EXTRA') {
                    const [moved] = newExtra.splice(srcIndex, 1)
                    newExtra.splice(destIndex, 0, moved)
                    setExtraOrder(newExtra)
                } else if (srcArea === 'SIDE') {
                    const [moved] = newSide.splice(srcIndex, 1)
                    newSide.splice(destIndex, 0, moved)
                    setSideOrder(newSide)
                } else if (srcArea === 'MAIN') {
                    const [moved] = newMain.splice(srcIndex, 1)
                    newMain.splice(destIndex, 0, moved)
                    setMainOrder(newMain)
                }

                setIsSaving(true)
                debouncedSaveDeckOrder(newMain, newExtra, newSide)
            }
        }
        dragItem.current = null
        dragOverItem.current = null
        setDragOverIndex(null)
        setIsDragging(false)
    }, [extraOrder, sideOrder, mainOrder, debouncedSaveDeckOrder])

    // Computed Deck Metrics & KPIs
    const deckAnalytics = useMemo(() => {
        const cards = deck?.cards || []
        const mainCards = cards.filter((c: any) => c.area === 'MAIN')
        const mainN =
            mainCards.reduce((acc: number, c: any) => acc + (c.quantity || 1), 0) || 1

        const monsters = mainCards
            .filter((c: any) => (c.cardType || c.card_type || '').toLowerCase().includes('monster'))
            .reduce((acc: number, curr: any) => acc + (curr.quantity || 0), 0)
        const spells = mainCards
            .filter((c: any) => (c.cardType || c.card_type || '').toLowerCase().includes('spell'))
            .reduce((acc: number, curr: any) => acc + (curr.quantity || 0), 0)
        const traps = mainCards
            .filter((c: any) => (c.cardType || c.card_type || '').toLowerCase().includes('trap'))
            .reduce((acc: number, curr: any) => acc + (curr.quantity || 0), 0)

        const totalTyped = monsters + spells + traps

        const roleCounts: Record<string, number> = {}
        TAG_CONFIGS.forEach((cfg) => {
            roleCounts[cfg.name] = mainCards
                .filter((c: any) => safeMsgParse(c.customTags || c.custom_tags).includes(cfg.name))
                .reduce((acc: number, c: any) => acc + (c.quantity || 1), 0)
        })

        const starterCount = roleCounts['Starter'] || 0
        const nonEngineCount = roleCounts['Non-Engine'] || roleCounts['Handtrap'] || 0
        const brickCount = roleCounts['Brick'] || 0

        return {
            mainN,
            monsters,
            spells,
            traps,
            totalTyped,
            monsterPct: totalTyped > 0 ? (monsters / totalTyped) * 100 : 0,
            spellPct: totalTyped > 0 ? (spells / totalTyped) * 100 : 0,
            trapPct: totalTyped > 0 ? (traps / totalTyped) * 100 : 0,
            roleCounts,
            starterCount,
            starterOdds: atLeastOneChance(mainN, starterCount, 5),
            nonEngineCount,
            nonEngineOdds: atLeastOneChance(mainN, nonEngineCount, 5),
            brickCount,
            brickOdds: atLeastOneChance(mainN, brickCount, 5),
            hasAnyTagged: Object.values(roleCounts).some((v) => v > 0),
        }
    }, [deck])

    // Live Opening Hand Evaluator (tags + saved combos hit detection!)
    const handEvaluation = useMemo(() => {
        if (hand.length === 0) return null
        const counts: Record<string, number> = {}
        const handNames: string[] = []
        hand.forEach((c) => {
            const name = c.cardName || c.card_name || ''
            handNames.push(name)
            safeMsgParse(c.customTags || c.custom_tags).forEach((t) => {
                counts[t] = (counts[t] || 0) + 1
            })
        })
        const matchedCombos = savedCombos.filter((combo) =>
            doesHandSatisfyCombo(handNames, combo)
        )
        return {
            starters: counts['Starter'] || 0,
            extenders: counts['Extender'] || 0,
            handtraps: counts['Handtrap'] || 0,
            bricks: counts['Brick'] || 0,
            matchedCombos,
        }
    }, [hand, savedCombos])

    const renderCardItem = (
        card: any,
        key: string,
        area: string,
        index?: number,
        isDraggable = false
    ) => {
        const tags = safeMsgParse(card.customTags || card.custom_tags)
        let activeBorderColor = 'border-white/[0.08]'
        if (tagMode && tags.includes(tagMode) && TAG_BORDER_MAP[tagMode]) {
            activeBorderColor = TAG_BORDER_MAP[tagMode]
        } else if (activeRoleFilter && tags.includes(activeRoleFilter)) {
            activeBorderColor = TAG_BORDER_MAP[activeRoleFilter] || 'border-primary'
        } else if (tags.length > 0) {
            const prioTag = tags.find((t) => TAG_BORDER_MAP[t])
            if (prioTag) activeBorderColor = TAG_BORDER_MAP[prioTag]
        }

        const isDimmedByFilter =
            area === 'MAIN' && activeRoleFilter !== null && !tags.includes(activeRoleFilter)

        const isBeingDragged =
            isDragging && dragItem.current?.area === area && dragItem.current?.index === index
        const isDropTarget =
            isDragging &&
            dragOverIndex?.index === index &&
            dragOverIndex?.area === area &&
            !isBeingDragged

        const shouldShowFullLabels = showFullTagLabels || Boolean(tagMode)

        return (
            <div
                key={key}
                draggable={isDraggable}
                onDragStart={
                    isDraggable
                        ? (e) => {
                              e.dataTransfer.effectAllowed = 'move'
                              handleDragStart(area, index!)
                          }
                        : undefined
                }
                onDragEnter={
                    isDraggable
                        ? (e) => {
                              e.preventDefault()
                              handleDragEnter(area, index!)
                          }
                        : undefined
                }
                onDragOver={
                    isDraggable
                        ? (e) => {
                              e.preventDefault()
                              e.dataTransfer.dropEffect = 'move'
                          }
                        : undefined
                }
                onDragEnd={isDraggable ? handleDragEnd : undefined}
                onClick={() => handleCardClick(card)}
                className={`aspect-[2.5/3.6] relative group cursor-pointer overflow-hidden rounded-md border-2 transition-all duration-150
                    ${
                        card.quantity > 3
                            ? 'border-rose-500/80 ring-1 ring-rose-500/50'
                            : activeBorderColor
                    }
                    ${isDimmedByFilter ? 'opacity-20 saturate-0 scale-[0.97]' : 'opacity-100'}
                    ${tagMode ? 'hover:scale-95' : 'hover:border-primary/80 hover:-translate-y-0.5'}
                    ${isBeingDragged ? 'opacity-30 scale-90' : ''}
                    ${
                        isDropTarget
                            ? 'ring-2 ring-primary shadow-[0_0_15px_rgba(212,175,55,0.4)] scale-105'
                            : ''
                    }
                    ${isDraggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
            >
                <img
                    src={
                        card.imageUrl ||
                        card.image_url ||
                        'https://images.ygoprodeck.com/images/cards/back_high.jpg'
                    }
                    alt={card.cardName || card.card_name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 pointer-events-none"
                    loading="lazy"
                />

                {/* Clean Tag Indicators: minimal glowing dots by default, full labels on toggle/tagMode */}
                {tags.length > 0 &&
                    (shouldShowFullLabels ? (
                        <div className="absolute top-1 left-1 right-1 flex flex-wrap gap-0.5 pointer-events-none">
                            {tags.map((tag) => (
                                <span
                                    key={tag}
                                    className={`bg-black/85 text-white font-mono text-[6px] sm:text-[7px] font-bold px-1 py-0.5 rounded-sm uppercase border ${
                                        TAG_BORDER_MAP[tag] || 'border-primary'
                                    }`}
                                >
                                    {tag}
                                </span>
                            ))}
                        </div>
                    ) : (
                        <div className="absolute top-1 right-1 flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-black/75 backdrop-blur-sm border border-white/10 pointer-events-none">
                            {tags.map((tag) => (
                                <span
                                    key={tag}
                                    className={`w-1.5 h-1.5 rounded-full ${
                                        TAG_DOT_MAP[tag] || 'bg-primary'
                                    }`}
                                />
                            ))}
                        </div>
                    ))}

                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-1.5 pointer-events-none">
                    <span className="text-[8px] font-semibold text-white truncate">
                        {card.cardName || card.card_name}
                    </span>
                    {!shouldShowFullLabels && tags.length > 0 && (
                        <span className="font-mono text-[7px] text-primary/90 truncate">
                            {tags.join(' · ')}
                        </span>
                    )}
                    {tagMode && (
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/90 px-2 py-1 rounded-md font-mono text-[9px] font-semibold text-white border border-white/20 whitespace-nowrap">
                            {tags.includes(tagMode) ? 'Remove' : 'Add'} {tagMode}
                        </div>
                    )}
                </div>
            </div>
        )
    }

    const renderDeckSection = (area: string, fullWidthExtraSide = false) => {
        let orderedCards: any[] = []
        let gridCols = 'grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12'

        if (area === 'EXTRA') {
            orderedCards = extraOrder
            gridCols = fullWidthExtraSide
                ? 'grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12'
                : 'grid-cols-5'
        } else if (area === 'SIDE') {
            orderedCards = sideOrder
            gridCols = fullWidthExtraSide
                ? 'grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12'
                : 'grid-cols-5'
        } else {
            orderedCards = mainOrder
        }

        if (orderedCards.length === 0) return null

        return (
            <div className="pb-4 w-full">
                <div className={`grid ${gridCols} gap-2 sm:gap-2.5`}>
                    {orderedCards.map((card: any, idx: number) =>
                        renderCardItem(card, card._instanceId, area, idx, !tagMode && isOwner)
                    )}
                </div>
            </div>
        )
    }

    const renderAccordionItem = (areaId: string, title: string, fullWidthExtraSide = false) => {
        if (!deck || !deck.cards) return null
        const areaCards = deck.cards.filter((c: any) => c.area === areaId)
        if (areaCards.length === 0) return null
        const count = areaCards.reduce((acc: number, c: any) => acc + (c.quantity || 1), 0)
        const isExpanded = expandedSections.has(areaId)

        return (
            <div className="surface-panel rounded-2xl overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <button
                        type="button"
                        onClick={() => {
                            setExpandedSections((prev) => {
                                const next = new Set(prev)
                                if (next.has(areaId)) next.delete(areaId)
                                else next.add(areaId)
                                return next
                            })
                        }}
                        className="flex items-center gap-2.5 cursor-pointer group"
                    >
                        <ChevronDown
                            className={`w-4 h-4 text-primary transition-transform duration-200 ${
                                isExpanded ? 'rotate-180' : ''
                            }`}
                        />
                        <h2 className="font-display text-sm font-bold text-white group-hover:text-primary transition-colors tracking-tight">
                            {title}
                        </h2>
                        <span className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.07] font-mono text-[11px] text-slate-400 tabular-nums">
                            {count} cards
                        </span>
                    </button>

                    {/* Role Spotlight Filter + Clean/Full Tag Toggle on Main Deck */}
                    {areaId === 'MAIN' && isExpanded && deckAnalytics.hasAnyTagged && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setActiveRoleFilter(null)}
                                className={`px-2 py-1 rounded-lg font-mono text-[10px] border transition-colors cursor-pointer ${
                                    activeRoleFilter === null
                                        ? 'bg-white/[0.1] border-white/[0.18] text-white'
                                        : 'bg-transparent border-white/[0.06] text-slate-500 hover:text-slate-300'
                                }`}
                            >
                                All
                            </button>
                            {TAG_CONFIGS.filter((cfg) => (deckAnalytics.roleCounts[cfg.name] || 0) > 0).map(
                                (cfg) => {
                                    const active = activeRoleFilter === cfg.name
                                    return (
                                        <button
                                            key={cfg.name}
                                            type="button"
                                            onClick={() =>
                                                setActiveRoleFilter(active ? null : cfg.name)
                                            }
                                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg font-mono text-[10px] border transition-colors cursor-pointer ${
                                                active
                                                    ? 'bg-primary/15 border-primary/40 text-primary'
                                                    : 'bg-black/25 border-white/[0.06] text-slate-400 hover:text-slate-200'
                                            }`}
                                        >
                                            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                                            <span>{cfg.name}</span>
                                            <span className="text-slate-500 tabular-nums">
                                                {deckAnalytics.roleCounts[cfg.name]}
                                            </span>
                                        </button>
                                    )
                                }
                            )}

                            <button
                                type="button"
                                onClick={() => setShowFullTagLabels((p) => !p)}
                                title={
                                    showFullTagLabels
                                        ? 'Switch to clean artwork dots'
                                        : 'Show full tag labels on cards'
                                }
                                className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] font-mono text-[10px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                            >
                                {showFullTagLabels ? (
                                    <EyeOff className="w-3 h-3" />
                                ) : (
                                    <Eye className="w-3 h-3" />
                                )}
                                <span className="hidden sm:inline">
                                    {showFullTagLabels ? 'Hide Labels' : 'Labels'}
                                </span>
                            </button>
                        </div>
                    )}
                </div>

                <div
                    className="grid transition-[grid-template-rows,opacity] duration-250 ease-out"
                    style={{ gridTemplateRows: isExpanded ? '1fr' : '0fr', opacity: isExpanded ? 1 : 0 }}
                >
                    <div className="overflow-hidden">
                        <div className="px-5 pt-3 border-t border-white/[0.05]">
                            {renderDeckSection(areaId, fullWidthExtraSide)}
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    if (loading) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] gap-3">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="font-mono text-xs uppercase tracking-widest text-slate-500">
                    Loading deck analysis...
                </span>
            </div>
        )
    }

    if (!deck) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <p className="font-mono text-sm text-rose-400">Deck not found</p>
                <Link
                    to="/decks"
                    className="px-4 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-medium text-white"
                >
                    Back to My Decks
                </Link>
            </div>
        )
    }

    const hasBothExtraAndSide = extraOrder.length > 0 && sideOrder.length > 0

    return (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-5 border-b border-white/[0.06]">
                <div>
                    <Link
                        to="/decks"
                        className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400 hover:text-primary transition-colors mb-2.5"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back to My Decks</span>
                    </Link>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white leading-tight">
                            {deck.name}
                        </h1>
                        {isSaving && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 font-mono text-[10px] text-amber-300">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                                Saving order...
                            </span>
                        )}
                    </div>
                    <p className="font-mono text-xs text-slate-500 mt-1.5 tabular-nums">
                        {deck.totalCards || deck.total_cards} total cards · {mainOrder.length} Main
                        · {extraOrder.length} Extra · {sideOrder.length} Side
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {isOwner && (
                        <Link
                            to={`/edit-deck/${id}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] text-xs font-medium text-slate-200 transition-colors"
                        >
                            <Pencil className="w-3.5 h-3.5 text-slate-400" />
                            <span>Edit Deck</span>
                        </Link>
                    )}
                    <Link
                        to={`/combos/${id}`}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors shadow-[0_8px_24px_-8px_rgba(212,175,55,0.45)]"
                    >
                        <FlaskConical className="w-3.5 h-3.5" />
                        <span>Combo Calculator</span>
                    </Link>
                </div>
            </header>

            {/* Row 1: 4 Dark Bento Consistency KPI Cards (Reel 2 Inspired) */}
            <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StaggerItem>
                    <InteractiveSurface className="surface-panel-gold rounded-2xl p-4 h-full">
                        <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-primary/90">
                                Starter Consistency
                            </span>
                            <Sparkles className="w-4 h-4 text-primary" />
                        </div>
                        <div className="font-mono text-2xl font-bold text-white tabular-nums">
                            {deckAnalytics.starterCount > 0
                                ? `${deckAnalytics.starterOdds.toFixed(1)}%`
                                : '—'}
                        </div>
                        <p className="font-mono text-[11px] text-slate-400 mt-1 tabular-nums">
                            {deckAnalytics.starterCount > 0
                                ? `≥1 in 5 · ${deckAnalytics.starterCount} starters`
                                : 'Tag starters to calculate'}
                        </p>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-4 h-full">
                        <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Non-Engine Access
                            </span>
                            <Shield className="w-4 h-4 text-rose-400" />
                        </div>
                        <div className="font-mono text-2xl font-bold text-white tabular-nums">
                            {deckAnalytics.nonEngineCount > 0
                                ? `${deckAnalytics.nonEngineOdds.toFixed(1)}%`
                                : '—'}
                        </div>
                        <p className="font-mono text-[11px] text-slate-500 mt-1 tabular-nums">
                            {deckAnalytics.nonEngineCount > 0
                                ? `≥1 in 5 · ${deckAnalytics.nonEngineCount} slots`
                                : 'Tag handtraps / non-engine'}
                        </p>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-4 h-full">
                        <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Brick Exposure
                            </span>
                            <AlertTriangle
                                className={`w-4 h-4 ${
                                    deckAnalytics.brickOdds > 25
                                        ? 'text-amber-400'
                                        : 'text-emerald-400'
                                }`}
                            />
                        </div>
                        <div className="font-mono text-2xl font-bold text-white tabular-nums">
                            {deckAnalytics.brickCount > 0
                                ? `${deckAnalytics.brickOdds.toFixed(1)}%`
                                : '0.0%'}
                        </div>
                        <p className="font-mono text-[11px] text-slate-500 mt-1 tabular-nums">
                            {deckAnalytics.brickCount}{' '}
                            {deckAnalytics.brickCount === 1 ? 'garnet / brick' : 'garnets / bricks'}
                        </p>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-4 h-full">
                        <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Main Type Split
                            </span>
                            <Layers className="w-4 h-4 text-slate-400" />
                        </div>
                        <div className="flex items-center gap-3 font-mono text-sm font-bold text-white tabular-nums">
                            <span>
                                <span className="text-[#D48545]">{deckAnalytics.monsters}</span>M
                            </span>
                            <span>
                                <span className="text-[#1D9B7F]">{deckAnalytics.spells}</span>S
                            </span>
                            <span>
                                <span className="text-[#BC5A84]">{deckAnalytics.traps}</span>T
                            </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden mt-3 flex">
                            <div
                                className="h-full bg-[#D48545]"
                                style={{ width: `${deckAnalytics.monsterPct}%` }}
                            />
                            <div
                                className="h-full bg-[#1D9B7F]"
                                style={{ width: `${deckAnalytics.spellPct}%` }}
                            />
                            <div
                                className="h-full bg-[#BC5A84]"
                                style={{ width: `${deckAnalytics.trapPct}%` }}
                            />
                        </div>
                    </InteractiveSurface>
                </StaggerItem>
            </StaggerContainer>

            {/* Interactive Tag Painting Bar (Owner only) */}
            {isOwner && (
                <div className="surface-panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-slate-400 shrink-0">
                        <Tag className="w-3.5 h-3.5 text-primary" />
                        <span className="font-mono text-[11px] uppercase tracking-wider text-slate-300">
                            Tag Brush
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 flex-1">
                        {TAG_CONFIGS.map((cfg) => {
                            const active = tagMode === cfg.name
                            return (
                                <button
                                    key={cfg.name}
                                    type="button"
                                    onClick={() => setTagMode(active ? null : cfg.name)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-mono text-[11px] transition-all cursor-pointer border ${
                                        active
                                            ? 'bg-primary text-background-dark border-primary font-semibold'
                                            : 'bg-black/30 border-white/[0.07] text-slate-300 hover:border-white/[0.18]'
                                    }`}
                                >
                                    <span
                                        className={`w-1.5 h-1.5 rounded-full ${
                                            active ? 'bg-background-dark' : cfg.dot
                                        }`}
                                    />
                                    {cfg.name}
                                </button>
                            )
                        })}
                        {tagMode && (
                            <button
                                type="button"
                                onClick={() => {
                                    setTagMode(null)
                                    fetchDeck()
                                }}
                                className="ml-auto px-3 py-1.5 rounded-lg bg-rose-500/12 border border-rose-500/30 text-rose-300 font-mono text-[11px] hover:bg-rose-500/20 transition-colors cursor-pointer"
                            >
                                Done Tagging
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Deck Accordions */}
            <section className="space-y-4">
                {renderAccordionItem('MAIN', 'Main Deck')}
                <div
                    className={`grid grid-cols-1 gap-4 ${
                        hasBothExtraAndSide ? 'md:grid-cols-2' : ''
                    }`}
                >
                    {renderAccordionItem('EXTRA', 'Extra Deck', !hasBothExtraAndSide)}
                    {renderAccordionItem('SIDE', 'Side Deck', !hasBothExtraAndSide)}
                </div>
            </section>

            {/* Dark Bento Analytics Row: Card Type Analysis + Role Ratios */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-5 surface-panel rounded-2xl p-6 flex flex-col">
                    <div className="mb-5 pb-3 border-b border-white/[0.06]">
                        <h3 className="text-base font-bold text-white tracking-tight">
                            Card Type Analysis
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">Main Deck composition</p>
                    </div>

                    <div className="flex-1 flex items-center gap-6 sm:gap-8">
                        <div className="relative w-32 h-32 shrink-0">
                            <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                                <circle
                                    stroke="rgba(255,255,255,0.06)"
                                    cx="18"
                                    cy="18"
                                    fill="none"
                                    r="15.5"
                                    strokeWidth="3"
                                />
                                <circle
                                    cx="18"
                                    cy="18"
                                    fill="none"
                                    r="15.5"
                                    stroke="#D48545"
                                    strokeDasharray={`${deckAnalytics.monsterPct} 100`}
                                    strokeWidth="3"
                                    pathLength={100}
                                />
                                <circle
                                    cx="18"
                                    cy="18"
                                    fill="none"
                                    r="15.5"
                                    stroke="#1D9B7F"
                                    strokeDasharray={`${deckAnalytics.spellPct} 100`}
                                    strokeDashoffset={-deckAnalytics.monsterPct}
                                    strokeWidth="3"
                                    pathLength={100}
                                />
                                <circle
                                    cx="18"
                                    cy="18"
                                    fill="none"
                                    r="15.5"
                                    stroke="#BC5A84"
                                    strokeDasharray={`${deckAnalytics.trapPct} 100`}
                                    strokeDashoffset={
                                        -(deckAnalytics.monsterPct + deckAnalytics.spellPct)
                                    }
                                    strokeWidth="3"
                                    pathLength={100}
                                />
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="font-mono text-2xl font-bold text-white tabular-nums leading-none">
                                    {deckAnalytics.totalTyped}
                                </span>
                                <span className="font-mono text-[9px] uppercase tracking-wider text-slate-500 mt-1">
                                    Main
                                </span>
                            </div>
                        </div>

                        <div className="flex-1 space-y-3">
                            {[
                                {
                                    label: 'Monsters',
                                    count: deckAnalytics.monsters,
                                    pct: deckAnalytics.monsterPct,
                                    color: '#D48545',
                                },
                                {
                                    label: 'Spells',
                                    count: deckAnalytics.spells,
                                    pct: deckAnalytics.spellPct,
                                    color: '#1D9B7F',
                                },
                                {
                                    label: 'Traps',
                                    count: deckAnalytics.traps,
                                    pct: deckAnalytics.trapPct,
                                    color: '#BC5A84',
                                },
                            ].map((row) => (
                                <div key={row.label} className="space-y-1">
                                    <div className="flex justify-between text-xs">
                                        <span className="flex items-center gap-2 text-slate-300 font-medium">
                                            <span
                                                className="w-2 h-2 rounded-full"
                                                style={{ backgroundColor: row.color }}
                                            />
                                            {row.label}
                                        </span>
                                        <span className="font-mono text-white font-semibold tabular-nums">
                                            {row.count}{' '}
                                            <span className="text-slate-500 font-normal">
                                                ({row.pct.toFixed(0)}%)
                                            </span>
                                        </span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                        <div
                                            className="h-full rounded-full"
                                            style={{
                                                width: `${row.pct}%`,
                                                backgroundColor: row.color,
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="lg:col-span-7 surface-panel rounded-2xl p-6">
                    <div className="flex items-center justify-between mb-5 pb-3 border-b border-white/[0.06]">
                        <div>
                            <h3 className="text-base font-bold text-white tracking-tight">
                                Role Ratios
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Click any role to spotlight matching cards in your Main Deck
                            </p>
                        </div>
                        {isOwner && (
                            <button
                                type="button"
                                onClick={() => {
                                    if (tagMode) {
                                        setTagMode(null)
                                        fetchDeck()
                                    } else {
                                        setTagMode('Starter')
                                    }
                                }}
                                className={`px-3 py-1.5 rounded-lg font-mono text-[11px] border transition-colors cursor-pointer ${
                                    tagMode
                                        ? 'bg-primary text-background-dark border-primary font-semibold'
                                        : 'bg-white/[0.04] text-slate-300 border-white/[0.09] hover:border-primary/40'
                                }`}
                            >
                                {tagMode ? 'Done Editing' : 'Edit Tags'}
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {TAG_CONFIGS.map((cfg) => {
                            const countInDeck = deckAnalytics.roleCounts[cfg.name] || 0
                            const pct = (countInDeck / deckAnalytics.mainN) * 100
                            const isSelected = tagMode === cfg.name || activeRoleFilter === cfg.name

                            return (
                                <button
                                    type="button"
                                    key={cfg.name}
                                    onClick={() => {
                                        if (tagMode) setTagMode(cfg.name)
                                        else if (countInDeck > 0)
                                            setActiveRoleFilter(
                                                activeRoleFilter === cfg.name ? null : cfg.name
                                            )
                                    }}
                                    className={`text-left p-3 rounded-xl bg-black/30 border transition-colors cursor-pointer ${
                                        isSelected
                                            ? 'border-primary/50 bg-primary/[0.08]'
                                            : 'border-white/[0.06] hover:border-white/[0.15]'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-1.5">
                                        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300 truncate">
                                            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                                            {cfg.name}
                                        </span>
                                    </div>
                                    <div className="flex items-baseline justify-between mb-2">
                                        <span className="font-mono text-lg font-bold text-white tabular-nums">
                                            {pct.toFixed(1)}%
                                        </span>
                                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                            {countInDeck} cards
                                        </span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                        <div
                                            className={`h-full rounded-full ${cfg.dot}`}
                                            style={{ width: `${Math.min(100, pct)}%` }}
                                        />
                                    </div>
                                </button>
                            )
                        })}
                    </div>
                </section>
            </div>

            {/* Hypergeometric Probability Explorer (Going 1st / Going 2nd) */}
            {deckAnalytics.hasAnyTagged && (
                <section className="surface-panel rounded-2xl p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-white/[0.06]">
                        <div>
                            <h3 className="text-base font-bold text-white tracking-tight">
                                Hypergeometric Probability Explorer
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Exact draw distribution for tagged roles in a {probHandSize}-card
                                opening hand
                            </p>
                        </div>

                        <div className="flex items-center p-1 rounded-xl bg-black/40 border border-white/[0.07]">
                            {(
                                [
                                    { size: 5, label: 'Going 1st (5)' },
                                    { size: 6, label: 'Going 2nd (6)' },
                                ] as const
                            ).map((opt) => (
                                <button
                                    key={opt.size}
                                    type="button"
                                    onClick={() => setProbHandSize(opt.size)}
                                    className={`relative px-3 py-1.5 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
                                        probHandSize === opt.size
                                            ? 'text-background-dark font-semibold'
                                            : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    {probHandSize === opt.size && (
                                        <motion.span
                                            layoutId="dashboard-prob-hand"
                                            transition={SPRING_TACTILE}
                                            className="absolute inset-0 rounded-lg bg-primary"
                                        />
                                    )}
                                    <span className="relative z-10">{opt.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {TAG_CONFIGS.map((cfg) => {
                            const countInDeck = deckAnalytics.roleCounts[cfg.name] || 0
                            if (countInDeck === 0) return null

                            const n = Math.min(probHandSize, deckAnalytics.mainN)
                            const p0 = getHypergeometric(deckAnalytics.mainN, countInDeck, n, 0) * 100
                            const p1 = getHypergeometric(deckAnalytics.mainN, countInDeck, n, 1) * 100
                            const p2 = getHypergeometric(deckAnalytics.mainN, countInDeck, n, 2) * 100
                            const p3Plus = Math.max(0, 100 - (p0 + p1 + p2))
                            const atLeastOne = Math.max(0, 100 - p0)

                            return (
                                <div
                                    key={cfg.name}
                                    className="p-4 rounded-xl bg-black/30 border border-white/[0.06] space-y-4"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                                            <span className={`text-xs font-bold ${cfg.text}`}>
                                                {cfg.name}
                                            </span>
                                            <span className="font-mono text-[10px] text-slate-500">
                                                ({countInDeck})
                                            </span>
                                        </div>
                                        <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                                            ≥1: {atLeastOne.toFixed(1)}%
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-4 gap-2">
                                        {[
                                            { label: '0x', val: p0, bar: 'bg-slate-600' },
                                            { label: '1x', val: p1, bar: 'bg-primary' },
                                            { label: '2x', val: p2, bar: 'bg-primary/70' },
                                            { label: '3x+', val: p3Plus, bar: 'bg-primary/40' },
                                        ].map((col) => (
                                            <div
                                                key={col.label}
                                                className="flex flex-col items-center gap-1"
                                            >
                                                <div className="w-full h-14 rounded-lg bg-white/[0.04] border border-white/[0.05] relative overflow-hidden flex items-end">
                                                    <motion.div
                                                        initial={false}
                                                        animate={{ height: `${col.val}%` }}
                                                        transition={{ duration: 0.35, ease: EASE_OUT }}
                                                        className={`w-full ${col.bar}`}
                                                    />
                                                    <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold text-white drop-shadow tabular-nums">
                                                        {col.val.toFixed(0)}%
                                                    </span>
                                                </div>
                                                <span className="font-mono text-[10px] text-slate-500">
                                                    {col.label}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </section>
            )}

            {/* Saved Combos */}
            <SavedCombosWidget deckId={id!} isOwner={isOwner} onCombosLoaded={setSavedCombos} />

            {/* Sample Opening Hand Simulator + Live Hand Verdict */}
            <section className="surface-panel-gold rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-bold text-white tracking-tight">
                            Sample Opening Hand
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Simulated random draw from Main Deck ({mainOrder.length} cards)
                        </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={() => {
                                if (!deck || !deck.cards) return
                                const mainCards = deck.cards
                                    .filter((c: any) => c.area === 'MAIN')
                                    .flatMap((card: any) =>
                                        Array(Math.max(1, parseInt(card.quantity, 10) || 1)).fill(
                                            card
                                        )
                                    )
                                shuffleAndDraw(mainCards)
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-semibold text-white transition-colors cursor-pointer"
                        >
                            <Shuffle className="w-3.5 h-3.5 text-primary" />
                            <span>Redraw</span>
                        </button>
                        {!showSixth && deckStack.length > 0 && (
                            <button
                                type="button"
                                onClick={drawSixth}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors cursor-pointer"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Draw 6th</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Live Hand Evaluation Bar */}
                {handEvaluation && deckAnalytics.hasAnyTagged && (
                    <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-white/[0.07]">
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[11px] ${
                                handEvaluation.starters > 0
                                    ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                                    : 'bg-rose-500/12 border-rose-500/25 text-rose-300'
                            }`}
                        >
                            <CheckCircle2 className="w-3 h-3" />
                            {handEvaluation.starters} Starter
                            {handEvaluation.starters === 1 ? '' : 's'}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] font-mono text-[11px] text-sky-300">
                            {handEvaluation.extenders} Extender
                            {handEvaluation.extenders === 1 ? '' : 's'}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] font-mono text-[11px] text-rose-300">
                            {handEvaluation.handtraps} Handtrap
                            {handEvaluation.handtraps === 1 ? '' : 's'}
                        </span>
                        {handEvaluation.bricks > 0 && (
                            <span className="px-2.5 py-1 rounded-lg bg-amber-500/12 border border-amber-500/30 font-mono text-[11px] text-amber-300">
                                ⚠ {handEvaluation.bricks} Brick
                                {handEvaluation.bricks === 1 ? '' : 's'}
                            </span>
                        )}
                        {handEvaluation.matchedCombos.map((combo) => (
                            <span
                                key={combo.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/15 border border-primary/35 font-mono text-[11px] font-semibold text-primary"
                            >
                                <Sparkles className="w-3 h-3" />
                                Combo Live: {combo.name}
                            </span>
                        ))}
                    </div>
                )}

                <div
                    key={handDrawKey}
                    className="grid grid-cols-3 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-4"
                >
                    {hand.map((card, idx) => {
                        const cardTags = safeMsgParse(card.customTags || card.custom_tags)
                        return (
                            <motion.div
                                key={`${handDrawKey}-${idx}`}
                                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                whileHover={{
                                    y: -8,
                                    scale: 1.03,
                                    transition: SPRING_TACTILE,
                                }}
                                transition={{
                                    duration: 0.28,
                                    delay: idx * 0.045,
                                    ease: EASE_OUT,
                                }}
                                onClick={() => handleCardClick(card)}
                                className="space-y-1.5 cursor-pointer group"
                            >
                                <div className="aspect-[2.5/3.6] relative overflow-hidden rounded-lg border border-primary/25 group-hover:border-primary transition-colors shadow-xl">
                                    <img
                                        src={card.imageUrl || card.image_url}
                                        alt={card.cardName || card.card_name}
                                        className="w-full h-full object-cover"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 p-2 flex items-end transition-opacity">
                                        <span className="text-[10px] font-semibold text-white truncate">
                                            {card.cardName || card.card_name}
                                        </span>
                                    </div>
                                </div>
                                {cardTags.length > 0 && (
                                    <div className="flex flex-wrap gap-1 justify-center">
                                        {cardTags.slice(0, 2).map((t) => (
                                            <span
                                                key={t}
                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.07] font-mono text-[8px] text-slate-300"
                                            >
                                                <span
                                                    className={`w-1 h-1 rounded-full ${
                                                        TAG_DOT_MAP[t] || 'bg-primary'
                                                    }`}
                                                />
                                                {t}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </motion.div>
                        )
                    })}
                </div>
            </section>

            {/* Card Detail Modal */}
            <AnimatePresence>
                {isTagModalOpen && selectedCard && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                            onClick={() => setIsTagModalOpen(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="surface-panel-gold rounded-2xl max-w-2xl w-full p-6 relative z-10"
                        >
                            <div className="flex justify-between items-start gap-4 mb-5">
                                <div>
                                    <h3 className="text-lg font-bold text-white">
                                        {selectedCard.cardName || selectedCard.card_name}
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Card details & cover art
                                    </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    {isOwner && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                const newCover =
                                                    selectedCard.imageUrl || selectedCard.image_url
                                                const originalCover = deck?.coverImageUrl
                                                setDeck((prev: any) => ({
                                                    ...prev,
                                                    coverImageUrl: newCover,
                                                }))

                                                if (!session?.access_token) {
                                                    showToast('Please sign in to edit this deck', 'error')
                                                    return
                                                }
                                                fetch(`${API_BASE_URL}/api/deck/${id}`, {
                                                    method: 'PUT',
                                                    headers: {
                                                        'Content-Type': 'application/json',
                                                        Authorization: `Bearer ${session.access_token}`,
                                                    },
                                                    body: JSON.stringify({
                                                        cover_image_url: newCover,
                                                    }),
                                                })
                                                    .then(async (res) => {
                                                        if (!res.ok) {
                                                            setDeck((prev: any) => ({
                                                                ...prev,
                                                                coverImageUrl: originalCover,
                                                            }))
                                                            showToast(
                                                                'Failed to update cover card',
                                                                'error'
                                                            )
                                                        } else {
                                                            showToast(
                                                                'Deck cover updated',
                                                                'success'
                                                            )
                                                        }
                                                    })
                                                    .catch(() => {
                                                        setDeck((prev: any) => ({
                                                            ...prev,
                                                            coverImageUrl: originalCover,
                                                        }))
                                                    })
                                            }}
                                            title="Set as Deck Cover"
                                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                                deck?.coverImageUrl ===
                                                (selectedCard.imageUrl || selectedCard.image_url)
                                                    ? 'text-primary bg-primary/15'
                                                    : 'text-slate-400 hover:text-primary hover:bg-white/[0.06]'
                                            }`}
                                        >
                                            <Star
                                                className="w-4 h-4"
                                                fill={
                                                    deck?.coverImageUrl ===
                                                    (selectedCard.imageUrl ||
                                                        selectedCard.image_url)
                                                        ? 'currentColor'
                                                        : 'none'
                                                }
                                            />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setIsTagModalOpen(false)}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-5">
                                <img
                                    src={selectedCard.imageUrl || selectedCard.image_url}
                                    alt={selectedCard.cardName || selectedCard.card_name}
                                    className="w-44 sm:w-48 h-auto rounded-lg border border-white/10 shadow-xl mx-auto sm:mx-0"
                                />
                                <div className="flex-1 min-w-0 flex flex-col gap-3">
                                    <div className="flex flex-wrap gap-1.5">
                                        {(selectedCard.type || selectedCard.card_type) && (
                                            <span className="px-2 py-0.5 rounded-md bg-primary/12 border border-primary/25 font-mono text-[10px] text-primary">
                                                {selectedCard.type || selectedCard.card_type}
                                            </span>
                                        )}
                                        {selectedCard.race && (
                                            <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] font-mono text-[10px] text-slate-300">
                                                {selectedCard.race}
                                            </span>
                                        )}
                                        {selectedCard.attribute && (
                                            <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] font-mono text-[10px] text-slate-300">
                                                {selectedCard.attribute}
                                            </span>
                                        )}
                                    </div>

                                    {!(
                                        (selectedCard.type || selectedCard.card_type)
                                            ?.toLowerCase()
                                            .includes('spell') ||
                                        (selectedCard.type || selectedCard.card_type)
                                            ?.toLowerCase()
                                            .includes('trap')
                                    ) && (
                                        <div className="flex gap-4 font-mono text-xs tabular-nums">
                                            {selectedCard.level !== undefined && (
                                                <span className="text-primary">
                                                    ★ {selectedCard.level}
                                                </span>
                                            )}
                                            {selectedCard.atk !== undefined && (
                                                <span className="text-rose-400">
                                                    ATK {selectedCard.atk}
                                                </span>
                                            )}
                                            {selectedCard.def !== undefined && (
                                                <span className="text-sky-400">
                                                    DEF {selectedCard.def}
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    <div className="bg-black/35 rounded-xl p-4 border border-white/[0.07] flex-1 max-h-[190px] overflow-y-auto custom-scrollbar">
                                        <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                                            {selectedCard.desc || 'No description available.'}
                                        </p>
                                    </div>

                                    {isOwner && (
                                        <div className="pt-2 border-t border-white/[0.06]">
                                            <span className="block font-mono text-[10px] uppercase tracking-wider text-slate-500 mb-2">
                                                Quick Tags
                                            </span>
                                            <div className="flex flex-wrap gap-1.5">
                                                {TAG_CONFIGS.map((cfg) => {
                                                    const current = safeMsgParse(
                                                        selectedCard.custom_tags ||
                                                            selectedCard.customTags
                                                    )
                                                    const hasTag = current.includes(cfg.name)
                                                    return (
                                                        <button
                                                            key={cfg.name}
                                                            type="button"
                                                            onClick={() => {
                                                                toggleTag(selectedCard, cfg.name)
                                                                const updated = hasTag
                                                                    ? current.filter(
                                                                          (t) => t !== cfg.name
                                                                      )
                                                                    : [...current, cfg.name]
                                                                setSelectedCard((prev: any) => ({
                                                                    ...prev,
                                                                    custom_tags: updated,
                                                                    customTags: updated,
                                                                }))
                                                            }}
                                                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md font-mono text-[10px] border transition-colors cursor-pointer ${
                                                                hasTag
                                                                    ? 'bg-primary/15 border-primary/40 text-primary'
                                                                    : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`w-1.5 h-1.5 rounded-full ${
                                                                    TAG_DOT_MAP[cfg.name]
                                                                }`}
                                                            />
                                                            {cfg.name}
                                                        </button>
                                                    )
                                                })}
                                            </div>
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

export default Dashboard
