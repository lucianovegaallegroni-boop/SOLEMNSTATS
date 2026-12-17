import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    Layers,
    Minus,
    Plus,
    Save,
    ShieldCheck,
    Sparkles,
    Trash2,
    X,
} from 'lucide-react'
import { API_BASE_URL } from '../../config'
import { useToast } from '../../context/ToastContext'
import {
    EASE_OUT,
    InteractiveSurface,
    SPRING_TACTILE,
    StaggerContainer,
    StaggerItem,
} from '../motion/MotionPrimitives'

export type DeckArea = 'MAIN' | 'EXTRA' | 'SIDE'

export interface DeckLists {
    MAIN: string
    EXTRA: string
    SIDE: string
}

export interface CardMeta {
    name?: string
    type?: string
    image_url?: string
    image_url_small?: string
    race?: string
    attribute?: string
    level?: number
    atk?: number
    def?: number
    desc?: string
}

interface ParsedEntry {
    lineIndex: number
    name: string
    qty: number
}

interface DeckStudioProps {
    mode: 'create' | 'edit'
    backTo: string
    backLabel: string
    title: string
    subtitle: string
    submitLabel: string
    submittingLabel: string
    initialDeckName?: string
    initialDeckLists?: DeckLists
    initialMetadata?: Record<string, CardMeta>
    isSubmitting: boolean
    onSubmit: (payload: { name: string; lists: DeckLists }) => Promise<void> | void
    onCancel?: () => void
}

function parseAreaLines(text: string): ParsedEntry[] {
    const entries: ParsedEntry[] = []
    text.split('\n').forEach((line, lineIndex) => {
        if (!line.trim()) return
        const match = line.match(/(.*?)\s*[xX]\s*(\d+)$/)
        const name = (match ? match[1] : line).trim()
        const qty = match ? parseInt(match[2], 10) || 1 : 1
        if (name) {
            entries.push({ lineIndex, name, qty })
        }
    })
    return entries
}

function getSectionCount(text: string): number {
    return parseAreaLines(text).reduce((acc, item) => acc + item.qty, 0)
}

function consolidateListText(text: string): string {
    const map = new Map<string, { name: string; qty: number }>()
    parseAreaLines(text).forEach((entry) => {
        const key = entry.name.toLowerCase()
        const existing = map.get(key)
        if (existing) {
            existing.qty += entry.qty
        } else {
            map.set(key, { name: entry.name, qty: entry.qty })
        }
    })
    return Array.from(map.values())
        .map((item) => `${item.name} x${item.qty}`)
        .join('\n')
}

export function DeckStudio({
    mode,
    backTo,
    backLabel,
    title,
    subtitle,
    submitLabel,
    submittingLabel,
    initialDeckName = '',
    initialDeckLists,
    initialMetadata,
    isSubmitting,
    onSubmit,
    onCancel,
}: DeckStudioProps) {
    const { showToast } = useToast()

    const [activeTab, setActiveTab] = useState<DeckArea>('MAIN')
    const [deckLists, setDeckLists] = useState<DeckLists>(
        initialDeckLists || { MAIN: '', EXTRA: '', SIDE: '' }
    )
    const [deckName, setDeckName] = useState(initialDeckName)

    // Autocomplete state
    const [suggestions, setSuggestions] = useState<any[]>([])
    const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0)
    const [cursorPosition, setCursorPosition] = useState(0)
    const [suppressedLine, setSuppressedLine] = useState<string | null>(null)
    const [editorFocused, setEditorFocused] = useState(false)

    // Metadata cache (lowercase card name -> CardMeta)
    const [cardMetadata, setCardMetadata] = useState<Record<string, CardMeta>>(
        initialMetadata || {}
    )
    const [selectedCard, setSelectedCard] = useState<any>(null)

    // Debounced autocomplete for active cursor line (only while editor is focused)
    useEffect(() => {
        if (!editorFocused) {
            setSuggestions([])
            return
        }

        const currentList = deckLists[activeTab]
        let start = Math.min(cursorPosition, currentList.length)
        let end = Math.min(cursorPosition, currentList.length)

        while (start > 0 && currentList[start - 1] !== '\n') start--
        while (end < currentList.length && currentList[end] !== '\n') end++

        const currentLine = currentList.substring(start, end).trim()
        const cleanLine = currentLine.replace(/\s*[xX]\s*\d+$/i, '').trim()

        if (currentLine === suppressedLine) {
            setSuggestions([])
            return
        }
        if (currentLine !== suppressedLine) {
            setSuppressedLine(null)
        }
        if (cleanLine.length < 2) {
            setSuggestions([])
            setActiveSuggestionIdx(0)
            return
        }

        const timer = setTimeout(() => {
            fetch(`${API_BASE_URL}/api/cards?q=${encodeURIComponent(cleanLine)}`)
                .then((res) => res.json())
                .then((data) => {
                    if (Array.isArray(data)) {
                        // Hide popover if the line already matches the exact card name
                        const exactOnly =
                            data.length === 1 &&
                            data[0].name.toLowerCase() === cleanLine.toLowerCase()
                        setSuggestions(exactOnly ? [] : data.slice(0, 12))
                        setActiveSuggestionIdx(0)
                    }
                })
                .catch((err) => console.error('Search error:', err))
        }, 250)

        return () => clearTimeout(timer)
    }, [deckLists, activeTab, cursorPosition, suppressedLine, editorFocused])

    // Batch metadata lookup via POST /api/cards
    useEffect(() => {
        const allNames = Object.values(deckLists).flatMap((list) =>
            parseAreaLines(list).map((entry) => entry.name)
        )
        const uniqueMissing = Array.from(
            new Set(allNames.filter((name) => !cardMetadata[name.toLowerCase()]))
        )
        if (uniqueMissing.length === 0) return

        const timer = setTimeout(async () => {
            try {
                const res = await fetch(`${API_BASE_URL}/api/cards`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ names: uniqueMissing }),
                })
                if (res.ok) {
                    const batch = await res.json()
                    if (batch && typeof batch === 'object') {
                        const normalized: Record<string, CardMeta> = {}
                        Object.entries(batch).forEach(([key, val]: [string, any]) => {
                            if (val) {
                                normalized[key.toLowerCase()] = {
                                    ...val,
                                    image_url_small:
                                        val.image_url_small ||
                                        val.image_url ||
                                        (val.id
                                            ? `https://images.ygoprodeck.com/images/cards_small/${val.id}.jpg`
                                            : undefined),
                                }
                            }
                        })
                        if (Object.keys(normalized).length > 0) {
                            setCardMetadata((prev) => ({ ...prev, ...normalized }))
                        }
                    }
                }
            } catch (e) {
                console.error('Batch metadata error:', e)
            }
        }, 450)

        return () => clearTimeout(timer)
    }, [deckLists, cardMetadata])

    const openCardDetail = (name: string) => {
        const cached = cardMetadata[name.toLowerCase()]
        if (cached && cached.desc) {
            setSelectedCard(cached)
            return
        }
        fetch(`${API_BASE_URL}/api/cards?q=${encodeURIComponent(name)}`)
            .then((res) => res.json())
            .then((data) => {
                if (!Array.isArray(data)) return
                const match =
                    data.find((c: any) => c.name.toLowerCase() === name.toLowerCase()) ||
                    data[0]
                if (match) {
                    setCardMetadata((prev) => ({
                        ...prev,
                        [name.toLowerCase()]: match,
                        [match.name.toLowerCase()]: match,
                    }))
                    setSelectedCard(match)
                }
            })
            .catch((e) => console.error('Detail fetch error:', e))
    }

    const selectSuggestion = (idx: number, area: DeckArea) => {
        const suggestion = suggestions[idx]
        if (!suggestion) return
        const currentList = deckLists[area]

        let start = Math.min(cursorPosition, currentList.length)
        while (start > 0 && currentList[start - 1] !== '\n') start--
        let end = Math.min(cursorPosition, currentList.length)
        while (end < currentList.length && currentList[end] !== '\n') end++

        const currentLine = currentList.substring(start, end)
        const match = currentLine.match(/(.*?)\s*[xX]\s*(\d+)$/)
        const addQty = match ? parseInt(match[2], 10) || 1 : 1
        const newLine = `${suggestion.name} x${addQty}`

        // Merge with existing line if the card is already in this section
        const lines = currentList.split('\n')
        const activeLineIdx = currentList.substring(0, start).split('\n').length - 1
        const targetKey = suggestion.name.toLowerCase()
        const existingIdx = lines.findIndex((line, i) => {
            if (i === activeLineIdx || !line.trim()) return false
            const m = line.match(/(.*?)\s*[xX]\s*(\d+)$/)
            const lineName = (m ? m[1] : line).trim().toLowerCase()
            return lineName === targetKey
        })

        let newList: string
        if (existingIdx !== -1) {
            const existingMatch = lines[existingIdx].match(/(.*?)\s*[xX]\s*(\d+)$/)
            const existingQty = existingMatch ? parseInt(existingMatch[2], 10) || 1 : 1
            lines[existingIdx] = `${suggestion.name} x${existingQty + addQty}`
            lines.splice(activeLineIdx, 1)
            newList = lines.join('\n')
        } else {
            newList = currentList.substring(0, start) + newLine + currentList.substring(end)
        }

        setDeckLists((prev) => ({ ...prev, [area]: newList }))
        setCardMetadata((prev) => ({
            ...prev,
            [suggestion.name.toLowerCase()]: suggestion,
        }))
        setSuppressedLine(existingIdx !== -1 ? null : newLine)
        setSuggestions([])
        setActiveSuggestionIdx(0)
    }

    const handleCursorActivity = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
        setCursorPosition((e.target as HTMLTextAreaElement).selectionStart)
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (suggestions.length > 0) {
            if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length)
            } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveSuggestionIdx(
                    (prev) => (prev - 1 + suggestions.length) % suggestions.length
                )
            } else if (e.key === 'Tab' || e.key === 'Shift') {
                e.preventDefault()
                selectSuggestion(activeSuggestionIdx, activeTab)
            } else if (e.key === 'Escape') {
                setSuggestions([])
            }
        }
    }

    const updateQuantity = (area: DeckArea, lineIndex: number, newQty: number) => {
        if (newQty < 1) {
            removeCard(area, lineIndex)
            return
        }
        const lines = deckLists[area].split('\n')
        const line = lines[lineIndex]
        if (line === undefined) return
        const match = line.match(/(.*?)\s*[xX]\s*(\d+)$/)
        lines[lineIndex] = match ? `${match[1].trim()} x${newQty}` : `${line.trim()} x${newQty}`
        setDeckLists((prev) => ({ ...prev, [area]: lines.join('\n') }))
    }

    const removeCard = (area: DeckArea, lineIndex: number) => {
        const lines = deckLists[area].split('\n')
        lines.splice(lineIndex, 1)
        setDeckLists((prev) => ({ ...prev, [area]: lines.join('\n') }))
    }

    // Live Deck Diagnostics & KPIs
    const diagnostics = useMemo(() => {
        const mainEntries = parseAreaLines(deckLists.MAIN)
        const extraEntries = parseAreaLines(deckLists.EXTRA)
        const sideEntries = parseAreaLines(deckLists.SIDE)

        const mainCount = mainEntries.reduce((a, e) => a + e.qty, 0)
        const extraCount = extraEntries.reduce((a, e) => a + e.qty, 0)
        const sideCount = sideEntries.reduce((a, e) => a + e.qty, 0)
        const totalCount = mainCount + extraCount + sideCount

        let monsters = 0
        let spells = 0
        let traps = 0
        mainEntries.forEach((entry) => {
            const type = (cardMetadata[entry.name.toLowerCase()]?.type || '').toLowerCase()
            if (type.includes('monster')) monsters += entry.qty
            else if (type.includes('spell')) spells += entry.qty
            else if (type.includes('trap')) traps += entry.qty
        })

        const cardTotals: Record<string, number> = {}
        ;[...mainEntries, ...extraEntries, ...sideEntries].forEach((e) => {
            const key = e.name.toLowerCase()
            cardTotals[key] = (cardTotals[key] || 0) + e.qty
        })
        const overLimitNames = Object.entries(cardTotals)
            .filter(([, count]) => count > 3)
            .map(([name]) => name)

        const warnings: string[] = []
        if (mainCount > 0 && mainCount < 40) warnings.push(`Main needs ${40 - mainCount} more`)
        if (mainCount > 60) warnings.push(`Main exceeds 60 (${mainCount})`)
        if (extraCount > 15) warnings.push(`Extra exceeds 15 (${extraCount})`)
        if (sideCount > 15) warnings.push(`Side exceeds 15 (${sideCount})`)
        if (overLimitNames.length > 0) warnings.push(`${overLimitNames.length} card(s) over 3x`)

        const isMainLegal = mainCount >= 40 && mainCount <= 60
        const isReady = totalCount > 0 && extraCount <= 15 && sideCount <= 15

        return {
            mainCount,
            extraCount,
            sideCount,
            totalCount,
            monsters,
            spells,
            traps,
            typedTotal: monsters + spells + traps,
            warnings,
            isMainLegal,
            isReady,
        }
    }, [deckLists, cardMetadata])

    const handleTriggerSubmit = () => {
        if (diagnostics.totalCount === 0) {
            showToast('Add at least one card before saving.', 'error')
            return
        }
        if (diagnostics.extraCount > 15) {
            showToast('Extra Deck cannot exceed 15 cards.', 'error')
            return
        }
        if (diagnostics.sideCount > 15) {
            showToast('Side Deck cannot exceed 15 cards.', 'error')
            return
        }
        onSubmit({ name: deckName.trim(), lists: deckLists })
    }

    const activeEntries = useMemo(
        () => parseAreaLines(deckLists[activeTab]),
        [deckLists, activeTab]
    )

    const tabs: Array<{ id: DeckArea; label: string; count: number; max?: number }> = [
        { id: 'MAIN', label: 'Main Deck', count: diagnostics.mainCount },
        { id: 'EXTRA', label: 'Extra Deck', count: diagnostics.extraCount, max: 15 },
        { id: 'SIDE', label: 'Side Deck', count: diagnostics.sideCount, max: 15 },
    ]

    const SubmitIcon = mode === 'edit' ? Save : Sparkles

    return (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Header */}
            <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-white/[0.06]">
                <div>
                    <Link
                        to={backTo}
                        className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400 hover:text-primary transition-colors mb-2.5"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>{backLabel}</span>
                    </Link>
                    <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white leading-tight">
                        {title}
                    </h1>
                    <p className="text-sm text-slate-400 mt-1">{subtitle}</p>
                </div>

                <div className="flex items-center gap-2.5">
                    {mode === 'create' ? (
                        <button
                            type="button"
                            onClick={() => {
                                setDeckLists({ MAIN: '', EXTRA: '', SIDE: '' })
                                showToast('Cleared all deck sections', 'info')
                            }}
                            disabled={diagnostics.totalCount === 0}
                            className="px-4 py-2.5 rounded-xl border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.07] text-xs font-medium text-slate-300 disabled:opacity-40 transition-colors cursor-pointer"
                        >
                            Clear All
                        </button>
                    ) : (
                        onCancel && (
                            <button
                                type="button"
                                onClick={onCancel}
                                className="px-4 py-2.5 rounded-xl border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.07] text-xs font-medium text-slate-300 transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                        )
                    )}
                    <button
                        type="button"
                        onClick={handleTriggerSubmit}
                        disabled={isSubmitting || !diagnostics.isReady}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors shadow-[0_8px_24px_-8px_rgba(212,175,55,0.45)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                        <SubmitIcon className="w-4 h-4" />
                        <span>{isSubmitting ? submittingLabel : submitLabel}</span>
                    </button>
                </div>
            </header>

            {/* Row 1: 4 Live Dark Bento KPI Cards */}
            <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-4 h-full">
                        <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Main Deck
                            </span>
                            <span
                                className={`font-mono text-[10px] px-2 py-0.5 rounded-md border ${
                                    diagnostics.mainCount === 0
                                        ? 'text-slate-500 border-white/[0.07] bg-white/[0.03]'
                                        : diagnostics.isMainLegal
                                        ? 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10'
                                        : 'text-amber-300 border-amber-500/25 bg-amber-500/10'
                                }`}
                            >
                                40–60
                            </span>
                        </div>
                        <div className="flex items-baseline gap-1.5">
                            <span className="font-mono text-2xl font-bold text-white tabular-nums">
                                {diagnostics.mainCount}
                            </span>
                            <span className="text-xs text-slate-500">cards</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden mt-3">
                            <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                    diagnostics.mainCount > 60
                                        ? 'bg-rose-400'
                                        : diagnostics.isMainLegal
                                        ? 'bg-primary'
                                        : 'bg-amber-400/80'
                                }`}
                                style={{
                                    width: `${Math.min(100, (diagnostics.mainCount / 40) * 100)}%`,
                                }}
                            />
                        </div>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-4 h-full">
                        <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Extra & Side
                            </span>
                            <Layers className="w-4 h-4 text-slate-500" />
                        </div>
                        <div className="grid grid-cols-2 gap-3 mt-1">
                            <div>
                                <div className="font-mono text-xl font-bold tabular-nums">
                                    <span
                                        className={
                                            diagnostics.extraCount > 15
                                                ? 'text-rose-400'
                                                : 'text-white'
                                        }
                                    >
                                        {diagnostics.extraCount}
                                    </span>
                                    <span className="text-xs text-slate-500"> / 15</span>
                                </div>
                                <span className="text-[11px] text-slate-500">Extra Deck</span>
                            </div>
                            <div className="border-l border-white/[0.07] pl-3">
                                <div className="font-mono text-xl font-bold tabular-nums">
                                    <span
                                        className={
                                            diagnostics.sideCount > 15
                                                ? 'text-rose-400'
                                                : 'text-white'
                                        }
                                    >
                                        {diagnostics.sideCount}
                                    </span>
                                    <span className="text-xs text-slate-500"> / 15</span>
                                </div>
                                <span className="text-[11px] text-slate-500">Side Deck</span>
                            </div>
                        </div>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-4 h-full">
                        <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Main Type Ratio
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                {diagnostics.typedTotal} resolved
                            </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                            <span className="flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-[#D48545]" />
                                {diagnostics.monsters}M
                            </span>
                            <span className="flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-[#1D9B7F]" />
                                {diagnostics.spells}S
                            </span>
                            <span className="flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-[#BC5A84]" />
                                {diagnostics.traps}T
                            </span>
                        </div>
                        <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden mt-3 flex">
                            {diagnostics.typedTotal > 0 && (
                                <>
                                    <div
                                        className="h-full bg-[#D48545] transition-all duration-300"
                                        style={{
                                            width: `${
                                                (diagnostics.monsters / diagnostics.typedTotal) *
                                                100
                                            }%`,
                                        }}
                                    />
                                    <div
                                        className="h-full bg-[#1D9B7F] transition-all duration-300"
                                        style={{
                                            width: `${
                                                (diagnostics.spells / diagnostics.typedTotal) * 100
                                            }%`,
                                        }}
                                    />
                                    <div
                                        className="h-full bg-[#BC5A84] transition-all duration-300"
                                        style={{
                                            width: `${
                                                (diagnostics.traps / diagnostics.typedTotal) * 100
                                            }%`,
                                        }}
                                    />
                                </>
                            )}
                        </div>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-4 h-full">
                        <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                Legality Check
                            </span>
                            {diagnostics.totalCount === 0 ? (
                                <ShieldCheck className="w-4 h-4 text-slate-500" />
                            ) : diagnostics.warnings.length === 0 ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            ) : (
                                <AlertTriangle className="w-4 h-4 text-amber-400" />
                            )}
                        </div>
                        {diagnostics.totalCount === 0 ? (
                            <p className="text-xs text-slate-500 mt-1">
                                Paste or type cards to run live checks.
                            </p>
                        ) : diagnostics.warnings.length === 0 ? (
                            <div>
                                <div className="text-sm font-semibold text-emerald-400">
                                    Tournament Ready
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                                    {diagnostics.totalCount} total cards validated
                                </p>
                            </div>
                        ) : (
                            <div>
                                <div className="text-sm font-semibold text-amber-300">
                                    {diagnostics.warnings[0]}
                                </div>
                                {diagnostics.warnings.length > 1 && (
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        +{diagnostics.warnings.length - 1} more notice
                                    </p>
                                )}
                            </div>
                        )}
                    </InteractiveSurface>
                </StaggerItem>
            </StaggerContainer>

            {/* Row 2: Unified Obsidian Split Deck Studio */}
            <section className="surface-panel rounded-2xl overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-white/[0.06] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex-1 max-w-md">
                        <label className="sr-only" htmlFor="deck-name-input">
                            Deck Name
                        </label>
                        <input
                            id="deck-name-input"
                            type="text"
                            value={deckName}
                            onChange={(e) => setDeckName(e.target.value)}
                            placeholder="Deck Name (e.g. Radiant Typhoon — Regional)"
                            className="w-full bg-black/35 border border-white/[0.09] focus:border-primary/60 rounded-xl px-4 py-2.5 text-sm font-medium text-white placeholder:text-slate-500 outline-none transition-colors"
                        />
                    </div>

                    {/* Animated Main / Extra / Side Tabs */}
                    <div className="flex items-center p-1 rounded-xl bg-black/40 border border-white/[0.07] self-start lg:self-auto">
                        {tabs.map((tab) => {
                            const active = activeTab === tab.id
                            const overMax = tab.max !== undefined && tab.count > tab.max
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => {
                                        setActiveTab(tab.id)
                                        setSuggestions([])
                                    }}
                                    className={`relative px-3.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${
                                        active
                                            ? 'text-background-dark font-semibold'
                                            : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId={`builder-section-tab-${mode}`}
                                            transition={SPRING_TACTILE}
                                            className="absolute inset-0 rounded-lg bg-primary"
                                        />
                                    )}
                                    <span className="relative z-10">{tab.label}</span>
                                    <span
                                        className={`relative z-10 font-mono text-[10px] px-1.5 py-0.5 rounded tabular-nums ${
                                            active
                                                ? 'bg-black/20 text-background-dark'
                                                : overMax
                                                ? 'bg-rose-500/20 text-rose-400'
                                                : 'bg-white/[0.07] text-slate-300'
                                        }`}
                                    >
                                        {tab.count}
                                    </span>
                                </button>
                            )
                        })}
                    </div>
                </div>

                {/* Split Editor + Live Visual Preview */}
                <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.06]">
                    {/* Left 5 cols: Monospace List Editor + Autocomplete */}
                    <div className="lg:col-span-5 flex flex-col relative bg-black/20">
                        <div className="px-4 py-2.5 border-b border-white/[0.05] flex items-center justify-between text-[11px] font-mono text-slate-500">
                            <span>TEXT EDITOR · {activeTab}</span>
                            <span>Format: Card Name x1</span>
                        </div>

                        <div className="relative flex-1">
                            <textarea
                                className="w-full h-[460px] bg-transparent p-4 sm:p-5 font-mono text-[13px] leading-relaxed text-slate-100 placeholder:text-slate-600 outline-none resize-none custom-scrollbar"
                                placeholder={`Type or paste ${activeTab.toLowerCase()} cards, one per line...\n\nExample:\nAsh Blossom & Joyous Spring x3\nInfinite Impermanence x3`}
                                value={deckLists[activeTab]}
                                onChange={(e) =>
                                    setDeckLists((prev) => ({
                                        ...prev,
                                        [activeTab]: e.target.value,
                                    }))
                                }
                                onPaste={(e) => {
                                    const pasted = e.clipboardData.getData('text')
                                    if (!pasted || !pasted.includes('\n')) return
                                    e.preventDefault()
                                    const target = e.currentTarget
                                    const before = deckLists[activeTab].substring(
                                        0,
                                        target.selectionStart
                                    )
                                    const after = deckLists[activeTab].substring(
                                        target.selectionEnd
                                    )
                                    const merged = consolidateListText(`${before}\n${pasted}\n${after}`)
                                    setDeckLists((prev) => ({
                                        ...prev,
                                        [activeTab]: merged,
                                    }))
                                }}
                                onFocus={() => setEditorFocused(true)}
                                onBlur={() => setTimeout(() => setEditorFocused(false), 180)}
                                onKeyDown={handleKeyDown}
                                onKeyUp={handleCursorActivity}
                                onClick={handleCursorActivity}
                                onSelect={handleCursorActivity}
                            />

                            <AnimatePresence>
                                {suggestions.length > 0 && !suppressedLine && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 8 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: 6 }}
                                        transition={{ duration: 0.16, ease: EASE_OUT }}
                                        className="absolute bottom-3 left-3 right-3 z-40 bg-[#12121b]/95 backdrop-blur-xl border border-primary/30 rounded-xl shadow-2xl shadow-black/80 overflow-hidden"
                                    >
                                        <div className="px-3 py-1.5 border-b border-white/[0.06] flex items-center justify-between text-[10px] font-mono text-slate-400">
                                            <span className="text-primary">Card Suggestions</span>
                                            <span>↑↓ navigate · Tab to insert (x1)</span>
                                        </div>
                                        <div className="max-h-52 overflow-y-auto p-1.5 space-y-0.5 custom-scrollbar">
                                            {suggestions.map((card, idx) => (
                                                <button
                                                    key={card.id}
                                                    type="button"
                                                    onClick={() =>
                                                        selectSuggestion(idx, activeTab)
                                                    }
                                                    className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                                                        idx === activeSuggestionIdx
                                                            ? 'bg-primary/15 border border-primary/30'
                                                            : 'border border-transparent hover:bg-white/[0.05]'
                                                    }`}
                                                >
                                                    <img
                                                        src={card.image_url_small}
                                                        alt=""
                                                        className="w-6 h-9 object-cover rounded-sm shrink-0"
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-xs font-medium text-white truncate">
                                                            {card.name}
                                                        </p>
                                                        <p className="text-[10px] text-slate-500 truncate">
                                                            {card.type}
                                                        </p>
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>

                    {/* Right 7 cols: Live Visual Card Grid */}
                    <div className="lg:col-span-7 flex flex-col bg-black/35">
                        <div className="px-4 py-2.5 border-b border-white/[0.05] flex items-center justify-between text-[11px] font-mono text-slate-500">
                            <span>LIVE VISUAL PREVIEW</span>
                            <span className="tabular-nums">
                                {activeEntries.length} unique ·{' '}
                                {getSectionCount(deckLists[activeTab])} copies
                            </span>
                        </div>

                        <div className="h-[460px] overflow-y-auto p-4 custom-scrollbar">
                            {activeEntries.length > 0 ? (
                                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                                    {activeEntries.flatMap((entry) => {
                                        const meta = cardMetadata[entry.name.toLowerCase()]
                                        const imageUrl = meta?.image_url_small || meta?.image_url
                                        const isOverLimit = entry.qty > 3

                                        return Array.from({ length: entry.qty }, (_, copyIdx) => (
                                            <div
                                                key={`${entry.lineIndex}-${copyIdx}`}
                                                onClick={() => openCardDetail(entry.name)}
                                                className={`relative aspect-[2.5/3.6] group rounded-md overflow-hidden border transition-all cursor-pointer ${
                                                    isOverLimit
                                                        ? 'border-rose-500/70 ring-1 ring-rose-500/40'
                                                        : 'border-white/[0.1] hover:border-primary/60'
                                                }`}
                                            >
                                                {imageUrl ? (
                                                    <img
                                                        src={imageUrl}
                                                        alt={entry.name}
                                                        className="w-full h-full object-cover"
                                                        loading="lazy"
                                                    />
                                                ) : (
                                                    <div className="w-full h-full bg-surface-dark flex items-center justify-center p-1.5 text-center">
                                                        <span className="text-[9px] font-mono text-slate-500 leading-tight line-clamp-3">
                                                            {entry.name}
                                                        </span>
                                                    </div>
                                                )}

                                                <div className="absolute inset-0 bg-black/75 hidden md:flex flex-col items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity p-1">
                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                updateQuantity(
                                                                    activeTab,
                                                                    entry.lineIndex,
                                                                    entry.qty + 1
                                                                )
                                                            }}
                                                            title="Add copy"
                                                            className="w-5 h-5 rounded bg-primary/25 hover:bg-primary text-primary hover:text-background-dark flex items-center justify-center transition-colors cursor-pointer"
                                                        >
                                                            <Plus className="w-3 h-3" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                updateQuantity(
                                                                    activeTab,
                                                                    entry.lineIndex,
                                                                    entry.qty - 1
                                                                )
                                                            }}
                                                            title="Remove copy"
                                                            className="w-5 h-5 rounded bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                                                        >
                                                            <Minus className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            removeCard(activeTab, entry.lineIndex)
                                                        }}
                                                        title="Remove all copies"
                                                        className="w-5 h-5 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))
                                    })}
                                </div>
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center text-center px-6">
                                    <div className="w-11 h-11 rounded-2xl bg-white/[0.03] border border-white/[0.07] flex items-center justify-center mb-3">
                                        <Layers className="w-5 h-5 text-slate-600" />
                                    </div>
                                    <p className="text-sm font-medium text-slate-400">
                                        No cards in {activeTab.toLowerCase()} deck yet
                                    </p>
                                    <p className="text-xs text-slate-600 mt-1 max-w-xs">
                                        Start typing on the left to autocomplete cards or paste a
                                        full deck list.
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* Card Detail Modal */}
            <AnimatePresence>
                {selectedCard && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                            onClick={() => setSelectedCard(null)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="surface-panel-gold rounded-2xl max-w-2xl w-full overflow-hidden relative z-10"
                        >
                            <div className="flex flex-col sm:flex-row">
                                <div className="w-full sm:w-[230px] shrink-0 bg-black/40 p-4 flex items-center justify-center">
                                    <img
                                        src={selectedCard.image_url || selectedCard.image_url_small}
                                        alt={selectedCard.name}
                                        className="w-44 sm:w-full h-auto rounded-lg shadow-2xl"
                                    />
                                </div>
                                <div className="flex-1 p-6 flex flex-col gap-3 max-h-[75vh] overflow-y-auto custom-scrollbar">
                                    <div className="flex justify-between items-start gap-3">
                                        <h2 className="text-lg font-bold text-white leading-snug">
                                            {selectedCard.name}
                                        </h2>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedCard(null)}
                                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5">
                                        {selectedCard.type && (
                                            <span className="px-2 py-0.5 rounded-md bg-primary/12 border border-primary/25 font-mono text-[10px] text-primary">
                                                {selectedCard.type}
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
                                        selectedCard.type?.toLowerCase().includes('spell') ||
                                        selectedCard.type?.toLowerCase().includes('trap')
                                    ) &&
                                        (selectedCard.atk !== undefined ||
                                            selectedCard.def !== undefined) && (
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

                                    <div className="border-t border-white/[0.07] pt-3">
                                        <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                                            {selectedCard.desc || 'No description available.'}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </main>
    )
}
