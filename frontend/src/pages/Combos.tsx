import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
    ArrowLeft,
    Check,
    Eraser,
    FlaskConical,
    Pencil,
    Play,
    Plus,
    Save,
    Search,
    Sparkles,
    Trash2,
    X,
} from 'lucide-react'
import { API_BASE_URL } from '../config'
import { ConfirmationModal } from '../components/ConfirmationModal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { EASE_OUT, SPRING_TACTILE } from '../components/motion/MotionPrimitives'

interface Card {
    id: number | string
    cardName: string
    card_name?: string
    imageUrl: string
    image_url?: string
    quantity: number
    customTags?: string | string[]
    custom_tags?: string | string[]
}

interface ComboStep {
    id: string
    label: string
    cards: Card[]
    quantity: number
}

interface SavedCombo {
    id: number
    name: string
    probability: number
    steps: ComboStep[]
    created_at: string
}

const ROLE_TAGS = [
    { name: 'Starter', dot: 'bg-emerald-400' },
    { name: 'Extender', dot: 'bg-sky-400' },
    { name: 'Handtrap', dot: 'bg-rose-400' },
    { name: 'Board Breaker', dot: 'bg-amber-400' },
    { name: 'Engine', dot: 'bg-violet-400' },
    { name: 'Non-Engine', dot: 'bg-slate-400' },
    { name: 'Brick', dot: 'bg-white' },
]

function parseTags(raw: string | string[] | undefined): string[] {
    if (!raw) return []
    if (Array.isArray(raw)) return raw
    try {
        const parsed = JSON.parse(raw)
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
    for (let i = 1; i <= r; i++) res = (res * (n - i + 1)) / i
    return res
}

function soloSlotOdds(deckSize: number, copiesInPool: number, handSize: number, need: number): number {
    if (deckSize <= 0 || copiesInPool < need || handSize < need) return 0
    const totalWays = combinations(deckSize, handSize)
    if (totalWays === 0) return 0
    let prob = 0
    const maxK = Math.min(copiesInPool, handSize)
    for (let k = need; k <= maxK; k++) {
        prob +=
            (combinations(copiesInPool, k) * combinations(deckSize - copiesInPool, handSize - k)) /
            totalWays
    }
    return Math.min(100, Math.max(0, prob * 100))
}

function Combos() {
    const { id } = useParams<{ id: string }>()
    const location = useLocation()
    const navigate = useNavigate()
    const { user, session } = useAuth()
    const { showToast } = useToast()

    const [deck, setDeck] = useState<any>(null)
    const isOwner = Boolean(
        deck?.isOwner ?? (deck?.user_id && user?.id === deck.user_id)
    )
    const [loading, setLoading] = useState(true)

    const [comboSize, setComboSize] = useState<number>(2)
    const [handSize, setHandSize] = useState<5 | 6>(5)
    const [comboSteps, setComboSteps] = useState<ComboStep[]>([])
    const [activeStepId, setActiveStepId] = useState<string | null>(null)
    const [librarySearch, setLibrarySearch] = useState('')

    const [simulationResult, setSimulationResult] = useState<{
        probability: number
        successCount: number
        totalSims: number
        handSize: number
    } | null>(null)
    const [isSimulating, setIsSimulating] = useState(false)

    const [savedCombos, setSavedCombos] = useState<SavedCombo[]>([])
    const [comboName, setComboName] = useState('')
    const [editingComboId, setEditingComboId] = useState<number | null>(null)
    const [isSaving, setIsSaving] = useState(false)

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

    const dragItem = useRef<Card | null>(null)

    useEffect(() => {
        if (!id) return
        fetchDeck()
        fetchSavedCombos()

        const state = location.state as { comboToEdit?: SavedCombo } | null
        if (state?.comboToEdit) {
            const combo = state.comboToEdit
            setComboName(combo.name)
            setEditingComboId(combo.id)
            setComboSize(combo.steps.length)
            setComboSteps(combo.steps)
            setSimulationResult({
                probability: combo.probability,
                successCount: 0,
                totalSims: 1000000,
                handSize: 5,
            })
        }
    }, [id, location.state, session?.access_token])

    useEffect(() => {
        setComboSteps((prev) => {
            const newSteps: ComboStep[] = []
            for (let i = 0; i < comboSize; i++) {
                newSteps.push({
                    id: `step-${i + 1}`,
                    label: `Step #${i + 1}`,
                    cards: prev[i]?.cards || [],
                    quantity: prev[i]?.quantity || 1,
                })
            }
            return newSteps
        })

        if (!activeStepId || !activeStepId.startsWith('step-')) {
            setActiveStepId('step-1')
        }
    }, [comboSize])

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
                setLoading(false)
            })
            .catch((err) => {
                console.error('Error fetching deck:', err)
                setLoading(false)
            })
    }

    const fetchSavedCombos = () => {
        fetch(`${API_BASE_URL}/api/deck/${id}/combos`)
            .then((res) => res.json())
            .then((data) => {
                if (Array.isArray(data)) setSavedCombos(data)
            })
            .catch(console.error)
    }

    const mainDeckCards = useMemo(() => {
        if (!deck || !deck.cards) return []
        return deck.cards.filter((c: any) => c.area === 'MAIN')
    }, [deck])

    const totalMainDeckSize = useMemo(
        () => mainDeckCards.reduce((acc: number, c: any) => acc + (parseInt(c.quantity, 10) || 1), 0),
        [mainDeckCards]
    )

    const availableCards = useMemo(() => {
        const map = new Map()
        mainDeckCards.forEach((c: Card) => {
            const name = c.cardName || c.card_name || ''
            if (!map.has(name)) {
                map.set(name, {
                    ...c,
                    name,
                    img: c.imageUrl || c.image_url,
                    tags: parseTags(c.customTags || c.custom_tags),
                    count: mainDeckCards
                        .filter((x: Card) => (x.cardName || x.card_name) === name)
                        .reduce((a: number, b: any) => a + (parseInt(b.quantity, 10) || 1), 0),
                })
            }
        })
        return Array.from(map.values())
    }, [mainDeckCards])

    const cardCountLookup = useMemo(() => {
        const lookup: Record<string, number> = {}
        availableCards.forEach((c: any) => {
            lookup[c.name.toLowerCase()] = c.count
        })
        return lookup
    }, [availableCards])

    const filteredLibrary = useMemo(() => {
        const q = librarySearch.trim().toLowerCase()
        if (!q) return availableCards
        return availableCards.filter(
            (c: any) =>
                c.name.toLowerCase().includes(q) ||
                c.tags.some((t: string) => t.toLowerCase().includes(q))
        )
    }, [availableCards, librarySearch])

    const availableRoleTags = useMemo(
        () =>
            ROLE_TAGS.filter((role) =>
                availableCards.some((c: any) => c.tags.includes(role.name))
            ),
        [availableCards]
    )

    const activeStepCardNames = useMemo(() => {
        const step = comboSteps.find((s) => s.id === activeStepId)
        if (!step) return new Set<string>()
        return new Set(
            step.cards.map((c) => (c.cardName || c.card_name || '').toLowerCase())
        )
    }, [comboSteps, activeStepId])

    const addCardToStep = (card: any, stepId: string) => {
        setComboSteps((prev) =>
            prev.map((step) => {
                if (step.id !== stepId) return step
                const exists = step.cards.some(
                    (c) => (c.cardName || c.card_name) === (card.cardName || card.card_name)
                )
                if (exists) return step
                return { ...step, cards: [...step.cards, card] }
            })
        )
    }

    const addCardsByTagToActiveStep = (tagName: string) => {
        const targetId = activeStepId || comboSteps[0]?.id
        if (!targetId) return
        const matching = availableCards.filter((c: any) => c.tags.includes(tagName))
        if (matching.length === 0) return

        setComboSteps((prev) =>
            prev.map((step) => {
                if (step.id !== targetId) return step
                const existingNames = new Set(
                    step.cards.map((c) => (c.cardName || c.card_name || '').toLowerCase())
                )
                const toAdd = matching.filter(
                    (c: any) => !existingNames.has((c.cardName || c.card_name || '').toLowerCase())
                )
                if (toAdd.length === 0) return step
                return { ...step, cards: [...step.cards, ...toAdd] }
            })
        )
        showToast(`Added all "${tagName}" cards to ${targetId.replace('-', ' #')}`, 'info')
    }

    const removeCardFromStep = (stepId: string, cardIndex: number) => {
        setComboSteps((prev) =>
            prev.map((step) => {
                if (step.id !== stepId) return step
                const newCards = [...step.cards]
                newCards.splice(cardIndex, 1)
                return { ...step, cards: newCards }
            })
        )
    }

    const clearStep = (stepId: string) => {
        setComboSteps((prev) =>
            prev.map((step) => (step.id === stepId ? { ...step, cards: [] } : step))
        )
    }

    const updateStepQuantity = (stepId: string, qty: number) => {
        setComboSteps((prev) =>
            prev.map((step) => (step.id === stepId ? { ...step, quantity: qty } : step))
        )
    }

    const handleDragStart = (e: React.DragEvent, card: any) => {
        dragItem.current = card
        e.dataTransfer.effectAllowed = 'copy'
    }

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
    }

    const handleDrop = (e: React.DragEvent, stepId: string) => {
        e.preventDefault()
        if (dragItem.current) {
            addCardToStep(dragItem.current, stepId)
            setActiveStepId(stepId)
        }
        dragItem.current = null
    }

    const runSimulation = () => {
        if (!deck) return
        setIsSimulating(true)
        setSimulationResult(null)

        setTimeout(() => {
            const ITERATIONS = 1000000
            const currentHandSize = handSize

            const fullDeck = mainDeckCards.flatMap((c: any) =>
                Array(Math.max(1, parseInt(c.quantity, 10) || 1)).fill(c.cardName || c.card_name)
            )

            if (fullDeck.length < currentHandSize) {
                showToast(`Main Deck must have at least ${currentHandSize} cards.`, 'error')
                setIsSimulating(false)
                return
            }

            let successes = 0
            const requiredSteps = comboSteps.map((s) => ({
                id: s.id,
                allowed: new Set(s.cards.map((c) => c.cardName || c.card_name)),
                quantity: s.quantity || 1,
            }))

            if (requiredSteps.some((s) => s.quantity > 0 && s.allowed.size === 0)) {
                setSimulationResult({
                    probability: 0,
                    successCount: 0,
                    totalSims: ITERATIONS,
                    handSize: currentHandSize,
                })
                setIsSimulating(false)
                return
            }

            const canSatisfySteps = (hand: string[], stepIdx: number): boolean => {
                if (stepIdx >= requiredSteps.length) return true
                const req = requiredSteps[stepIdx]

                const findMatches = (currentHand: string[], countNeeded: number): boolean => {
                    if (countNeeded === 0) return canSatisfySteps(currentHand, stepIdx + 1)
                    for (let i = 0; i < currentHand.length; i++) {
                        if (req.allowed.has(currentHand[i])) {
                            const nextHand = [...currentHand]
                            nextHand.splice(i, 1)
                            if (findMatches(nextHand, countNeeded - 1)) return true
                        }
                    }
                    return false
                }
                return findMatches(hand, req.quantity)
            }

            for (let i = 0; i < ITERATIONS; i++) {
                const currentDeck = [...fullDeck]
                const hand: string[] = []
                for (let k = 0; k < currentHandSize; k++) {
                    const idx = Math.floor(Math.random() * (currentDeck.length - k)) + k
                    const temp = currentDeck[k]
                    currentDeck[k] = currentDeck[idx]
                    currentDeck[idx] = temp
                    hand.push(currentDeck[k])
                }
                if (canSatisfySteps(hand, 0)) successes++
            }

            setSimulationResult({
                probability: (successes / ITERATIONS) * 100,
                successCount: successes,
                totalSims: ITERATIONS,
                handSize: currentHandSize,
            })
            setIsSimulating(false)
        }, 80)
    }

    const startEditing = (combo: SavedCombo) => {
        setComboName(combo.name)
        setEditingComboId(combo.id)
        setComboSize(combo.steps.length)
        setComboSteps(combo.steps)
        setSimulationResult({
            probability: combo.probability,
            successCount: 0,
            totalSims: 1000000,
            handSize: 5,
        })
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const cancelEdit = () => {
        setComboName('')
        setEditingComboId(null)
        setSimulationResult(null)
    }

    const saveCombo = async () => {
        if (!simulationResult || !comboName.trim()) return
        if (!isOwner || !session?.access_token) {
            showToast('Only the deck owner can save combos', 'error')
            return
        }
        setIsSaving(true)
        try {
            const res = await fetch(`${API_BASE_URL}/api/deck/${id}/combos`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({
                    id: editingComboId,
                    name: comboName.trim(),
                    steps: comboSteps,
                    probability: simulationResult.probability,
                }),
            })
            if (res.ok) {
                showToast(
                    editingComboId ? 'Combo updated' : 'Combo saved to deck dashboard',
                    'success'
                )
                setComboName('')
                setEditingComboId(null)
                fetchSavedCombos()
                navigate(`/dashboard/${id}`)
            } else {
                const err = await res.json().catch(() => ({}))
                showToast(err.error || 'Failed to save combo', 'error')
            }
        } catch (e) {
            console.error(e)
            showToast('Network error saving combo', 'error')
        } finally {
            setIsSaving(false)
        }
    }

    const deleteCombo = (comboId: number, name: string) => {
        if (!isOwner || !session?.access_token) {
            showToast('Only the deck owner can delete combos', 'error')
            return
        }
        setModalConfig({
            isOpen: true,
            title: 'Delete Combo',
            message: `Are you sure you want to delete "${name}"?`,
            type: 'danger',
            onConfirm: async () => {
                try {
                    const res = await fetch(
                        `${API_BASE_URL}/api/deck/${id}/combos?comboId=${comboId}`,
                        {
                            method: 'DELETE',
                            headers: {
                                Authorization: `Bearer ${session.access_token}`,
                            },
                        }
                    )
                    if (res.ok) {
                        fetchSavedCombos()
                        showToast(`Deleted "${name}"`, 'info')
                    } else {
                        const err = await res.json().catch(() => ({}))
                        showToast(err.error || 'Failed to delete combo', 'error')
                    }
                } catch (e) {
                    console.error(e)
                    showToast('Failed to delete combo', 'error')
                } finally {
                    setModalConfig((prev) => ({ ...prev, isOpen: false }))
                }
            },
        })
    }

    if (loading) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] gap-3">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="font-mono text-xs uppercase tracking-widest text-slate-500">
                    Loading combo calculator...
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

    const slotGridClass =
        comboSize === 1
            ? 'grid-cols-1'
            : comboSize === 2
            ? 'grid-cols-1 md:grid-cols-2'
            : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'

    const prob = simulationResult?.probability ?? 0
    const gaugeRadius = 42
    const gaugeCircumference = 2 * Math.PI * gaugeRadius
    const consistencyTier =
        prob >= 85
            ? {
                  label: 'Ultra Consistent',
                  badgeClass: 'text-emerald-400 border-emerald-500/35 bg-emerald-500/12',
                  textClass: 'text-emerald-400',
                  stroke: '#34d399',
              }
            : prob >= 70
            ? {
                  label: 'Tournament Consistent',
                  badgeClass: 'text-primary border-primary/35 bg-primary/12',
                  textClass: 'text-primary',
                  stroke: '#d4af37',
              }
            : prob >= 50
            ? {
                  label: 'Moderate Consistency',
                  badgeClass: 'text-amber-400 border-amber-500/35 bg-amber-500/12',
                  textClass: 'text-amber-400',
                  stroke: '#f59e0b',
              }
            : prob >= 30
            ? {
                  label: 'High Variance',
                  badgeClass: 'text-orange-400 border-orange-500/35 bg-orange-500/12',
                  textClass: 'text-orange-400',
                  stroke: '#fb923c',
              }
            : {
                  label: 'Unlikely / Brick Prone',
                  badgeClass: 'text-rose-400 border-rose-500/35 bg-rose-500/12',
                  textClass: 'text-rose-400',
                  stroke: '#fb7185',
              }

    return (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-white/[0.06]">
                <div>
                    <Link
                        to={`/dashboard/${id}`}
                        className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400 hover:text-primary transition-colors mb-2.5"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back to Deck Analysis</span>
                    </Link>
                    <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white leading-tight">
                        Combo Calculator
                    </h1>
                    <p className="text-sm text-slate-400 mt-1">
                        1,000,000-hand Monte Carlo simulation ·{' '}
                        <span className="text-primary font-medium">{deck.name}</span> ·{' '}
                        <span className="font-mono text-xs text-slate-500">
                            {totalMainDeckSize} Main Cards
                        </span>
                    </p>
                </div>

                {/* Going 1st / Going 2nd Hand Size Toggle */}
                <div className="flex items-center p-1 rounded-xl bg-surface-dark border border-white/[0.08] self-start lg:self-auto">
                    {(
                        [
                            { size: 5, label: 'Going 1st (5)' },
                            { size: 6, label: 'Going 2nd (6)' },
                        ] as const
                    ).map((opt) => (
                        <button
                            key={opt.size}
                            type="button"
                            onClick={() => setHandSize(opt.size)}
                            className={`relative px-3.5 py-1.5 rounded-lg font-mono text-xs transition-colors cursor-pointer ${
                                handSize === opt.size
                                    ? 'text-background-dark font-semibold'
                                    : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            {handSize === opt.size && (
                                <motion.span
                                    layoutId="combo-hand-size"
                                    transition={SPRING_TACTILE}
                                    className="absolute inset-0 rounded-lg bg-primary"
                                />
                            )}
                            <span className="relative z-10">{opt.label}</span>
                        </button>
                    ))}
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left 4 cols: Main Deck Library + Search + Bulk Add by Tag */}
                <section className="lg:col-span-4 surface-panel rounded-2xl p-5 flex flex-col gap-4 lg:sticky lg:top-4">
                    <div className="space-y-3 pb-3 border-b border-white/[0.06]">
                        <div>
                            <h2 className="text-sm font-bold text-white">Deck Library</h2>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Click or drag cards into{' '}
                                <span className="text-primary font-mono">
                                    {(activeStepId || 'step-1').replace('step-', 'Slot #')}
                                </span>
                            </p>
                        </div>

                        <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={librarySearch}
                                onChange={(e) => setLibrarySearch(e.target.value)}
                                placeholder="Filter cards or role..."
                                className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/35 border border-white/[0.08] focus:border-primary/50 text-xs text-white placeholder:text-slate-500 outline-none"
                            />
                        </div>

                        {/* 1-Click Bulk Add by Role Tag */}
                        {availableRoleTags.length > 0 && (
                            <div className="space-y-1.5">
                                <span className="block font-mono text-[9px] uppercase tracking-wider text-slate-500">
                                    Quick-add group to active slot
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                    {availableRoleTags.map((role) => (
                                        <button
                                            key={role.name}
                                            type="button"
                                            onClick={() => addCardsByTagToActiveStep(role.name)}
                                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.03] hover:bg-primary/15 border border-white/[0.08] hover:border-primary/35 font-mono text-[10px] text-slate-300 hover:text-primary transition-colors cursor-pointer"
                                        >
                                            <span
                                                className={`w-1.5 h-1.5 rounded-full ${role.dot}`}
                                            />
                                            <span>+ {role.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-4 gap-2 content-start max-h-[54vh] overflow-y-auto custom-scrollbar pr-1">
                        {filteredLibrary.map((c: any) => {
                            const inActive = activeStepCardNames.has(c.name.toLowerCase())
                            return (
                                <div
                                    key={c.name}
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, c)}
                                    onClick={() => activeStepId && addCardToStep(c, activeStepId)}
                                    title={c.name}
                                    className={`aspect-[2.5/3.6] relative group cursor-pointer rounded-md overflow-hidden border transition-all ${
                                        inActive
                                            ? 'border-primary ring-1 ring-primary/40'
                                            : 'border-white/[0.1] hover:border-primary/70 hover:scale-[1.03]'
                                    }`}
                                >
                                    <img
                                        src={c.img}
                                        alt={c.name}
                                        className="w-full h-full object-cover pointer-events-none"
                                        loading="lazy"
                                    />
                                    {inActive ? (
                                        <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary text-background-dark flex items-center justify-center shadow">
                                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                                        </span>
                                    ) : (
                                        <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                            <Plus className="w-4 h-4 text-primary" />
                                        </div>
                                    )}
                                    <span className="absolute bottom-0 right-0 bg-black/85 font-mono text-[10px] font-bold text-primary px-1.5 py-0.5 rounded-tl-md">
                                        x{c.count}
                                    </span>
                                </div>
                            )
                        })}
                    </div>
                </section>

                {/* Right 8 cols: Sequence Builder + Gauge Results + Saved Combos */}
                <div className="lg:col-span-8 flex flex-col gap-5">
                    {/* Sequence Builder */}
                    <section className="surface-panel rounded-2xl p-5 sm:p-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-white/[0.06]">
                            <div className="flex items-center gap-2">
                                <FlaskConical className="w-4 h-4 text-primary" />
                                <h2 className="text-base font-bold text-white">
                                    Combo Requirements
                                </h2>
                            </div>

                            <div className="flex items-center gap-2">
                                <span className="font-mono text-[10px] uppercase text-slate-500">
                                    Slots:
                                </span>
                                <div className="flex items-center p-1 rounded-xl bg-black/40 border border-white/[0.08]">
                                    {[1, 2, 3, 4, 5].map((size) => (
                                        <button
                                            key={size}
                                            type="button"
                                            onClick={() => setComboSize(size)}
                                            className={`relative px-3 py-1 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
                                                comboSize === size
                                                    ? 'text-background-dark font-semibold'
                                                    : 'text-slate-400 hover:text-slate-200'
                                            }`}
                                        >
                                            {comboSize === size && (
                                                <motion.span
                                                    layoutId="combo-size-pill"
                                                    transition={SPRING_TACTILE}
                                                    className="absolute inset-0 rounded-lg bg-primary"
                                                />
                                            )}
                                            <span className="relative z-10">{size}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className={`grid gap-4 ${slotGridClass}`}>
                            {comboSteps.map((step, idx) => {
                                const isActive = activeStepId === step.id
                                const poolCopies = step.cards.reduce((acc, c) => {
                                    const name = (c.cardName || c.card_name || '').toLowerCase()
                                    return acc + (cardCountLookup[name] || c.quantity || 1)
                                }, 0)
                                const soloPct = soloSlotOdds(
                                    totalMainDeckSize,
                                    poolCopies,
                                    handSize,
                                    step.quantity || 1
                                )

                                return (
                                    <div
                                        key={step.id}
                                        onClick={() => setActiveStepId(step.id)}
                                        onDragOver={handleDragOver}
                                        onDrop={(e) => handleDrop(e, step.id)}
                                        className={`relative min-h-[230px] rounded-xl p-4 transition-all border flex flex-col gap-3 cursor-pointer ${
                                            isActive
                                                ? 'border-primary/60 bg-primary/[0.06]'
                                                : 'border-dashed border-white/[0.12] hover:border-white/[0.25] bg-black/25'
                                        }`}
                                    >
                                        <div className="flex justify-between items-center gap-2 pb-2.5 border-b border-white/[0.06]">
                                            <div>
                                                <span
                                                    className={`font-mono text-[11px] font-bold uppercase tracking-wider block ${
                                                        isActive ? 'text-primary' : 'text-slate-300'
                                                    }`}
                                                >
                                                    Slot #{idx + 1}
                                                </span>
                                                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                                    {poolCopies > 0
                                                        ? `${poolCopies} copies · ${soloPct.toFixed(0)}% solo`
                                                        : 'Empty pool'}
                                                </span>
                                            </div>

                                            <div
                                                onClick={(e) => e.stopPropagation()}
                                                className="flex items-center gap-1.5"
                                            >
                                                <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/40 border border-white/[0.08]">
                                                    <span className="font-mono text-[9px] uppercase text-slate-500">
                                                        Need
                                                    </span>
                                                    <select
                                                        value={step.quantity || 1}
                                                        onChange={(e) =>
                                                            updateStepQuantity(
                                                                step.id,
                                                                parseInt(e.target.value, 10)
                                                            )
                                                        }
                                                        className="bg-transparent font-mono text-xs font-bold text-white outline-none cursor-pointer"
                                                    >
                                                        {[1, 2, 3, 4, 5].map((n) => (
                                                            <option
                                                                key={n}
                                                                value={n}
                                                                className="bg-[#12121a]"
                                                            >
                                                                {n}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                                {step.cards.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => clearStep(step.id)}
                                                        title="Clear slot"
                                                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                    >
                                                        <Eraser className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex-1 grid grid-cols-4 sm:grid-cols-5 gap-1.5 content-start overflow-y-auto max-h-[165px] custom-scrollbar pr-0.5">
                                            {step.cards.length === 0 ? (
                                                <div className="col-span-full flex flex-col items-center justify-center py-9 text-slate-600 gap-1.5">
                                                    <Plus className="w-5 h-5 opacity-40" />
                                                    <span className="font-mono text-[10px]">
                                                        Click or drag cards from Deck Library
                                                    </span>
                                                </div>
                                            ) : (
                                                step.cards.map((c, cIdx) => (
                                                    <div
                                                        key={`${step.id}-${cIdx}`}
                                                        title={c.cardName || c.card_name}
                                                        className="aspect-[2.5/3.6] relative group rounded-md overflow-hidden border border-white/[0.12] hover:border-rose-400/70"
                                                    >
                                                        <img
                                                            src={c.imageUrl || c.image_url}
                                                            alt={c.cardName || c.card_name}
                                                            className="w-full h-full object-cover"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                removeCardFromStep(step.id, cIdx)
                                                            }}
                                                            className="absolute inset-0 bg-black/80 opacity-0 group-hover:opacity-100 flex items-center justify-center text-rose-400 transition-opacity cursor-pointer"
                                                        >
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                ))
                                            )}
                                        </div>

                                        {step.cards.length > 1 && (
                                            <span className="self-start px-2 py-0.5 rounded-md bg-black/70 border border-white/[0.08] font-mono text-[9px] text-slate-400 uppercase">
                                                Any {step.quantity} of {step.cards.length} cards
                                            </span>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    </section>

                    {/* Simulation Output Panel with Animated Radial Gauge */}
                    <section className="surface-panel-gold rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center min-h-[260px]">
                        {isSimulating ? (
                            <div className="flex flex-col items-center gap-3">
                                <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                <span className="font-mono text-xs uppercase tracking-widest text-primary">
                                    Simulating 1,000,000 {handSize}-card hands...
                                </span>
                            </div>
                        ) : (
                            <div className="w-full flex flex-col items-center gap-5">
                                {simulationResult ? (
                                    <motion.div
                                        initial={{ opacity: 0, scale: 0.96 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        transition={{ duration: 0.25, ease: EASE_OUT }}
                                        className="w-full flex flex-col items-center gap-4"
                                    >
                                        <div className="flex flex-col sm:flex-row items-center gap-6">
                                            {/* Radial Gauge */}
                                            <div className="relative w-32 h-32 shrink-0">
                                                <svg
                                                    viewBox="0 0 100 100"
                                                    className="w-full h-full -rotate-90"
                                                >
                                                    <circle
                                                        cx="50"
                                                        cy="50"
                                                        r={gaugeRadius}
                                                        fill="transparent"
                                                        stroke="rgba(255,255,255,0.06)"
                                                        strokeWidth="8"
                                                    />
                                                    <motion.circle
                                                        cx="50"
                                                        cy="50"
                                                        r={gaugeRadius}
                                                        fill="transparent"
                                                        stroke={consistencyTier.stroke}
                                                        strokeWidth="8"
                                                        strokeLinecap="round"
                                                        style={{
                                                            filter: `drop-shadow(0 0 6px ${consistencyTier.stroke}55)`,
                                                        }}
                                                        initial={{
                                                            strokeDasharray: `0 ${gaugeCircumference}`,
                                                        }}
                                                        animate={{
                                                            strokeDasharray: `${
                                                                (prob / 100) * gaugeCircumference
                                                            } ${gaugeCircumference}`,
                                                        }}
                                                        transition={{
                                                            duration: 0.55,
                                                            ease: EASE_OUT,
                                                        }}
                                                    />
                                                </svg>
                                                <div className="absolute inset-0 flex flex-col items-center justify-center">
                                                    <span className="font-mono text-2xl font-bold text-white tabular-nums">
                                                        {prob.toFixed(1)}%
                                                    </span>
                                                    <span className="font-mono text-[9px] text-slate-500 uppercase">
                                                        {simulationResult.handSize} cards
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="text-center sm:text-left space-y-2">
                                                <span
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono text-[10px] uppercase tracking-wider ${consistencyTier.badgeClass}`}
                                                >
                                                    <Sparkles className="w-3 h-3" />
                                                    {consistencyTier.label}
                                                </span>
                                                <div
                                                    className={`font-mono text-4xl sm:text-5xl font-bold tabular-nums leading-none ${consistencyTier.textClass}`}
                                                >
                                                    {prob.toFixed(2)}%
                                                </div>
                                                {simulationResult.successCount > 0 && (
                                                    <p className="font-mono text-xs text-slate-400 tabular-nums">
                                                        {simulationResult.successCount.toLocaleString()}{' '}
                                                        / {simulationResult.totalSims.toLocaleString()}{' '}
                                                        successful opening hands
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {isOwner && (
                                            <div className="w-full max-w-md p-2.5 rounded-xl bg-black/40 border border-white/[0.09] flex flex-wrap sm:flex-nowrap gap-2">
                                                <input
                                                    type="text"
                                                    placeholder="Combo name (e.g. Starter + Extender)"
                                                    value={comboName}
                                                    onChange={(e) => setComboName(e.target.value)}
                                                    className="flex-1 bg-transparent px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={saveCombo}
                                                    disabled={!comboName.trim() || isSaving}
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs disabled:opacity-40 cursor-pointer"
                                                >
                                                    <Save className="w-3.5 h-3.5" />
                                                    <span>
                                                        {isSaving
                                                            ? 'Saving...'
                                                            : editingComboId
                                                            ? 'Update'
                                                            : 'Save'}
                                                    </span>
                                                </button>
                                                {editingComboId && (
                                                    <button
                                                        type="button"
                                                        onClick={cancelEdit}
                                                        className="px-3 py-2 rounded-lg border border-white/[0.1] text-xs text-slate-300 hover:bg-white/[0.06] cursor-pointer"
                                                    >
                                                        Cancel
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </motion.div>
                                ) : (
                                    <p className="font-mono text-xs uppercase tracking-widest text-slate-500">
                                        Assign cards to every slot, then simulate {handSize}-card
                                        hands
                                    </p>
                                )}

                                <button
                                    type="button"
                                    onClick={runSimulation}
                                    disabled={comboSteps.some((s) => s.cards.length === 0)}
                                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors shadow-[0_10px_28px_-10px_rgba(212,175,55,0.45)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                >
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                    <span>
                                        {simulationResult
                                            ? `Re-run (${handSize} Cards)`
                                            : `Calculate Probability (${handSize} Cards)`}
                                    </span>
                                </button>
                            </div>
                        )}
                    </section>

                    {/* Saved Combos Visual Strip */}
                    {savedCombos.length > 0 && (
                        <section className="surface-panel rounded-2xl p-5">
                            <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-white/[0.06]">
                                <h2 className="text-sm font-bold text-white">Saved Combos</h2>
                                <span className="font-mono text-[10px] text-slate-500">
                                    Click edit to load into builder
                                </span>
                            </div>
                            <div className="space-y-3">
                                {savedCombos.map((combo) => (
                                    <div
                                        key={combo.id}
                                        className="p-3.5 rounded-xl bg-black/30 border border-white/[0.06] hover:border-primary/30 transition-colors space-y-3"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="px-2.5 py-1 rounded-lg bg-primary/12 border border-primary/25 font-mono text-xs font-bold text-primary tabular-nums shrink-0">
                                                    {Number(combo.probability).toFixed(1)}%
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-white truncate">
                                                        {combo.name}
                                                    </p>
                                                    <p className="font-mono text-[10px] text-slate-500">
                                                        {combo.steps.length}-slot combo
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => startEditing(combo)}
                                                    title="Load into builder"
                                                    className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 cursor-pointer"
                                                >
                                                    <Pencil className="w-3.5 h-3.5" />
                                                </button>
                                                {isOwner && (
                                                    <button
                                                        type="button"
                                                        onClick={() => deleteCombo(combo.id, combo.name)}
                                                        title="Delete"
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* Mini visual preview of slots */}
                                        <div className="flex flex-wrap items-center gap-2">
                                            {combo.steps.map((step, sIdx) => (
                                                <div
                                                    key={step.id}
                                                    className="flex items-center gap-1.5"
                                                >
                                                    {sIdx > 0 && (
                                                        <span className="font-mono text-[10px] text-primary font-bold px-1">
                                                            +
                                                        </span>
                                                    )}
                                                    <div className="flex items-center -space-x-2">
                                                        {step.cards.slice(0, 4).map((c, cIdx) => (
                                                            <img
                                                                key={`${step.id}-${cIdx}`}
                                                                src={c.imageUrl || c.image_url}
                                                                alt=""
                                                                className="w-6 h-9 rounded-sm object-cover border border-surface-dark shadow"
                                                            />
                                                        ))}
                                                        {step.cards.length > 4 && (
                                                            <span className="w-6 h-9 rounded-sm bg-surface-dark border border-white/15 flex items-center justify-center font-mono text-[9px] text-slate-300">
                                                                +{step.cards.length - 4}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                </div>
            </div>

            <ConfirmationModal
                {...modalConfig}
                onCancel={() => setModalConfig((prev) => ({ ...prev, isOpen: false }))}
            />
        </main>
    )
}

export default Combos
