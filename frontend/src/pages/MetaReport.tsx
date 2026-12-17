import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
    Activity,
    BarChart3,
    Calendar,
    Crown,
    Layers,
    Pencil,
    Plus,
    Search,
    Settings2,
    Trash2,
    Trophy,
    User,
    UserPlus,
    Users,
    X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import {
    InteractiveMetaDonut,
    MetaActivityHeatmap,
    type DonutDatum,
} from '../components/meta/MetaCharts'
import {
    EASE_OUT,
    InteractiveSurface,
    SPRING_TACTILE,
    StaggerContainer,
    StaggerItem,
} from '../components/motion/MotionPrimitives'

interface TournamentResult {
    playerName: string
    top: string
    archetype: string
}

interface Tournament {
    id: string
    name: string
    category?: 'Advance' | 'Edison' | 'Genesis'
    date: string
    isoDate?: string
    results: TournamentResult[]
}

type ViewType = 'Format' | 'Tournament' | 'Month'
type CategoryType = 'Advance' | 'Edison' | 'Genesis'

// Cohesive obsidian-compatible chart palette anchored in SolemnStats gold
const CHART_PALETTE = [
    '#d4af37', // Primary Gold
    '#e59a3c', // Warm Amber
    '#34d399', // Emerald
    '#38bdf8', // Sky
    '#a78bfa', // Soft Violet
    '#525266', // Slate (Other)
]

const ArchetypeAvatar = ({
    names,
    metadata,
    size = 'size-8',
    className = '',
}: {
    names: string[]
    metadata: Record<string, any>
    size?: string
    className?: string
}) => {
    const getUrl = (name: string) => {
        const id = metadata[name.trim().toLowerCase()]?.id
        if (id) return `https://images.ygoprodeck.com/images/cards_cropped/${id}.jpg`
        return undefined
    }

    const Placeholder = ({ name }: { name: string }) => (
        <div className="w-full h-full bg-white/[0.06] flex items-center justify-center">
            <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">
                {name.trim().charAt(0) || '?'}
            </span>
        </div>
    )

    if (!names || names.length === 0) {
        return (
            <div
                className={`${size} rounded-lg bg-white/[0.04] flex items-center justify-center border border-white/[0.08] shrink-0 ${className}`}
            >
                <BarChart3 className="w-3.5 h-3.5 text-slate-500" />
            </div>
        )
    }

    if (names.length === 1) {
        const url = getUrl(names[0])
        return (
            <div
                className={`${size} rounded-lg border border-white/[0.12] overflow-hidden bg-surface-dark shrink-0 ${className}`}
            >
                {url ? (
                    <img
                        src={url}
                        className="w-full h-full object-cover"
                        alt={names[0]}
                        onError={(e) => {
                            ;(e.target as HTMLImageElement).style.display = 'none'
                        }}
                    />
                ) : (
                    <Placeholder name={names[0]} />
                )}
            </div>
        )
    }

    const url1 = getUrl(names[0])
    const url2 = getUrl(names[1])

    return (
        <div
            className={`${size} rounded-lg border border-white/[0.12] overflow-hidden flex bg-surface-dark shrink-0 ${className}`}
        >
            <div className="w-1/2 h-full border-r border-white/15 relative overflow-hidden">
                {url1 ? (
                    <img
                        src={url1}
                        className="absolute h-full w-[200%] max-w-none object-cover left-[-50%]"
                        alt={names[0]}
                        onError={(e) => {
                            ;(e.target as HTMLImageElement).style.display = 'none'
                        }}
                    />
                ) : (
                    <Placeholder name={names[0]} />
                )}
            </div>
            <div className="w-1/2 h-full relative overflow-hidden">
                {url2 ? (
                    <img
                        src={url2}
                        className="absolute h-full w-[200%] max-w-none object-cover left-[-50%]"
                        alt={names[1]}
                        onError={(e) => {
                            ;(e.target as HTMLImageElement).style.display = 'none'
                        }}
                    />
                ) : (
                    <Placeholder name={names[1]} />
                )}
            </div>
        </div>
    )
}

export default function MetaReport() {
    const { session, isAdmin } = useAuth()
    const { showToast } = useToast()

    const isAuthorized = isAdmin

    const [viewType, setViewType] = useState<ViewType>('Format')
    const [selectedCategory, setSelectedCategory] = useState<CategoryType>('Advance')
    const [selectedTournamentId, setSelectedTournamentId] = useState<string>('')
    const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth())
    const [registrySearch, setRegistrySearch] = useState<string>('')
    const [hoveredArchetype, setHoveredArchetype] = useState<string | null>(null)

    const [showModal, setShowModal] = useState(false)
    const [isEditing, setIsEditing] = useState(false)
    const [loading, setLoading] = useState(true)

    const [tournaments, setTournaments] = useState<Tournament[]>([])
    const [archetypeConfigs, setArchetypeConfigs] = useState<Record<string, string[]>>({})
    const [savedPlayers, setSavedPlayers] = useState<string[]>([
        'YusukeH',
        'Dkayed',
        'JoshM',
        'Jesse Kotton',
        'Joshua Schmidt',
    ])
    const [savedDecks, setSavedDecks] = useState<string[]>([
        'Snake-Eye',
        'Voiceless Voice',
        'Labrynth',
        'Tenpai Dragon',
        'Branded Despia',
        'Kashtira',
        'Runick',
        'Fire King',
    ])

    // Config Modal State
    const [showConfigModal, setShowConfigModal] = useState(false)
    const [activeConfigArchetype, setActiveConfigArchetype] = useState<string>('')
    const [configCardNames, setConfigCardNames] = useState<string>('')
    const [cardSuggestions, setCardSuggestions] = useState<any[]>([])
    const [showSuggestions, setShowSuggestions] = useState(false)
    const [cardMetadata, setCardMetadata] = useState<Record<string, any>>({})
    const [playerConfigs, setPlayerConfigs] = useState<Record<string, string[]>>({})
    const [showPlayerConfigModal, setShowPlayerConfigModal] = useState(false)
    const [activeConfigPlayer, setActiveConfigPlayer] = useState<string>('')
    const [playerCardNames, setPlayerCardNames] = useState<string>('')

    const months = [
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December',
    ]

    const initialNewTournament: Tournament = {
        id: '',
        name: '',
        category: 'Advance',
        date: new Date().toISOString().split('T')[0],
        results: [{ playerName: '', top: 'Winner', archetype: '' }],
    }

    const [newTournament, setNewTournament] = useState<Tournament>(initialNewTournament)

    useEffect(() => {
        fetchTournaments()
        fetchArchetypeConfigs()
        fetchPlayerConfigs()
    }, [])

    const fetchTournaments = async () => {
        try {
            const res = await fetch('/api/tournaments')
            const data = await res.json()
            if (Array.isArray(data)) {
                setTournaments(data)
                const playersSet = new Set(savedPlayers)
                const decksSet = new Set(savedDecks)
                data.forEach((t: Tournament) => {
                    t.results.forEach((r) => {
                        if (r.playerName) playersSet.add(r.playerName.trim())
                        if (r.archetype) decksSet.add(r.archetype.trim())
                    })
                })
                setSavedPlayers(Array.from(playersSet))
                setSavedDecks(Array.from(decksSet))
            }
        } catch (err) {
            console.error('Failed to fetch tournaments:', err)
        } finally {
            setLoading(false)
        }
    }

    const fetchMetadata = async (names: string[]) => {
        try {
            const res = await fetch('/api/cards', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ names }),
            })
            const data = await res.json()
            setCardMetadata((prev) => ({ ...prev, ...data }))
        } catch (err) {
            console.error('Failed to fetch metadata:', err)
        }
    }

    const fetchArchetypeConfigs = async () => {
        try {
            const res = await fetch('/api/archetypes')
            const data = await res.json()
            if (Array.isArray(data)) {
                const configMap: Record<string, string[]> = {}
                const allCardNames = new Set<string>()
                data.forEach((c: any) => {
                    const cleanedCards = (c.card_names || []).map((n: string) => n.trim())
                    configMap[c.name] = cleanedCards
                    configMap[c.name.trim()] = cleanedCards
                    cleanedCards.forEach((name: string) => {
                        if (name) allCardNames.add(name)
                    })
                })
                setArchetypeConfigs(configMap)
                if (allCardNames.size > 0) fetchMetadata(Array.from(allCardNames))
            }
        } catch (err) {
            console.error('Failed to fetch configs:', err)
        }
    }

    const fetchPlayerConfigs = async () => {
        try {
            const res = await fetch('/api/players')
            const data = await res.json()
            if (Array.isArray(data)) {
                const configMap: Record<string, string[]> = {}
                const allCardNames = new Set<string>()
                data.forEach((p: any) => {
                    const cleanedCards = (p.card_names || []).map((n: string) => n.trim())
                    configMap[p.name] = cleanedCards
                    configMap[p.name.trim()] = cleanedCards
                    cleanedCards.forEach((name: string) => {
                        if (name) allCardNames.add(name)
                    })
                })
                setPlayerConfigs(configMap)
                if (allCardNames.size > 0) fetchMetadata(Array.from(allCardNames))
            }
        } catch (err) {
            console.error('Failed to fetch player configs:', err)
        }
    }

    const categoryTournaments = useMemo(
        () => tournaments.filter((t) => (t.category || 'Advance') === selectedCategory),
        [tournaments, selectedCategory]
    )

    useEffect(() => {
        if (
            categoryTournaments.length > 0 &&
            (!selectedTournamentId || !categoryTournaments.find((t) => t.id === selectedTournamentId))
        ) {
            setSelectedTournamentId(categoryTournaments[0].id)
        }
    }, [categoryTournaments, selectedTournamentId])

    // Card Search Autocomplete for Archetype Config Modal
    useEffect(() => {
        const parts = configCardNames.split(',')
        const lastPart = parts[parts.length - 1]?.trim() || ''
        if (lastPart.length < 3) {
            setCardSuggestions([])
            setShowSuggestions(false)
            return
        }
        const timer = setTimeout(async () => {
            try {
                const res = await fetch(`/api/cards?q=${encodeURIComponent(lastPart)}`)
                const data = await res.json()
                if (Array.isArray(data)) {
                    setCardSuggestions(data.slice(0, 5))
                    setShowSuggestions(true)
                }
            } catch (err) {
                console.error('Card search failed:', err)
                setShowSuggestions(false)
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [configCardNames])

    const selectSuggestion = (card: any) => {
        const parts = configCardNames.split(',').map((s) => s.trim())
        parts.pop()
        parts.push(card.name)
        const newValue = parts.join(', ')
        setConfigCardNames(newValue + (parts.length < 2 ? ', ' : ''))
        setCardMetadata((prev) => ({
            ...prev,
            [card.name.toLowerCase()]: card,
        }))
        setShowSuggestions(false)
        setCardSuggestions([])
    }

    const filteredTournaments = useMemo(() => {
        if (viewType === 'Tournament' && selectedTournamentId) {
            return categoryTournaments.filter((t) => t.id === selectedTournamentId)
        }
        if (viewType === 'Month') {
            return categoryTournaments.filter((t) => {
                if (t.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(t.isoDate)) {
                    return parseInt(t.isoDate.split('-')[1], 10) - 1 === selectedMonth
                }
                const d = new Date(t.date)
                return d.getMonth() === selectedMonth
            })
        }
        return categoryTournaments
    }, [categoryTournaments, viewType, selectedTournamentId, selectedMonth])

    // Computed Analytics & KPIs
    const analytics = useMemo(() => {
        const archetypeCounts: Record<string, number> = {}
        const playerStats: Record<string, { tops: number; wins: number }> = {}
        let totalEntries = 0

        filteredTournaments.forEach((t) => {
            t.results.forEach((r) => {
                const arch = r.archetype?.trim()
                const player = r.playerName?.trim()
                if (arch) {
                    archetypeCounts[arch] = (archetypeCounts[arch] || 0) + 1
                    totalEntries++
                }
                if (player) {
                    if (!playerStats[player]) playerStats[player] = { tops: 0, wins: 0 }
                    playerStats[player].tops += 1
                    if (r.top === 'Winner') playerStats[player].wins += 1
                }
            })
        })

        const sortedDecks = Object.entries(archetypeCounts)
            .map(([name, count]) => ({
                name,
                count,
                percentage: totalEntries > 0 ? (count / totalEntries) * 100 : 0,
            }))
            .sort((a, b) => b.count - a.count)

        const getDeckImages = (archName: string): string[] => {
            const cardNames = archetypeConfigs[archName] || archetypeConfigs[archName.trim()] || []
            return cardNames
                .slice(0, 2)
                .map((cName) => {
                    const id = cardMetadata[cName.trim().toLowerCase()]?.id
                    return id ? `https://images.ygoprodeck.com/images/cards_cropped/${id}.jpg` : ''
                })
                .filter(Boolean)
        }

        let chartData: DonutDatum[] = []
        if (sortedDecks.length <= 5) {
            chartData = sortedDecks.map((d, idx) => ({
                ...d,
                hex: CHART_PALETTE[idx % (CHART_PALETTE.length - 1)],
                images: getDeckImages(d.name),
            }))
        } else {
            const top5 = sortedDecks.slice(0, 5).map((d, idx) => ({
                ...d,
                hex: CHART_PALETTE[idx],
                images: getDeckImages(d.name),
            }))
            const otherCount = sortedDecks.slice(5).reduce((acc, c) => acc + c.count, 0)
            chartData = [
                ...top5,
                {
                    name: 'Other',
                    count: otherCount,
                    percentage: totalEntries > 0 ? (otherCount / totalEntries) * 100 : 0,
                    hex: CHART_PALETTE[5],
                    images: getDeckImages('Other'),
                },
            ]
        }

        const topRankers = Object.entries(playerStats)
            .map(([name, stat]) => ({ name, tops: stat.tops, wins: stat.wins }))
            .sort((a, b) => b.tops - a.tops || b.wins - a.wins)
            .slice(0, 5)

        const top3Share = sortedDecks
            .slice(0, 3)
            .reduce((acc, item) => acc + item.percentage, 0)

        return {
            totalEntries,
            uniqueArchetypes: sortedDecks.length,
            uniquePlayers: Object.keys(playerStats).length,
            leadingDeck: sortedDecks[0] || null,
            top3Share,
            chartData,
            topRankers,
        }
    }, [filteredTournaments, archetypeConfigs, cardMetadata])

    // Flattened & searchable registry rows
    const registryRows = useMemo(() => {
        const q = registrySearch.trim().toLowerCase()
        const rows: Array<{ tournament: Tournament; result: TournamentResult; key: string }> = []
        filteredTournaments.forEach((tournament) => {
            tournament.results.forEach((result, rIdx) => {
                if (
                    !q ||
                    tournament.name.toLowerCase().includes(q) ||
                    result.playerName.toLowerCase().includes(q) ||
                    result.archetype.toLowerCase().includes(q) ||
                    result.top.toLowerCase().includes(q)
                ) {
                    rows.push({ tournament, result, key: `${tournament.id}-${rIdx}` })
                }
            })
        })
        return rows
    }, [filteredTournaments, registrySearch])

    const getArchetypeCards = (name: string) =>
        archetypeConfigs[name] || archetypeConfigs[name.trim()] || []

    const getPlayerCards = (name: string) =>
        playerConfigs[name] || playerConfigs[name.trim()] || []

    // Admin Form & Modal Actions
    const addPlayerRow = () => {
        const currentCount = newTournament.results.length
        let nextTop = 'Top 8'
        if (currentCount === 0) nextTop = 'Winner'
        else if (currentCount === 1) nextTop = 'Finalist'
        else if (currentCount < 4) nextTop = 'Top 4'
        setNewTournament({
            ...newTournament,
            results: [...newTournament.results, { playerName: '', top: nextTop, archetype: '' }],
        })
    }

    const handlePlayerChange = (
        index: number,
        field: keyof TournamentResult,
        value: string
    ) => {
        const updatedResults = [...newTournament.results]
        updatedResults[index] = { ...updatedResults[index], [field]: value }
        setNewTournament({ ...newTournament, results: updatedResults })
    }

    const handleEditClick = (tournament: Tournament) => {
        if (!isAuthorized) return
        let inputDate = tournament.isoDate
        if (!inputDate) {
            const d = new Date(tournament.date)
            const yyyy = d.getFullYear()
            const mm = String(d.getMonth() + 1).padStart(2, '0')
            const dd = String(d.getDate()).padStart(2, '0')
            inputDate = `${yyyy}-${mm}-${dd}`
        }
        setNewTournament({
            ...tournament,
            date: inputDate,
        })
        setIsEditing(true)
        setShowModal(true)
    }

    const openConfigModal = (archetype: string) => {
        if (!isAuthorized) return
        setActiveConfigArchetype(archetype)
        setConfigCardNames(getArchetypeCards(archetype).join(', '))
        setShowConfigModal(true)
    }

    const saveArchetypeConfig = async () => {
        if (!isAuthorized || !session?.access_token) {
            showToast('Admin role required', 'error')
            return
        }
        if (!activeConfigArchetype) return
        const cardNames = configCardNames
            .split(',')
            .map((s) => s.trim())
            .filter((s) => s !== '')
        try {
            const res = await fetch('/api/archetypes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ name: activeConfigArchetype, card_names: cardNames }),
            })
            if (res.ok) {
                setShowConfigModal(false)
                fetchArchetypeConfigs()
                showToast(`Updated visuals for ${activeConfigArchetype}`, 'success')
            } else {
                const err = await res.json().catch(() => ({}))
                showToast(err.error || 'Failed to save configuration', 'error')
            }
        } catch (err) {
            console.error('Save failed:', err)
            showToast('Network error while saving configuration', 'error')
        }
    }

    const openPlayerConfigModal = (playerName: string) => {
        if (!isAuthorized) return
        setActiveConfigPlayer(playerName)
        setPlayerCardNames(getPlayerCards(playerName).join(', '))
        setShowPlayerConfigModal(true)
    }

    const savePlayerConfig = async () => {
        if (!isAuthorized || !session?.access_token) {
            showToast('Admin role required', 'error')
            return
        }
        if (!activeConfigPlayer) return
        const cardNames = playerCardNames
            .split(',')
            .map((s) => s.trim())
            .filter((s) => s !== '')
        try {
            const res = await fetch('/api/players', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ name: activeConfigPlayer, card_names: cardNames }),
            })
            if (res.ok) {
                setShowPlayerConfigModal(false)
                fetchPlayerConfigs()
                showToast(`Updated avatar for ${activeConfigPlayer}`, 'success')
            } else {
                const err = await res.json().catch(() => ({}))
                showToast(err.error || 'Failed to save player configuration', 'error')
            }
        } catch (err) {
            console.error('Save player config failed:', err)
            showToast('Network error while saving player configuration', 'error')
        }
    }

    const deleteTournament = async (id: string) => {
        if (!isAuthorized || !session?.access_token) {
            showToast('Admin role required', 'error')
            return
        }
        if (!confirm('Are you sure you want to delete this tournament?')) return
        try {
            const res = await fetch(`/api/tournaments?id=${encodeURIComponent(id)}`, {
                method: 'DELETE',
                headers: {
                    Authorization: `Bearer ${session.access_token}`,
                },
            })
            if (res.ok) {
                fetchTournaments()
                showToast('Tournament deleted', 'info')
            } else {
                const err = await res.json().catch(() => ({}))
                showToast(err.error || 'Failed to delete tournament', 'error')
            }
        } catch (err) {
            console.error('Delete failed:', err)
            showToast('Failed to delete tournament', 'error')
        }
    }

    const submitTournament = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!isAuthorized || !session?.access_token) {
            showToast('Admin role required', 'error')
            return
        }
        try {
            const res = await fetch('/api/tournaments', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify(newTournament),
            })
            if (res.ok) {
                setShowModal(false)
                setIsEditing(false)
                setNewTournament(initialNewTournament)
                fetchTournaments()
                showToast(
                    isEditing ? 'Tournament updated' : 'Tournament submitted to registry',
                    'success'
                )
            } else {
                const err = await res.json().catch(() => ({}))
                showToast(err.error || 'Failed to save tournament', 'error')
            }
        } catch (err) {
            console.error('Submission failed:', err)
            showToast('Network error submitting tournament', 'error')
        }
    }

    const standingBadgeClass = (top: string) => {
        if (top === 'Winner') {
            return 'bg-primary/15 text-primary border-primary/35'
        }
        if (top === 'Finalist') {
            return 'bg-amber-400/10 text-amber-300 border-amber-400/25'
        }
        if (top === 'Top 4') {
            return 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
        }
        return 'bg-white/[0.05] text-slate-300 border-white/[0.1]'
    }

    return (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* ============================================================
                HEADER + UNIFIED SEGMENTED CONTROLS
               ============================================================ */}
            <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-5 pb-5 border-b border-white/[0.06]">
                <div>
                    <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-primary/90 mb-2">
                        <span className="h-px w-5 bg-primary/70" />
                        <span>Format Intelligence</span>
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white leading-tight">
                        Meta Report
                    </h1>
                    <p className="text-sm text-slate-400 mt-1.5 max-w-xl">
                        Live archetype breakdown, top-cut concentration, and tournament records
                        across competitive formats.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Format Category Pills */}
                    <div className="flex items-center p-1 rounded-xl bg-surface-dark border border-white/[0.08]">
                        {(['Advance', 'Edison', 'Genesis'] as CategoryType[]).map((cat) => (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => setSelectedCategory(cat)}
                                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                                    selectedCategory === cat
                                        ? 'text-background-dark font-semibold'
                                        : 'text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                {selectedCategory === cat && (
                                    <motion.span
                                        layoutId="meta-category-pill"
                                        transition={SPRING_TACTILE}
                                        className="absolute inset-0 rounded-lg bg-primary"
                                    />
                                )}
                                <span className="relative z-10">{cat}</span>
                            </button>
                        ))}
                    </div>

                    {/* Scope View Pills */}
                    <div className="flex items-center p-1 rounded-xl bg-surface-dark border border-white/[0.08]">
                        {(['Format', 'Tournament', 'Month'] as ViewType[]).map((type) => (
                            <button
                                key={type}
                                type="button"
                                onClick={() => setViewType(type)}
                                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                                    viewType === type
                                        ? 'text-white'
                                        : 'text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                {viewType === type && (
                                    <motion.span
                                        layoutId="meta-view-pill"
                                        transition={SPRING_TACTILE}
                                        className="absolute inset-0 rounded-lg bg-white/[0.1] border border-white/[0.08]"
                                    />
                                )}
                                <span className="relative z-10">{type}</span>
                            </button>
                        ))}
                    </div>

                    {isAuthorized && (
                        <button
                            type="button"
                            onClick={() => {
                                setIsEditing(false)
                                setNewTournament(initialNewTournament)
                                setShowModal(true)
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors shadow-[0_8px_24px_-8px_rgba(212,175,55,0.45)] cursor-pointer"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Submit Tournament</span>
                        </button>
                    )}
                </div>
            </header>

            {/* Sub-filter bar when Tournament or Month scope is active */}
            {(viewType === 'Tournament' || viewType === 'Month') && (
                <div className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-xl bg-surface-dark/80 border border-white/[0.07]">
                    <Calendar className="w-4 h-4 text-primary shrink-0" />
                    <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                        {viewType === 'Tournament' ? 'Selected Event:' : 'Selected Month:'}
                    </span>

                    {viewType === 'Tournament' && (
                        <select
                            value={selectedTournamentId}
                            onChange={(e) => setSelectedTournamentId(e.target.value)}
                            className="bg-black/40 border border-white/[0.1] rounded-lg px-3 py-1.5 text-xs font-medium text-white outline-none focus:border-primary/60"
                        >
                            {categoryTournaments.length > 0 ? (
                                categoryTournaments.map((t) => (
                                    <option key={t.id} value={t.id} className="bg-[#12121a]">
                                        {t.name} · {new Date(t.date).toLocaleDateString()}
                                    </option>
                                ))
                            ) : (
                                <option className="bg-[#12121a]">No events in {selectedCategory}</option>
                            )}
                        </select>
                    )}

                    {viewType === 'Month' && (
                        <select
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                            className="bg-black/40 border border-white/[0.1] rounded-lg px-3 py-1.5 text-xs font-medium text-white outline-none focus:border-primary/60"
                        >
                            {months.map((m, idx) => (
                                <option key={m} value={idx} className="bg-[#12121a]">
                                    {m}
                                </option>
                            ))}
                        </select>
                    )}
                </div>
            )}

            {/* ============================================================
                ROW 1: 4 DARK BENTO KPI CARDS (Reel 2 Inspired)
               ============================================================ */}
            <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-5 h-full">
                        <div className="flex items-center justify-between mb-3">
                            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                                Top-Cut Entries
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                                <BarChart3 className="w-4 h-4 text-primary" />
                            </div>
                        </div>
                        <div className="font-mono text-3xl font-bold text-white tabular-nums">
                            {analytics.totalEntries}
                        </div>
                        <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                            Across {filteredTournaments.length}{' '}
                            {filteredTournaments.length === 1 ? 'tournament' : 'tournaments'}
                        </p>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel-gold rounded-2xl p-5 h-full">
                        <div className="flex items-center justify-between mb-3">
                            <span className="font-mono text-[11px] uppercase tracking-wider text-primary/90">
                                Leading Engine
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
                                <Crown className="w-4 h-4 text-primary" />
                            </div>
                        </div>
                        {analytics.leadingDeck ? (
                            <div className="flex items-center gap-3">
                                <ArchetypeAvatar
                                    names={getArchetypeCards(analytics.leadingDeck.name)}
                                    metadata={cardMetadata}
                                    size="size-10"
                                />
                                <div className="min-w-0">
                                    <div className="text-base font-bold text-white truncate">
                                        {analytics.leadingDeck.name}
                                    </div>
                                    <div className="font-mono text-xs text-primary font-semibold tabular-nums mt-0.5">
                                        {analytics.leadingDeck.percentage.toFixed(1)}% share ·{' '}
                                        {analytics.leadingDeck.count} tops
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="text-sm text-slate-500 font-mono">No data yet</div>
                        )}
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-5 h-full">
                        <div className="flex items-center justify-between mb-3">
                            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                                Meta Diversity
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
                                <Layers className="w-4 h-4 text-slate-300" />
                            </div>
                        </div>
                        <div className="flex items-baseline gap-2">
                            <span className="font-mono text-3xl font-bold text-white tabular-nums">
                                {analytics.uniqueArchetypes}
                            </span>
                            <span className="text-xs text-slate-400">engines</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                            Top 3 hold {analytics.top3Share.toFixed(1)}% of cuts
                        </p>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-5 h-full">
                        <div className="flex items-center justify-between mb-3">
                            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                                Active Competitors
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
                                <Users className="w-4 h-4 text-slate-300" />
                            </div>
                        </div>
                        <div className="font-mono text-3xl font-bold text-white tabular-nums">
                            {analytics.uniquePlayers}
                        </div>
                        <p className="text-xs text-slate-500 mt-1.5 truncate">
                            {analytics.topRankers[0]
                                ? `Leader: ${analytics.topRankers[0].name} (${analytics.topRankers[0].tops} tops)`
                                : 'No players recorded'}
                        </p>
                    </InteractiveSurface>
                </StaggerItem>
            </StaggerContainer>

            {/* ============================================================
                ROW 2: MAIN BENTO ANALYTICS GRID (8 cols Chart + 4 cols Side)
               ============================================================ */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left 8 cols: Interactive Artwork Donut + Archetype Breakdown */}
                <section className="lg:col-span-8 surface-panel rounded-2xl p-6 flex flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-white/[0.06]">
                        <div>
                            <h2 className="text-lg font-bold text-white tracking-tight">
                                Meta Distribution
                            </h2>
                            <p className="text-xs text-slate-500 mt-0.5">
                                {selectedCategory} ·{' '}
                                {viewType === 'Format'
                                    ? 'All Events'
                                    : viewType === 'Month'
                                    ? months[selectedMonth]
                                    : categoryTournaments.find((t) => t.id === selectedTournamentId)
                                          ?.name || 'Single Event'}
                            </p>
                        </div>
                        <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-slate-400">
                            Hover slice or row to inspect
                        </span>
                    </div>

                    {analytics.chartData.length > 0 ? (
                        <div className="flex-1 flex items-center">
                            <div className="w-full grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-center">
                                <div className="md:col-span-6 flex items-center justify-center">
                                    <InteractiveMetaDonut
                                        data={analytics.chartData}
                                        totalEntries={analytics.totalEntries}
                                        hoveredName={hoveredArchetype}
                                        onHover={setHoveredArchetype}
                                    />
                                </div>

                                <div className="md:col-span-6 space-y-2.5">
                                {analytics.chartData.map((item) => {
                                    const isHovered = hoveredArchetype === item.name
                                    const isDimmed =
                                        hoveredArchetype !== null && !isHovered

                                    return (
                                        <div
                                            key={item.name}
                                            onMouseEnter={() => setHoveredArchetype(item.name)}
                                            onMouseLeave={() => setHoveredArchetype(null)}
                                            className={`group p-3 rounded-xl border transition-all duration-150 ${
                                                isHovered
                                                    ? 'bg-white/[0.06] border-primary/35'
                                                    : 'bg-black/25 border-white/[0.05] hover:border-white/[0.1]'
                                            } ${isDimmed ? 'opacity-50' : 'opacity-100'}`}
                                        >
                                            <div className="flex items-center justify-between gap-3 mb-2">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <ArchetypeAvatar
                                                        names={getArchetypeCards(item.name)}
                                                        metadata={cardMetadata}
                                                        size="size-8"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                className="w-2 h-2 rounded-full shrink-0"
                                                                style={{
                                                                    backgroundColor: item.hex,
                                                                }}
                                                            />
                                                            <span
                                                                onClick={() =>
                                                                    isAuthorized &&
                                                                    item.name !== 'Other' &&
                                                                    openConfigModal(item.name)
                                                                }
                                                                className={`text-sm font-semibold text-white truncate ${
                                                                    isAuthorized &&
                                                                    item.name !== 'Other'
                                                                        ? 'cursor-pointer hover:text-primary transition-colors'
                                                                        : ''
                                                                }`}
                                                            >
                                                                {item.name}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-2.5 shrink-0">
                                                    {isAuthorized && item.name !== 'Other' && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openConfigModal(item.name)
                                                            }
                                                            title="Configure archetype cards"
                                                            className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-500 hover:text-primary hover:bg-white/[0.06] transition-all cursor-pointer"
                                                        >
                                                            <Settings2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                                        {item.count}
                                                    </span>
                                                    <span className="font-mono text-xs font-semibold text-white tabular-nums w-12 text-right">
                                                        {item.percentage.toFixed(1)}%
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="h-1.5 rounded-full bg-white/[0.05] overflow-hidden">
                                                <motion.div
                                                    initial={{ width: 0 }}
                                                    animate={{ width: `${item.percentage}%` }}
                                                    transition={{ duration: 0.45, ease: EASE_OUT }}
                                                    className="h-full rounded-full"
                                                    style={{ backgroundColor: item.hex }}
                                                />
                                            </div>
                                        </div>
                                    )
                                })}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="py-16 text-center">
                            <p className="font-mono text-xs uppercase tracking-widest text-slate-500">
                                {loading ? 'Loading meta records...' : 'No entries match this filter'}
                            </p>
                        </div>
                    )}
                </section>

                {/* Right 4 cols: Top Rankers + Activity Heatmap */}
                <div className="lg:col-span-4 flex flex-col gap-5">
                    {/* Top Rankers Card */}
                    <section className="surface-panel rounded-2xl p-5 flex-1">
                        <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.06]">
                            <div className="flex items-center gap-2">
                                <Trophy className="w-4 h-4 text-primary" />
                                <h2 className="text-sm font-bold text-white tracking-tight">
                                    Top Rankers
                                </h2>
                            </div>
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                By Tops
                            </span>
                        </div>

                        <div className="space-y-2">
                            {analytics.topRankers.length > 0 ? (
                                analytics.topRankers.map((ranker, idx) => (
                                    <div
                                        key={ranker.name}
                                        onClick={() =>
                                            isAuthorized && openPlayerConfigModal(ranker.name)
                                        }
                                        className={`flex items-center justify-between gap-3 p-2.5 rounded-xl bg-black/25 border border-white/[0.05] hover:border-primary/30 transition-colors ${
                                            isAuthorized ? 'cursor-pointer' : ''
                                        }`}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span
                                                className={`font-mono text-xs font-bold w-6 text-center shrink-0 ${
                                                    idx === 0
                                                        ? 'text-primary'
                                                        : idx === 1
                                                        ? 'text-slate-300'
                                                        : idx === 2
                                                        ? 'text-amber-500'
                                                        : 'text-slate-500'
                                                }`}
                                            >
                                                #{idx + 1}
                                            </span>
                                            <ArchetypeAvatar
                                                names={getPlayerCards(ranker.name)}
                                                metadata={cardMetadata}
                                                size="size-8"
                                            />
                                            <div className="min-w-0">
                                                <p className="text-xs font-semibold text-white truncate">
                                                    {ranker.name}
                                                </p>
                                                <p className="font-mono text-[10px] text-slate-500">
                                                    {ranker.wins > 0
                                                        ? `${ranker.wins} ${
                                                              ranker.wins === 1 ? 'win' : 'wins'
                                                          }`
                                                        : 'Top Cut'}
                                                </p>
                                            </div>
                                        </div>

                                        <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary tabular-nums shrink-0">
                                            {ranker.tops} {ranker.tops === 1 ? 'top' : 'tops'}
                                        </span>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs font-mono text-slate-500 text-center py-6">
                                    Waiting for leaderboard data...
                                </p>
                            )}
                        </div>
                    </section>

                    {/* Tournament Activity Heatmap Card (Reel 2 Inspired) */}
                    <section className="surface-panel rounded-2xl p-5">
                        <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.06]">
                            <div className="flex items-center gap-2">
                                <Activity className="w-4 h-4 text-primary" />
                                <h2 className="text-sm font-bold text-white tracking-tight">
                                    Event Cadence
                                </h2>
                            </div>
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                                10-Week Grid
                            </span>
                        </div>
                        <MetaActivityHeatmap tournaments={categoryTournaments} />
                    </section>
                </div>
            </div>

            {/* ============================================================
                ROW 3: SEARCHABLE TOURNAMENT REGISTRY TABLE
               ============================================================ */}
            <section className="surface-panel rounded-2xl overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <h2 className="text-lg font-bold text-white tracking-tight">
                                Tournament Registry
                            </h2>
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 font-mono text-[10px] text-emerald-400">
                                <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                        loading ? 'bg-primary animate-pulse' : 'bg-emerald-400'
                                    }`}
                                />
                                {loading ? 'Syncing' : `${registryRows.length} records`}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Complete log of recorded top-cut finishes in {selectedCategory}
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <div className="relative flex-1 sm:w-64">
                            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={registrySearch}
                                onChange={(e) => setRegistrySearch(e.target.value)}
                                placeholder="Filter event, player, deck..."
                                className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/35 border border-white/[0.08] focus:border-primary/50 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
                            />
                        </div>
                        {isAuthorized && (
                            <button
                                type="button"
                                onClick={() => {
                                    setIsEditing(false)
                                    setNewTournament(initialNewTournament)
                                    setShowModal(true)
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-primary/15 text-slate-200 hover:text-primary border border-white/[0.08] hover:border-primary/30 text-xs font-medium transition-colors cursor-pointer shrink-0"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Add Event</span>
                            </button>
                        )}
                    </div>
                </div>

                <div className="overflow-x-auto overflow-y-auto max-h-[540px] custom-scrollbar">
                    <table className="w-full text-left text-sm border-collapse">
                        <thead className="bg-[#0d0d13]/95 sticky top-0 z-10 backdrop-blur-sm border-b border-white/[0.06]">
                            <tr className="text-slate-500 font-mono uppercase tracking-wider text-[10px]">
                                <th className="px-5 py-3.5 font-medium">Event</th>
                                <th className="px-5 py-3.5 font-medium">Date</th>
                                <th className="px-5 py-3.5 font-medium">Player</th>
                                <th className="px-5 py-3.5 font-medium">Archetype</th>
                                <th className="px-5 py-3.5 font-medium">Standing</th>
                                {isAuthorized && (
                                    <th className="px-5 py-3.5 font-medium text-right">Actions</th>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.04]">
                            {!loading && registryRows.length > 0 ? (
                                registryRows.map(({ tournament, result, key }) => (
                                    <tr
                                        key={key}
                                        className="hover:bg-white/[0.025] transition-colors group"
                                    >
                                        <td className="px-5 py-3.5 font-medium text-slate-200">
                                            {tournament.name}
                                        </td>
                                        <td className="px-5 py-3.5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                                            {tournament.date}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <div
                                                onClick={() =>
                                                    isAuthorized &&
                                                    openPlayerConfigModal(result.playerName)
                                                }
                                                className={`flex items-center gap-2.5 ${
                                                    isAuthorized
                                                        ? 'cursor-pointer group/player'
                                                        : ''
                                                }`}
                                            >
                                                <ArchetypeAvatar
                                                    names={getPlayerCards(result.playerName)}
                                                    metadata={cardMetadata}
                                                    size="size-7"
                                                />
                                                <span
                                                    className={`text-xs font-medium text-slate-200 ${
                                                        isAuthorized
                                                            ? 'group-hover/player:text-primary transition-colors'
                                                            : ''
                                                    }`}
                                                >
                                                    {result.playerName}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <div className="flex items-center gap-2">
                                                <ArchetypeAvatar
                                                    names={getArchetypeCards(result.archetype)}
                                                    metadata={cardMetadata}
                                                    size="size-6"
                                                />
                                                <span className="text-xs text-slate-300">
                                                    {result.archetype}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <span
                                                className={`inline-flex px-2.5 py-0.5 rounded-md border font-mono text-[10px] font-semibold uppercase tracking-wider ${standingBadgeClass(
                                                    result.top
                                                )}`}
                                            >
                                                {result.top}
                                            </span>
                                        </td>
                                        {isAuthorized && (
                                            <td className="px-5 py-3.5 text-right">
                                                <div className="inline-flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleEditClick(tournament)}
                                                        title="Edit Tournament"
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                                    >
                                                        <Pencil className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            deleteTournament(tournament.id)
                                                        }
                                                        title="Delete Tournament"
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ))
                            ) : !loading ? (
                                <tr>
                                    <td
                                        colSpan={isAuthorized ? 6 : 5}
                                        className="px-6 py-16 text-center font-mono text-xs text-slate-500"
                                    >
                                        No tournament records match the active filters.
                                    </td>
                                </tr>
                            ) : (
                                <tr>
                                    <td
                                        colSpan={isAuthorized ? 6 : 5}
                                        className="px-6 py-16 text-center"
                                    >
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                            <span className="font-mono text-xs text-slate-500">
                                                Loading records...
                                            </span>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* ============================================================
                MODAL 1: SUBMIT / EDIT TOURNAMENT
               ============================================================ */}
            <AnimatePresence>
                {isAuthorized && showModal && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                            onClick={() => {
                                setShowModal(false)
                                setIsEditing(false)
                            }}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.22, ease: EASE_OUT }}
                            className="surface-panel-gold w-full max-w-2xl rounded-2xl overflow-hidden relative z-10"
                        >
                            <div className="px-6 py-5 border-b border-white/[0.07] flex justify-between items-center">
                                <div>
                                    <h2 className="text-lg font-bold text-white">
                                        {isEditing ? 'Edit Tournament' : 'Submit Tournament'}
                                    </h2>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        {isEditing
                                            ? 'Update recorded placements'
                                            : 'Log top-cut results to the meta registry'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowModal(false)
                                        setIsEditing(false)
                                    }}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form
                                onSubmit={submitTournament}
                                className="p-6 space-y-6 max-h-[76vh] overflow-y-auto custom-scrollbar"
                            >
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                            Event Name
                                        </label>
                                        <input
                                            required
                                            type="text"
                                            value={newTournament.name}
                                            onChange={(e) =>
                                                setNewTournament({
                                                    ...newTournament,
                                                    name: e.target.value,
                                                })
                                            }
                                            placeholder="e.g. Regional Championship"
                                            className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-slate-600"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                            Format
                                        </label>
                                        <select
                                            value={newTournament.category}
                                            onChange={(e) =>
                                                setNewTournament({
                                                    ...newTournament,
                                                    category: e.target.value as CategoryType,
                                                })
                                            }
                                            className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors cursor-pointer"
                                        >
                                            <option className="bg-[#12121a]" value="Advance">
                                                Advance
                                            </option>
                                            <option className="bg-[#12121a]" value="Edison">
                                                Edison
                                            </option>
                                            <option className="bg-[#12121a]" value="Genesis">
                                                Genesis
                                            </option>
                                        </select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                            Date
                                        </label>
                                        <input
                                            required
                                            type="date"
                                            value={newTournament.date}
                                            onChange={(e) =>
                                                setNewTournament({
                                                    ...newTournament,
                                                    date: e.target.value,
                                                })
                                            }
                                            className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors [color-scheme:dark]"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <h3 className="text-xs font-semibold text-white">
                                                Standings
                                            </h3>
                                            <p className="text-[11px] text-slate-500">
                                                Add player placements for this tournament
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={addPlayerRow}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/12 hover:bg-primary/20 text-primary border border-primary/25 text-xs font-medium transition-colors cursor-pointer"
                                        >
                                            <UserPlus className="w-3.5 h-3.5" />
                                            Add Row
                                        </button>
                                    </div>

                                    <datalist id="player-list">
                                        {savedPlayers.map((p) => (
                                            <option key={p} value={p} />
                                        ))}
                                    </datalist>
                                    <datalist id="deck-list">
                                        {savedDecks.map((d) => (
                                            <option key={d} value={d} />
                                        ))}
                                    </datalist>

                                    <div className="space-y-2.5">
                                        {newTournament.results.map((result, idx) => (
                                            <div
                                                key={idx}
                                                className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3.5 bg-black/30 rounded-xl border border-white/[0.07] items-end"
                                            >
                                                <div className="md:col-span-1 font-mono text-xs text-slate-500 pb-2">
                                                    #{idx + 1}
                                                </div>
                                                <div className="md:col-span-4 space-y-1">
                                                    <span className="font-mono text-[10px] uppercase text-slate-500 block">
                                                        Player
                                                    </span>
                                                    <input
                                                        required
                                                        list="player-list"
                                                        type="text"
                                                        value={result.playerName}
                                                        onChange={(e) =>
                                                            handlePlayerChange(
                                                                idx,
                                                                'playerName',
                                                                e.target.value
                                                            )
                                                        }
                                                        placeholder="Player name"
                                                        className="w-full bg-black/40 border border-white/[0.08] focus:border-primary/60 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
                                                    />
                                                </div>
                                                <div className="md:col-span-3 space-y-1">
                                                    <span className="font-mono text-[10px] uppercase text-slate-500 block">
                                                        Placement
                                                    </span>
                                                    <select
                                                        value={result.top}
                                                        onChange={(e) =>
                                                            handlePlayerChange(
                                                                idx,
                                                                'top',
                                                                e.target.value
                                                            )
                                                        }
                                                        className="w-full bg-black/40 border border-white/[0.08] focus:border-primary/60 rounded-lg px-3 py-1.5 text-xs text-white outline-none cursor-pointer"
                                                    >
                                                        <option className="bg-[#12121a]">Winner</option>
                                                        <option className="bg-[#12121a]">Finalist</option>
                                                        <option className="bg-[#12121a]">Top 4</option>
                                                        <option className="bg-[#12121a]">Top 8</option>
                                                        <option className="bg-[#12121a]">Top 16</option>
                                                    </select>
                                                </div>
                                                <div className="md:col-span-3 space-y-1">
                                                    <span className="font-mono text-[10px] uppercase text-slate-500 block">
                                                        Archetype
                                                    </span>
                                                    <input
                                                        required
                                                        list="deck-list"
                                                        type="text"
                                                        value={result.archetype}
                                                        onChange={(e) =>
                                                            handlePlayerChange(
                                                                idx,
                                                                'archetype',
                                                                e.target.value
                                                            )
                                                        }
                                                        placeholder="Archetype"
                                                        className="w-full bg-black/40 border border-white/[0.08] focus:border-primary/60 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
                                                    />
                                                </div>
                                                <div className="md:col-span-1 flex justify-end pb-1">
                                                    {newTournament.results.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const results =
                                                                    newTournament.results.filter(
                                                                        (_, i) => i !== idx
                                                                    )
                                                                setNewTournament({
                                                                    ...newTournament,
                                                                    results,
                                                                })
                                                            }}
                                                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="pt-4 border-t border-white/[0.07] flex justify-end gap-3">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowModal(false)
                                            setIsEditing(false)
                                        }}
                                        className="px-4 py-2.5 rounded-xl border border-white/[0.1] text-xs font-medium text-slate-300 hover:bg-white/[0.05] transition-colors cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-bright text-background-dark text-xs font-semibold transition-colors cursor-pointer"
                                    >
                                        {isEditing ? 'Save Changes' : 'Submit Event'}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* ============================================================
                MODAL 2: ARCHETYPE CARD ART CONFIGURATION
               ============================================================ */}
            <AnimatePresence>
                {isAuthorized && showConfigModal && (
                    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                            onClick={() => setShowConfigModal(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="surface-panel-gold w-full max-w-md rounded-2xl overflow-hidden relative z-10"
                        >
                            <div className="px-6 py-4 border-b border-white/[0.07] flex justify-between items-center">
                                <h2 className="text-base font-bold text-white">
                                    Archetype Visuals
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => setShowConfigModal(false)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="p-6 space-y-5">
                                <div className="text-center space-y-3">
                                    <div className="flex justify-center gap-3">
                                        {configCardNames
                                            .split(',')
                                            .map((s) => s.trim())
                                            .filter((s) => s !== '')
                                            .slice(0, 2)
                                            .map((cardName, idx) => (
                                                <div key={idx} className="relative">
                                                    <div className="size-18 rounded-xl bg-black/40 border border-primary/40 overflow-hidden">
                                                        {cardMetadata[cardName.toLowerCase()]?.id && (
                                                            <img
                                                                src={`https://images.ygoprodeck.com/images/cards_cropped/${cardMetadata[cardName.toLowerCase()].id}.jpg`}
                                                                className="w-full h-full object-cover"
                                                                alt={cardName}
                                                            />
                                                        )}
                                                    </div>
                                                    <span className="absolute -bottom-1.5 -right-1.5 bg-primary text-background-dark size-5 rounded-full flex items-center justify-center font-mono text-[10px] font-bold">
                                                        {idx + 1}
                                                    </span>
                                                </div>
                                            ))}
                                        {configCardNames
                                            .split(',')
                                            .map((s) => s.trim())
                                            .filter((s) => s !== '').length === 0 && (
                                            <div className="size-18 rounded-xl bg-white/[0.03] flex items-center justify-center border border-dashed border-white/15">
                                                <Layers className="w-6 h-6 text-slate-500" />
                                            </div>
                                        )}
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-bold text-white">
                                            {activeConfigArchetype}
                                        </h3>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            Assign up to 2 signature cards
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-1.5 relative">
                                    <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                        Card Names (comma separated)
                                    </label>
                                    <input
                                        type="text"
                                        value={configCardNames}
                                        onChange={(e) => setConfigCardNames(e.target.value)}
                                        onBlur={() =>
                                            setTimeout(() => setShowSuggestions(false), 200)
                                        }
                                        placeholder="e.g. Snake-Eye Ash, Poplar"
                                        className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                                    />

                                    {showSuggestions && cardSuggestions.length > 0 && (
                                        <div className="absolute left-0 right-0 top-full mt-1.5 bg-[#12121a] border border-primary/30 rounded-xl overflow-hidden z-20 shadow-2xl">
                                            <div className="max-h-56 overflow-y-auto custom-scrollbar">
                                                {cardSuggestions.map((card) => (
                                                    <button
                                                        key={card.id}
                                                        type="button"
                                                        onClick={() => selectSuggestion(card)}
                                                        className="w-full flex items-center gap-3 p-2.5 hover:bg-primary/10 transition-colors text-left border-b border-white/[0.05] last:border-0 cursor-pointer"
                                                    >
                                                        <img
                                                            src={card.image_url_small}
                                                            alt=""
                                                            className="size-8 rounded object-cover border border-white/10"
                                                        />
                                                        <div className="min-w-0">
                                                            <p className="text-xs font-semibold text-white truncate">
                                                                {card.name}
                                                            </p>
                                                            <p className="text-[10px] text-slate-500">
                                                                {card.type}
                                                            </p>
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={saveArchetypeConfig}
                                    className="w-full py-3 rounded-xl bg-primary hover:bg-primary-bright text-background-dark text-xs font-semibold transition-colors cursor-pointer"
                                >
                                    Save Configuration
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* ============================================================
                MODAL 3: PLAYER AVATAR CARD CONFIGURATION
               ============================================================ */}
            <AnimatePresence>
                {isAuthorized && showPlayerConfigModal && (
                    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                            onClick={() => setShowPlayerConfigModal(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="surface-panel-gold w-full max-w-md rounded-2xl overflow-hidden relative z-10"
                        >
                            <div className="px-6 py-4 border-b border-white/[0.07] flex justify-between items-center">
                                <h2 className="text-base font-bold text-white">Player Avatar</h2>
                                <button
                                    type="button"
                                    onClick={() => setShowPlayerConfigModal(false)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="p-6 space-y-5">
                                <div className="text-center space-y-3">
                                    <div className="flex justify-center gap-3">
                                        {playerCardNames
                                            .split(',')
                                            .map((s) => s.trim())
                                            .filter((s) => s !== '')
                                            .slice(0, 2)
                                            .map((cardName, idx) => (
                                                <div key={idx} className="relative">
                                                    <div className="size-18 rounded-xl bg-black/40 border border-primary/40 overflow-hidden">
                                                        {cardMetadata[cardName.toLowerCase()]?.id && (
                                                            <img
                                                                src={`https://images.ygoprodeck.com/images/cards_cropped/${cardMetadata[cardName.toLowerCase()].id}.jpg`}
                                                                className="w-full h-full object-cover"
                                                                alt={cardName}
                                                            />
                                                        )}
                                                    </div>
                                                    <span className="absolute -bottom-1.5 -right-1.5 bg-primary text-background-dark size-5 rounded-full flex items-center justify-center font-mono text-[10px] font-bold">
                                                        {idx + 1}
                                                    </span>
                                                </div>
                                            ))}
                                        {playerCardNames
                                            .split(',')
                                            .map((s) => s.trim())
                                            .filter((s) => s !== '').length === 0 && (
                                            <div className="size-18 rounded-xl bg-white/[0.03] flex items-center justify-center border border-dashed border-white/15">
                                                <User className="w-6 h-6 text-slate-500" />
                                            </div>
                                        )}
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-bold text-white">
                                            {activeConfigPlayer}
                                        </h3>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            Assign representative card art for this player
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                        Card Names (comma separated)
                                    </label>
                                    <input
                                        type="text"
                                        value={playerCardNames}
                                        onChange={(e) => setPlayerCardNames(e.target.value)}
                                        placeholder="e.g. Blue-Eyes White Dragon, Dark Magician"
                                        className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                                    />
                                </div>

                                <button
                                    type="button"
                                    onClick={savePlayerConfig}
                                    className="w-full py-3 rounded-xl bg-primary hover:bg-primary-bright text-background-dark text-xs font-semibold transition-colors cursor-pointer"
                                >
                                    Save Player Avatar
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </main>
    )
}
