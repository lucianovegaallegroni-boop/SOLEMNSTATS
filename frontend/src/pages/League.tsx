import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
    Award,
    Calendar,
    ChevronRight,
    Crown,
    History as HistoryIcon,
    Medal,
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
import { API_BASE_URL } from '../config'
import {
    EASE_OUT,
    InteractiveSurface,
    SPRING_TACTILE,
    StaggerContainer,
    StaggerItem,
} from '../components/motion/MotionPrimitives'

interface LeagueItem {
    id: string
    name: string
    points_participation: number
    points_1st: number
    points_2nd: number
    points_3rd: number
    created_at: string
}

interface LeagueStanding {
    player_name: string
    total_points: number
    tournaments_played: number
    last_active: string
    league_id: string
}

interface Participant {
    playerName: string
    placement: string
    archetype?: string
    showInMeta?: boolean
    noPoints?: boolean
    points?: number
}

interface LeagueResult {
    id: string
    player_name: string
    placement: string
    archetype: string
    points: number
    show_in_meta: boolean
}

interface LeagueTournament {
    id: string
    name: string
    date: string
    league_id: string
    league_results: LeagueResult[]
}

function PlayerCardAvatar({
    names,
    metadata,
    size = 'size-8',
    className = '',
}: {
    names: string[]
    metadata: Record<string, any>
    size?: string
    className?: string
}) {
    const getUrl = (name: string) => {
        const id = metadata[name.trim().toLowerCase()]?.id
        return id ? `https://images.ygoprodeck.com/images/cards_cropped/${id}.jpg` : null
    }

    if (!names || names.length === 0) {
        return (
            <div
                className={`${size} ${className} rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center shrink-0`}
            >
                <User className="w-3.5 h-3.5 text-slate-500" />
            </div>
        )
    }

    if (names.length === 1) {
        const url = getUrl(names[0])
        return url ? (
            <img
                src={url}
                className={`${size} ${className} rounded-lg object-cover border border-white/[0.12] shrink-0`}
                alt={names[0]}
            />
        ) : (
            <div
                className={`${size} ${className} rounded-lg bg-white/[0.06] flex items-center justify-center border border-white/[0.08] font-mono text-[10px] font-bold text-slate-400 uppercase shrink-0`}
            >
                {names[0].trim().substring(0, 2)}
            </div>
        )
    }

    const url1 = getUrl(names[0])
    const url2 = getUrl(names[1])

    return (
        <div
            className={`${size} ${className} rounded-lg overflow-hidden flex border border-white/[0.12] relative shrink-0 bg-surface-dark`}
        >
            <div className="w-1/2 h-full border-r border-white/15 overflow-hidden">
                {url1 ? (
                    <img src={url1} className="w-full h-full object-cover" alt={names[0]} />
                ) : (
                    <div className="bg-white/[0.05] w-full h-full" />
                )}
            </div>
            <div className="w-1/2 h-full overflow-hidden">
                {url2 ? (
                    <img src={url2} className="w-full h-full object-cover" alt={names[1]} />
                ) : (
                    <div className="bg-white/[0.08] w-full h-full" />
                )}
            </div>
        </div>
    )
}

export default function League() {
    const { session, isAdmin } = useAuth()
    const { showToast } = useToast()
    const isAuthorized = isAdmin

    const [activeTab, setActiveTab] = useState<'leaderboard' | 'history'>('leaderboard')
    const [standings, setStandings] = useState<LeagueStanding[]>([])
    const [history, setHistory] = useState<LeagueTournament[]>([])
    const [leagues, setLeagues] = useState<LeagueItem[]>([])
    const [selectedLeagueId, setSelectedLeagueId] = useState<string>('')
    const [searchQuery, setSearchQuery] = useState('')
    const [loading, setLoading] = useState(true)

    const [showModal, setShowModal] = useState(false)
    const [showLeagueModal, setShowLeagueModal] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [expandedTournamentId, setExpandedTournamentId] = useState<string | null>(null)
    const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null)
    const [savedPlayers, setSavedPlayers] = useState<string[]>([])
    const [savedDecks, setSavedDecks] = useState<string[]>([])
    const [showAddPlayerModal, setShowAddPlayerModal] = useState(false)
    const [newPlayerName, setNewPlayerName] = useState('')
    const [addPlayerSubmitting, setAddPlayerSubmitting] = useState(false)

    // League Form State
    const [newLeagueName, setNewLeagueName] = useState('')
    const [pointsParticipation, setPointsParticipation] = useState(3)
    const [points1st, setPoints1st] = useState(9)
    const [points2nd, setPoints2nd] = useState(6)
    const [points3rd, setPoints3rd] = useState(3)

    // Player Config State
    const [playerConfigs, setPlayerConfigs] = useState<Record<string, string[]>>({})
    const [cardMetadata, setCardMetadata] = useState<Record<string, any>>({})
    const [showPlayerConfigModal, setShowPlayerConfigModal] = useState(false)
    const [activeConfigPlayer, setActiveConfigPlayer] = useState<string>('')
    const [playerCardNames, setPlayerCardNames] = useState<string>('')

    // Tournament Form State
    const [tournamentName, setTournamentName] = useState('')
    const [tournamentDate, setTournamentDate] = useState(
        new Date().toISOString().split('T')[0]
    )
    const [participants, setParticipants] = useState<Participant[]>([
        { playerName: '', placement: '1st', archetype: '', showInMeta: true, noPoints: false, points: 0 },
        { playerName: '', placement: '2nd', archetype: '', showInMeta: true, noPoints: false, points: 0 },
        { playerName: '', placement: '3rd', archetype: '', showInMeta: true, noPoints: false, points: 0 },
        { playerName: '', placement: '4th', archetype: '', showInMeta: true, noPoints: false, points: 0 },
    ])

    useEffect(() => {
        fetchLeagues()
    }, [])

    useEffect(() => {
        if (selectedLeagueId) {
            fetchData()
        }
    }, [activeTab, selectedLeagueId])

    const fetchData = async () => {
        setLoading(true)
        await Promise.all([
            fetchStandings(),
            fetchHistory(),
            fetchArchetypes(),
            fetchPlayerConfigs(),
        ])
        setLoading(false)
    }

    const fetchLeagues = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/league?view=leagues`)
            const data = await res.json()
            if (Array.isArray(data)) {
                setLeagues(data)
                if (data.length > 0 && !selectedLeagueId) {
                    setSelectedLeagueId(data[0].id)
                }
            }
        } catch (err) {
            console.error('Failed to fetch leagues:', err)
        }
    }

    const fetchMetadata = async (names: string[]) => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/cards`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ names }),
            })
            const data = await res.json()
            // Fix: /api/cards returns metadata dictionary directly (not nested under data.cards)
            const map = data?.cards && typeof data.cards === 'object' ? data.cards : data
            if (map && typeof map === 'object') {
                setCardMetadata((prev) => ({ ...prev, ...map }))
            }
        } catch (err) {
            console.error('Failed to fetch metadata:', err)
        }
    }

    const fetchPlayerConfigs = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/players`)
            const data = await res.json()
            if (Array.isArray(data)) {
                const configMap: Record<string, string[]> = {}
                const allCardNames = new Set<string>()
                data.forEach((p: any) => {
                    const cleaned = (p.card_names || []).map((n: string) => n.trim())
                    configMap[p.name] = cleaned
                    configMap[p.name.trim()] = cleaned
                    cleaned.forEach((name: string) => {
                        if (name) allCardNames.add(name)
                    })
                })
                setPlayerConfigs(configMap)
                setSavedPlayers((prev) =>
                    Array.from(new Set([...prev, ...data.map((p: any) => p.name)]))
                )
                if (allCardNames.size > 0) {
                    fetchMetadata(Array.from(allCardNames))
                }
            }
        } catch (err) {
            console.error('Failed to fetch player configs:', err)
        }
    }

    const fetchArchetypes = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/archetypes`)
            const data = await res.json()
            if (Array.isArray(data)) {
                setSavedDecks(data.map((a: any) => a.name))
            }
        } catch (err) {
            console.error('Failed to fetch archetypes:', err)
        }
    }

    const fetchStandings = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/league?league_id=${selectedLeagueId}`)
            const data = await res.json()
            if (Array.isArray(data)) {
                setStandings(data)
                setSavedPlayers((prev) =>
                    Array.from(new Set([...prev, ...data.map((p: any) => p.player_name)]))
                )
            }
        } catch (err) {
            console.error('Failed to fetch standings:', err)
        }
    }

    const fetchHistory = async () => {
        try {
            const res = await fetch(
                `${API_BASE_URL}/api/league?view=history&league_id=${selectedLeagueId}`
            )
            const data = await res.json()
            if (Array.isArray(data)) setHistory(data)
        } catch (err) {
            console.error('Failed to fetch history:', err)
        }
    }

    const activeLeague = useMemo(
        () => leagues.find((l) => l.id === selectedLeagueId) || null,
        [leagues, selectedLeagueId]
    )

    const metrics = useMemo(() => {
        const leader = standings[0] || null
        const maxPoints = leader ? Number(leader.total_points) || 1 : 1
        const avgPoints =
            standings.length > 0
                ? standings.reduce((acc, s) => acc + Number(s.total_points || 0), 0) /
                  standings.length
                : 0
        const latestEvent = history[0] || null
        return {
            leader,
            maxPoints,
            avgPoints,
            latestEvent,
            podium: standings.slice(0, 3),
        }
    }, [standings, history])

    const filteredStandings = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return standings.map((s, idx) => ({ ...s, rank: idx + 1 }))
        return standings
            .map((s, idx) => ({ ...s, rank: idx + 1 }))
            .filter((s) => s.player_name.toLowerCase().includes(q))
    }, [standings, searchQuery])

    const getPlayerCards = (name: string) =>
        playerConfigs[name] || playerConfigs[name.trim()] || []

    // Mutations
    const deleteTournament = async (id: string) => {
        if (!isAuthorized || !session?.access_token) {
            showToast('Admin role required', 'error')
            return
        }
        if (!confirm('Are you sure you want to delete this tournament and all its points?')) return
        try {
            const res = await fetch(`${API_BASE_URL}/api/league?id=${encodeURIComponent(id)}`, {
                method: 'DELETE',
                headers: {
                    Authorization: `Bearer ${session.access_token}`,
                },
            })
            if (res.ok) {
                fetchHistory()
                fetchStandings()
                showToast('Tournament removed from league', 'info')
            } else {
                const err = await res.json().catch(() => ({}))
                showToast(err.error || 'Failed to delete tournament', 'error')
            }
        } catch (err) {
            console.error('Delete failed:', err)
            showToast('Network error deleting tournament', 'error')
        }
    }

    const createLeague = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!isAuthorized || !session?.access_token) {
            showToast('Admin role required', 'error')
            return
        }
        setSubmitting(true)
        try {
            const res = await fetch(`${API_BASE_URL}/api/league?view=leagues`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({
                    name: newLeagueName,
                    points_participation: pointsParticipation,
                    points_1st: points1st,
                    points_2nd: points2nd,
                    points_3rd: points3rd,
                }),
            })

            if (res.ok) {
                const data = await res.json()
                setLeagues((prev) => [...prev, data])
                setSelectedLeagueId(data.id)
                setShowLeagueModal(false)
                setNewLeagueName('')
                showToast(`Created league "${data.name}"`, 'success')
            } else {
                const errData = await res.json().catch(() => ({}))
                showToast(errData.error || 'Failed to create league', 'error')
            }
        } catch (err) {
            console.error('League creation failed:', err)
            showToast('Network error creating league', 'error')
        } finally {
            setSubmitting(false)
        }
    }

    const handleAddPlayer = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!isAuthorized || !session?.access_token) {
            showToast('Admin role required', 'error')
            return
        }
        if (!newPlayerName.trim()) return
        setAddPlayerSubmitting(true)
        try {
            const res = await fetch(`${API_BASE_URL}/api/players`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ name: newPlayerName.trim() }),
            })
            if (res.ok) {
                const added = newPlayerName.trim()
                setShowAddPlayerModal(false)
                setNewPlayerName('')
                await fetchPlayerConfigs()
                showToast(`Registered player "${added}"`, 'success')
            } else {
                const err = await res.json().catch(() => ({}))
                showToast(err.error || 'Failed to add player', 'error')
            }
        } catch (err) {
            console.error('Add player failed:', err)
            showToast('Network error adding player', 'error')
        } finally {
            setAddPlayerSubmitting(false)
        }
    }

    const addParticipantRow = () => {
        setParticipants((prev) => [
            ...prev,
            {
                playerName: '',
                placement: 'Participant',
                archetype: '',
                showInMeta: false,
                noPoints: false,
                points: 0,
            },
        ])
    }

    const handleParticipantChange = (index: number, field: keyof Participant, value: any) => {
        const updated = [...participants]
        updated[index] = { ...updated[index], [field]: value }

        if (field === 'placement' && !updated[index].noPoints) {
            const league = leagues.find((l) => l.id === selectedLeagueId)
            if (league) {
                let pts = Number(league.points_participation) || 0
                const place = String(value || '').toLowerCase()
                if (place === '1st' || place === '1' || place === 'winner')
                    pts += Number(league.points_1st) || 0
                else if (place === '2nd' || place === '2' || place === 'finalist')
                    pts += Number(league.points_2nd) || 0
                else if (
                    place.includes('3rd') ||
                    place.includes('4th') ||
                    place === '3' ||
                    place === '4' ||
                    place.includes('top 4')
                )
                    pts += Number(league.points_3rd) || 0
                updated[index].points = pts
            }
        }
        setParticipants(updated)
    }

    const removeParticipant = (index: number) => {
        setParticipants((prev) => prev.filter((_, i) => i !== index))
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
            const res = await fetch(`${API_BASE_URL}/api/players`, {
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

    const openEditModal = (tournament: LeagueTournament) => {
        if (!isAuthorized) return
        setEditingTournamentId(tournament.id)
        setTournamentName(tournament.name)
        setTournamentDate(new Date(tournament.date).toISOString().split('T')[0])
        setSelectedLeagueId(tournament.league_id)

        const transformed: Participant[] = tournament.league_results.map((res) => ({
            playerName: res.player_name,
            placement: res.placement,
            archetype: res.archetype || '',
            points: res.points,
            showInMeta: res.show_in_meta,
            noPoints: false,
        }))

        while (transformed.length < 4) {
            transformed.push({
                playerName: '',
                placement: 'Participant',
                archetype: '',
                showInMeta: false,
                noPoints: false,
                points: 0,
            })
        }
        setParticipants(transformed)
        setShowModal(true)
    }

    const submitTournament = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!isAuthorized || !session?.access_token) {
            showToast('Admin role required', 'error')
            return
        }
        const validParticipants = participants.filter((p) => p.playerName.trim() !== '')
        if (validParticipants.length === 0) {
            showToast('Add at least one player', 'error')
            return
        }
        if (!selectedLeagueId) {
            showToast('Select a league first', 'error')
            return
        }

        setSubmitting(true)
        try {
            const method = editingTournamentId ? 'PUT' : 'POST'
            const res = await fetch(`${API_BASE_URL}/api/league`, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    ...(session?.access_token
                        ? { Authorization: `Bearer ${session.access_token}` }
                        : {}),
                },
                body: JSON.stringify({
                    id: editingTournamentId,
                    league_id: selectedLeagueId,
                    tournamentName,
                    date: tournamentDate,
                    participants: validParticipants,
                }),
            })

            if (res.ok) {
                setShowModal(false)
                setEditingTournamentId(null)
                setTournamentName('')
                setParticipants([
                    { playerName: '', placement: '1st', archetype: '', showInMeta: true, noPoints: false, points: 0 },
                    { playerName: '', placement: '2nd', archetype: '', showInMeta: true, noPoints: false, points: 0 },
                    { playerName: '', placement: '3rd', archetype: '', showInMeta: true, noPoints: false, points: 0 },
                    { playerName: '', placement: '4th', archetype: '', showInMeta: true, noPoints: false, points: 0 },
                ])
                await Promise.all([fetchStandings(), fetchHistory()])
                showToast(
                    editingTournamentId ? 'Tournament updated' : 'Tournament synced to league',
                    'success'
                )
            } else {
                const errData = await res.json().catch(() => ({}))
                showToast(errData.error || 'Failed to save tournament', 'error')
            }
        } catch (err) {
            console.error('Submission failed:', err)
            showToast('Network error submitting tournament', 'error')
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Header + Controls */}
            <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-5 pb-5 border-b border-white/[0.06]">
                <div>
                    <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-primary/90 mb-2">
                        <span className="h-px w-5 bg-primary/70" />
                        <span>Seasonal Circuit</span>
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white leading-tight">
                        Competitive League
                    </h1>
                    <p className="text-sm text-slate-400 mt-1.5">
                        Cumulative points leaderboard, podium finishes, and tournament logs.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Animated View Tabs */}
                    <div className="flex items-center p-1 rounded-xl bg-surface-dark border border-white/[0.08]">
                        {(
                            [
                                { id: 'leaderboard', label: 'Standings', icon: Trophy },
                                { id: 'history', label: 'History', icon: HistoryIcon },
                            ] as const
                        ).map((tab) => {
                            const Icon = tab.icon
                            const active = activeTab === tab.id
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`relative px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
                                        active
                                            ? 'text-background-dark font-semibold'
                                            : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="league-view-tab"
                                            transition={SPRING_TACTILE}
                                            className="absolute inset-0 rounded-lg bg-primary"
                                        />
                                    )}
                                    <Icon className="w-3.5 h-3.5 relative z-10" />
                                    <span className="relative z-10">{tab.label}</span>
                                </button>
                            )
                        })}
                    </div>

                    {/* Active Circuit Select */}
                    <select
                        value={selectedLeagueId}
                        onChange={(e) => setSelectedLeagueId(e.target.value)}
                        aria-label="Select league"
                        className="bg-surface-dark border border-white/[0.09] focus:border-primary/60 rounded-xl px-3.5 py-2 text-xs font-medium text-white outline-none cursor-pointer"
                    >
                        {leagues.map((l) => (
                            <option key={l.id} value={l.id} className="bg-[#12121a]">
                                {l.name}
                            </option>
                        ))}
                        {leagues.length === 0 && (
                            <option value="" className="bg-[#12121a]">
                                No leagues
                            </option>
                        )}
                    </select>

                    {isAuthorized && (
                        <>
                            <button
                                type="button"
                                onClick={() => setShowAddPlayerModal(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                            >
                                <UserPlus className="w-3.5 h-3.5 text-primary" />
                                <span>Player</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowLeagueModal(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                            >
                                <Settings2 className="w-3.5 h-3.5 text-slate-400" />
                                <span>New League</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingTournamentId(null)
                                    setTournamentName('')
                                    setTournamentDate(new Date().toISOString().split('T')[0])
                                    setParticipants([
                                        { playerName: '', placement: '1st', archetype: '', showInMeta: true, noPoints: false, points: 0 },
                                        { playerName: '', placement: '2nd', archetype: '', showInMeta: true, noPoints: false, points: 0 },
                                        { playerName: '', placement: '3rd', archetype: '', showInMeta: true, noPoints: false, points: 0 },
                                        { playerName: '', placement: '4th', archetype: '', showInMeta: true, noPoints: false, points: 0 },
                                    ])
                                    setShowModal(true)
                                }}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary-bright text-background-dark font-semibold text-xs transition-colors shadow-[0_8px_24px_-8px_rgba(212,175,55,0.45)] cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                <span>Register Tournament</span>
                            </button>
                        </>
                    )}
                </div>
            </header>

            {/* Row 1: 4 Dark Bento KPI Cards */}
            <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StaggerItem>
                    <InteractiveSurface className="surface-panel-gold rounded-2xl p-5 h-full">
                        <div className="flex items-center justify-between mb-3">
                            <span className="font-mono text-[11px] uppercase tracking-wider text-primary/90">
                                Circuit Leader
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
                                <Crown className="w-4 h-4 text-primary" />
                            </div>
                        </div>
                        {metrics.leader ? (
                            <div className="flex items-center gap-3">
                                <PlayerCardAvatar
                                    names={getPlayerCards(metrics.leader.player_name)}
                                    metadata={cardMetadata}
                                    size="size-10"
                                />
                                <div className="min-w-0">
                                    <div className="text-base font-bold text-white truncate">
                                        {metrics.leader.player_name}
                                    </div>
                                    <div className="font-mono text-xs text-primary font-semibold tabular-nums mt-0.5">
                                        {Number(metrics.leader.total_points).toFixed(2)} PTS ·{' '}
                                        {metrics.leader.tournaments_played} events
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="text-sm text-slate-500 font-mono">No rankings yet</div>
                        )}
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-5 h-full">
                        <div className="flex items-center justify-between mb-3">
                            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                                Competitors
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
                                <Users className="w-4 h-4 text-slate-300" />
                            </div>
                        </div>
                        <div className="font-mono text-3xl font-bold text-white tabular-nums">
                            {standings.length}
                        </div>
                        <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                            Avg {metrics.avgPoints.toFixed(1)} PTS per player
                        </p>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-5 h-full">
                        <div className="flex items-center justify-between mb-3">
                            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                                Events Logged
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
                                <Calendar className="w-4 h-4 text-slate-300" />
                            </div>
                        </div>
                        <div className="font-mono text-3xl font-bold text-white tabular-nums">
                            {history.length}
                        </div>
                        <p className="text-xs text-slate-500 mt-1.5 truncate">
                            {metrics.latestEvent
                                ? `Latest: ${new Date(metrics.latestEvent.date).toLocaleDateString()}`
                                : 'No events recorded'}
                        </p>
                    </InteractiveSurface>
                </StaggerItem>

                <StaggerItem>
                    <InteractiveSurface className="surface-panel rounded-2xl p-5 h-full">
                        <div className="flex items-center justify-between mb-3">
                            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                                Scoring System
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
                                <Award className="w-4 h-4 text-primary" />
                            </div>
                        </div>
                        {activeLeague ? (
                            <div className="grid grid-cols-4 gap-1.5 text-center">
                                {[
                                    { label: '1st', val: activeLeague.points_1st, hi: true },
                                    { label: '2nd', val: activeLeague.points_2nd },
                                    { label: '3rd', val: activeLeague.points_3rd },
                                    { label: 'Part', val: activeLeague.points_participation },
                                ].map((rule) => (
                                    <div
                                        key={rule.label}
                                        className="py-1.5 px-1 rounded-lg bg-black/30 border border-white/[0.06]"
                                    >
                                        <div
                                            className={`font-mono text-xs font-bold tabular-nums ${
                                                rule.hi ? 'text-primary' : 'text-white'
                                            }`}
                                        >
                                            +{rule.val}
                                        </div>
                                        <div className="font-mono text-[9px] text-slate-500 uppercase">
                                            {rule.label}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-slate-500 font-mono">Select a league</p>
                        )}
                    </InteractiveSurface>
                </StaggerItem>
            </StaggerContainer>

            {/* Main View: Standings vs History */}
            {activeTab === 'leaderboard' ? (
                <div className="space-y-5">
                    {/* Top 3 Podium Row */}
                    {!loading && metrics.podium.length >= 3 && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {metrics.podium.map((player, idx) => {
                                const rankAccent =
                                    idx === 0
                                        ? 'border-primary/40 bg-primary/[0.06]'
                                        : idx === 1
                                        ? 'border-slate-300/20 bg-white/[0.025]'
                                        : 'border-amber-600/30 bg-amber-500/[0.03]'
                                const medalColor =
                                    idx === 0
                                        ? 'text-primary'
                                        : idx === 1
                                        ? 'text-slate-300'
                                        : 'text-amber-500'

                                return (
                                    <InteractiveSurface
                                        key={player.player_name}
                                        onClick={() =>
                                            isAuthorized &&
                                            openPlayerConfigModal(player.player_name)
                                        }
                                        className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${rankAccent} ${
                                            isAuthorized ? 'cursor-pointer' : ''
                                        }`}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="relative">
                                                <PlayerCardAvatar
                                                    names={getPlayerCards(player.player_name)}
                                                    metadata={cardMetadata}
                                                    size="size-11"
                                                />
                                                <span
                                                    className={`absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-surface-dark border border-white/15 flex items-center justify-center font-mono text-[10px] font-bold ${medalColor}`}
                                                >
                                                    {idx + 1}
                                                </span>
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-white truncate">
                                                    {player.player_name}
                                                </p>
                                                <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                                                    {player.tournaments_played}{' '}
                                                    {player.tournaments_played === 1
                                                        ? 'event'
                                                        : 'events'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <div
                                                className={`font-mono text-base font-bold tabular-nums ${medalColor}`}
                                            >
                                                {Number(player.total_points).toFixed(2)}
                                            </div>
                                            <div className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
                                                PTS
                                            </div>
                                        </div>
                                    </InteractiveSurface>
                                )
                            })}
                        </div>
                    )}

                    {/* Full Standings Table */}
                    <section className="surface-panel rounded-2xl overflow-hidden">
                        <div className="p-5 sm:p-6 border-b border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <div className="flex items-center gap-2.5">
                                    <h2 className="text-lg font-bold text-white tracking-tight">
                                        {activeLeague?.name || 'Standings'}
                                    </h2>
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 font-mono text-[10px] text-emerald-400">
                                        <span
                                            className={`w-1.5 h-1.5 rounded-full ${
                                                loading
                                                    ? 'bg-primary animate-pulse'
                                                    : 'bg-emerald-400'
                                            }`}
                                        />
                                        {loading ? 'Syncing' : 'Live Ranking'}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {isAuthorized
                                        ? 'Click a player row to customize their signature card avatar'
                                        : 'Official seasonal points and event standings'}
                                </p>
                            </div>

                            <div className="relative sm:w-64">
                                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search competitor..."
                                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/35 border border-white/[0.08] focus:border-primary/50 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
                                />
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm border-collapse">
                                <thead className="bg-[#0d0d13]/95 border-b border-white/[0.06]">
                                    <tr className="text-slate-500 font-mono uppercase tracking-wider text-[10px]">
                                        <th className="px-5 py-3.5 w-16 text-center font-medium">
                                            Rank
                                        </th>
                                        <th className="px-5 py-3.5 font-medium">Competitor</th>
                                        <th className="px-5 py-3.5 text-center font-medium">
                                            Events
                                        </th>
                                        <th className="px-5 py-3.5 hidden sm:table-cell font-medium w-48">
                                            Progress
                                        </th>
                                        <th className="px-5 py-3.5 text-right font-medium">
                                            Total Points
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/[0.04]">
                                    {!loading && filteredStandings.length > 0 ? (
                                        filteredStandings.map((player) => {
                                            const pct = Math.min(
                                                100,
                                                (Number(player.total_points) / metrics.maxPoints) *
                                                    100
                                            )
                                            return (
                                                <tr
                                                    key={player.player_name}
                                                    className="hover:bg-white/[0.025] transition-colors group"
                                                >
                                                    <td className="px-5 py-3.5 text-center">
                                                        {player.rank <= 3 ? (
                                                            <span
                                                                className={`inline-flex items-center justify-center ${
                                                                    player.rank === 1
                                                                        ? 'text-primary'
                                                                        : player.rank === 2
                                                                        ? 'text-slate-300'
                                                                        : 'text-amber-500'
                                                                }`}
                                                            >
                                                                <Medal className="w-4 h-4" />
                                                            </span>
                                                        ) : (
                                                            <span className="font-mono text-xs text-slate-500 tabular-nums">
                                                                #{player.rank}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-3.5">
                                                        <div
                                                            onClick={() =>
                                                                isAuthorized &&
                                                                openPlayerConfigModal(
                                                                    player.player_name
                                                                )
                                                            }
                                                            className={`flex items-center gap-3 ${
                                                                isAuthorized
                                                                    ? 'cursor-pointer group/player'
                                                                    : ''
                                                            }`}
                                                        >
                                                            <PlayerCardAvatar
                                                                names={getPlayerCards(
                                                                    player.player_name
                                                                )}
                                                                metadata={cardMetadata}
                                                                size="size-8"
                                                            />
                                                            <span
                                                                className={`text-sm font-semibold text-slate-100 ${
                                                                    isAuthorized
                                                                        ? 'group-hover/player:text-primary transition-colors'
                                                                        : ''
                                                                }`}
                                                            >
                                                                {player.player_name}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-3.5 text-center font-mono text-xs text-slate-400 tabular-nums">
                                                        {player.tournaments_played}
                                                    </td>
                                                    <td className="px-5 py-3.5 hidden sm:table-cell">
                                                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full ${
                                                                    player.rank === 1
                                                                        ? 'bg-primary'
                                                                        : 'bg-primary/55'
                                                                }`}
                                                                style={{ width: `${pct}%` }}
                                                            />
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-3.5 text-right">
                                                        <span
                                                            className={`inline-flex px-2.5 py-1 rounded-lg border font-mono text-xs font-semibold tabular-nums ${
                                                                player.rank === 1
                                                                    ? 'bg-primary/15 text-primary border-primary/35'
                                                                    : 'bg-white/[0.04] text-slate-200 border-white/[0.08]'
                                                            }`}
                                                        >
                                                            {Number(player.total_points).toFixed(2)}{' '}
                                                            PTS
                                                        </span>
                                                    </td>
                                                </tr>
                                            )
                                        })
                                    ) : !loading ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-6 py-16 text-center font-mono text-xs text-slate-500"
                                            >
                                                No standings found.
                                            </td>
                                        </tr>
                                    ) : (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-16 text-center">
                                                <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            ) : (
                /* History Accordions */
                <div className="space-y-3">
                    {loading ? (
                        <div className="flex justify-center py-20">
                            <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                        </div>
                    ) : history.length > 0 ? (
                        history.map((tournament) => {
                            const isOpen = expandedTournamentId === tournament.id
                            return (
                                <div
                                    key={tournament.id}
                                    className="surface-panel rounded-2xl overflow-hidden"
                                >
                                    <div
                                        onClick={() =>
                                            setExpandedTournamentId(isOpen ? null : tournament.id)
                                        }
                                        className="p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer hover:bg-white/[0.025] transition-colors"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <ChevronRight
                                                className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                                                    isOpen ? 'rotate-90 text-primary' : ''
                                                }`}
                                            />
                                            <div className="min-w-0">
                                                <h3 className="text-base font-bold text-white truncate">
                                                    {tournament.name}
                                                </h3>
                                                <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                                                    {new Date(tournament.date).toLocaleDateString(
                                                        'en-US',
                                                        {
                                                            month: 'long',
                                                            day: 'numeric',
                                                            year: 'numeric',
                                                        }
                                                    )}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-3 shrink-0">
                                            <span className="px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 font-mono text-[11px] text-primary tabular-nums">
                                                {tournament.league_results?.length || 0} players
                                            </span>
                                            {isAuthorized && (
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            openEditModal(tournament)
                                                        }}
                                                        title="Edit tournament"
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                                    >
                                                        <Pencil className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            deleteTournament(tournament.id)
                                                        }}
                                                        title="Delete tournament"
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <AnimatePresence initial={false}>
                                        {isOpen && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: 'auto', opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                transition={{ duration: 0.22, ease: EASE_OUT }}
                                                className="overflow-hidden border-t border-white/[0.06] bg-black/25"
                                            >
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-left text-xs border-collapse">
                                                        <thead>
                                                            <tr className="text-slate-500 font-mono uppercase text-[10px] border-b border-white/[0.05]">
                                                                <th className="px-5 py-3 font-medium">
                                                                    Player
                                                                </th>
                                                                <th className="px-5 py-3 font-medium">
                                                                    Placement
                                                                </th>
                                                                <th className="px-5 py-3 font-medium">
                                                                    Archetype
                                                                </th>
                                                                <th className="px-5 py-3 text-right font-medium">
                                                                    Points
                                                                </th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-white/[0.04]">
                                                            {[...(tournament.league_results || [])]
                                                                .sort((a, b) => b.points - a.points)
                                                                .map((res) => (
                                                                    <tr
                                                                        key={res.id}
                                                                        className="hover:bg-white/[0.025]"
                                                                    >
                                                                        <td className="px-5 py-3">
                                                                            <div
                                                                                onClick={() =>
                                                                                    isAuthorized &&
                                                                                    openPlayerConfigModal(
                                                                                        res.player_name
                                                                                    )
                                                                                }
                                                                                className={`flex items-center gap-2.5 ${
                                                                                    isAuthorized
                                                                                        ? 'cursor-pointer hover:text-primary'
                                                                                        : ''
                                                                                }`}
                                                                            >
                                                                                <PlayerCardAvatar
                                                                                    names={getPlayerCards(
                                                                                        res.player_name
                                                                                    )}
                                                                                    metadata={
                                                                                        cardMetadata
                                                                                    }
                                                                                    size="size-6"
                                                                                />
                                                                                <span className="font-medium text-slate-200">
                                                                                    {res.player_name}
                                                                                </span>
                                                                            </div>
                                                                        </td>
                                                                        <td className="px-5 py-3 font-mono text-slate-400">
                                                                            {res.placement}
                                                                        </td>
                                                                        <td className="px-5 py-3">
                                                                            {res.archetype ? (
                                                                                <span className="text-primary font-medium">
                                                                                    {res.archetype}
                                                                                </span>
                                                                            ) : (
                                                                                <span className="text-slate-600">
                                                                                    —
                                                                                </span>
                                                                            )}
                                                                        </td>
                                                                        <td className="px-5 py-3 text-right font-mono font-semibold text-white tabular-nums">
                                                                            {res.points} PTS
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            )
                        })
                    ) : (
                        <div className="surface-panel rounded-2xl py-16 text-center font-mono text-xs text-slate-500">
                            No tournament history recorded in this league yet.
                        </div>
                    )}
                </div>
            )}

            <datalist id="player-list">
                {savedPlayers.map((name) => (
                    <option key={name} value={name} />
                ))}
            </datalist>
            <datalist id="deck-list">
                {savedDecks.map((name) => (
                    <option key={name} value={name} />
                ))}
            </datalist>

            {/* MODAL 1: CREATE LEAGUE */}
            <AnimatePresence>
                {isAuthorized && showLeagueModal && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                            onClick={() => setShowLeagueModal(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="surface-panel-gold rounded-2xl w-full max-w-lg overflow-hidden relative z-10"
                        >
                            <div className="px-6 py-4 border-b border-white/[0.07] flex justify-between items-center">
                                <h2 className="text-base font-bold text-white">Create League</h2>
                                <button
                                    type="button"
                                    onClick={() => setShowLeagueModal(false)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <form onSubmit={createLeague} className="p-6 space-y-5">
                                <div className="space-y-1.5">
                                    <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                        League Name
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={newLeagueName}
                                        onChange={(e) => setNewLeagueName(e.target.value)}
                                        placeholder="e.g. Summer Season 2026"
                                        className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3.5">
                                    {[
                                        {
                                            label: 'Participation Pts',
                                            val: pointsParticipation,
                                            set: setPointsParticipation,
                                        },
                                        { label: '1st Place Pts', val: points1st, set: setPoints1st },
                                        { label: '2nd Place Pts', val: points2nd, set: setPoints2nd },
                                        {
                                            label: '3rd / 4th Pts',
                                            val: points3rd,
                                            set: setPoints3rd,
                                        },
                                    ].map((field) => (
                                        <div key={field.label} className="space-y-1.5">
                                            <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                                {field.label}
                                            </label>
                                            <input
                                                type="number"
                                                required
                                                step="0.01"
                                                value={field.val}
                                                onChange={(e) =>
                                                    field.set(parseFloat(e.target.value) || 0)
                                                }
                                                className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2 text-sm font-mono text-white outline-none"
                                            />
                                        </div>
                                    ))}
                                </div>
                                <div className="pt-3 border-t border-white/[0.07] flex justify-end gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setShowLeagueModal(false)}
                                        className="px-4 py-2 rounded-xl border border-white/[0.1] text-xs font-medium text-slate-300 hover:bg-white/[0.05] cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-bright text-background-dark text-xs font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                        {submitting ? 'Creating...' : 'Create League'}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* MODAL 2: REGISTER / EDIT TOURNAMENT */}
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
                                setEditingTournamentId(null)
                            }}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.22, ease: EASE_OUT }}
                            className="surface-panel-gold rounded-2xl w-full max-w-4xl overflow-hidden relative z-10"
                        >
                            <div className="px-6 py-4 border-b border-white/[0.07] flex justify-between items-center">
                                <div>
                                    <h2 className="text-base font-bold text-white">
                                        {editingTournamentId
                                            ? 'Edit Tournament'
                                            : 'Register Tournament'}
                                    </h2>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Automatic League & Meta Report integration
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowModal(false)
                                        setEditingTournamentId(null)
                                    }}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form
                                onSubmit={submitTournament}
                                className="p-6 space-y-5 max-h-[80vh] overflow-y-auto custom-scrollbar"
                            >
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                            League
                                        </label>
                                        <select
                                            value={selectedLeagueId}
                                            onChange={(e) => setSelectedLeagueId(e.target.value)}
                                            className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                                        >
                                            {leagues.map((l) => (
                                                <option
                                                    key={l.id}
                                                    value={l.id}
                                                    className="bg-[#12121a]"
                                                >
                                                    {l.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                            Event Name
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={tournamentName}
                                            onChange={(e) => setTournamentName(e.target.value)}
                                            placeholder="e.g. OTS Local Championship"
                                            className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                            Date
                                        </label>
                                        <input
                                            type="date"
                                            required
                                            value={tournamentDate}
                                            onChange={(e) => setTournamentDate(e.target.value)}
                                            className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none [color-scheme:dark]"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <div className="flex justify-between items-center">
                                        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                            Participants & Placements
                                        </span>
                                        <button
                                            type="button"
                                            onClick={addParticipantRow}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/12 hover:bg-primary/20 text-primary border border-primary/25 text-xs font-medium cursor-pointer"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            Add Row
                                        </button>
                                    </div>

                                    <div className="max-h-[360px] overflow-y-auto space-y-2 custom-scrollbar pr-1">
                                        {participants.map((p, index) => (
                                            <div
                                                key={index}
                                                className="flex flex-wrap md:flex-nowrap gap-2 items-center bg-black/30 p-2.5 rounded-xl border border-white/[0.06]"
                                            >
                                                <span className="hidden md:block font-mono text-[11px] text-slate-600 w-5 text-center">
                                                    {index + 1}
                                                </span>
                                                <input
                                                    type="text"
                                                    placeholder="Player Name"
                                                    list="player-list"
                                                    value={p.playerName}
                                                    onChange={(e) =>
                                                        handleParticipantChange(
                                                            index,
                                                            'playerName',
                                                            e.target.value
                                                        )
                                                    }
                                                    className="flex-1 min-w-[130px] bg-black/40 border border-white/[0.08] focus:border-primary/60 rounded-lg px-3 py-2 text-xs text-white outline-none"
                                                />
                                                <select
                                                    value={p.placement}
                                                    onChange={(e) =>
                                                        handleParticipantChange(
                                                            index,
                                                            'placement',
                                                            e.target.value
                                                        )
                                                    }
                                                    className="w-28 bg-black/40 border border-white/[0.08] focus:border-primary/60 rounded-lg px-2.5 py-2 text-xs text-white outline-none"
                                                >
                                                    <option className="bg-[#12121a]" value="1st">
                                                        1st Place
                                                    </option>
                                                    <option className="bg-[#12121a]" value="2nd">
                                                        2nd Place
                                                    </option>
                                                    <option className="bg-[#12121a]" value="3rd">
                                                        3rd Place
                                                    </option>
                                                    <option className="bg-[#12121a]" value="4th">
                                                        4th Place
                                                    </option>
                                                    <option className="bg-[#12121a]" value="Top 8">
                                                        Top 8
                                                    </option>
                                                    <option className="bg-[#12121a]" value="Top 16">
                                                        Top 16
                                                    </option>
                                                    <option
                                                        className="bg-[#12121a]"
                                                        value="Participant"
                                                    >
                                                        Participant
                                                    </option>
                                                </select>
                                                <input
                                                    type="text"
                                                    placeholder="Archetype (optional)"
                                                    list="deck-list"
                                                    value={p.archetype}
                                                    onChange={(e) =>
                                                        handleParticipantChange(
                                                            index,
                                                            'archetype',
                                                            e.target.value
                                                        )
                                                    }
                                                    className="flex-1 min-w-[130px] bg-black/40 border border-white/[0.08] focus:border-primary/60 rounded-lg px-3 py-2 text-xs text-white outline-none"
                                                />
                                                <input
                                                    type="number"
                                                    placeholder="Pts"
                                                    step="0.01"
                                                    value={p.points}
                                                    onChange={(e) =>
                                                        handleParticipantChange(
                                                            index,
                                                            'points',
                                                            parseFloat(e.target.value) || 0
                                                        )
                                                    }
                                                    className="w-16 bg-black/40 border border-white/[0.08] focus:border-primary/60 rounded-lg px-2 py-2 text-xs font-mono text-center text-white outline-none"
                                                />

                                                <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/[0.07] text-[10px] font-mono text-slate-400 cursor-pointer whitespace-nowrap">
                                                    <input
                                                        type="checkbox"
                                                        checked={p.noPoints}
                                                        onChange={(e) =>
                                                            handleParticipantChange(
                                                                index,
                                                                'noPoints',
                                                                e.target.checked
                                                            )
                                                        }
                                                        className="accent-primary"
                                                    />
                                                    No Pts
                                                </label>

                                                {[
                                                    '1st',
                                                    '2nd',
                                                    '3rd',
                                                    '4th',
                                                    'Winner',
                                                    'Finalist',
                                                ].includes(p.placement) && (
                                                    <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary/10 border border-primary/25 text-[10px] font-mono text-primary cursor-pointer whitespace-nowrap">
                                                        <input
                                                            type="checkbox"
                                                            checked={p.showInMeta}
                                                            onChange={(e) =>
                                                                handleParticipantChange(
                                                                    index,
                                                                    'showInMeta',
                                                                    e.target.checked
                                                                )
                                                            }
                                                            className="accent-primary"
                                                        />
                                                        Meta
                                                    </label>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() => removeParticipant(index)}
                                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="pt-4 border-t border-white/[0.07] flex flex-wrap justify-between items-center gap-3">
                                    <p className="text-[11px] text-slate-500">
                                        Check "No Pts" to record attendance without league points.
                                    </p>
                                    <div className="flex gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowModal(false)
                                                setEditingTournamentId(null)
                                            }}
                                            className="px-4 py-2 rounded-xl border border-white/[0.1] text-xs font-medium text-slate-300 hover:bg-white/[0.05] cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={submitting}
                                            className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-bright text-background-dark text-xs font-semibold cursor-pointer disabled:opacity-50"
                                        >
                                            {submitting ? 'Saving...' : 'Sync Tournament'}
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* MODAL 3: ADD PLAYER */}
            <AnimatePresence>
                {isAuthorized && showAddPlayerModal && (
                    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                            onClick={() => setShowAddPlayerModal(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 8 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="surface-panel-gold rounded-2xl w-full max-w-md overflow-hidden relative z-10"
                        >
                            <div className="px-6 py-4 border-b border-white/[0.07] flex justify-between items-center">
                                <h2 className="text-base font-bold text-white">Register Player</h2>
                                <button
                                    type="button"
                                    onClick={() => setShowAddPlayerModal(false)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <form onSubmit={handleAddPlayer} className="p-6 space-y-5">
                                <div className="space-y-1.5">
                                    <label className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                        Player Name
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        autoFocus
                                        value={newPlayerName}
                                        onChange={(e) => setNewPlayerName(e.target.value)}
                                        placeholder="e.g. Seto Kaiba"
                                        className="w-full bg-black/40 border border-white/[0.1] focus:border-primary/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                                    />
                                </div>
                                <div className="flex justify-end gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setShowAddPlayerModal(false)}
                                        className="px-4 py-2 rounded-xl border border-white/[0.1] text-xs font-medium text-slate-300 hover:bg-white/[0.05] cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={addPlayerSubmitting}
                                        className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-bright text-background-dark text-xs font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                        {addPlayerSubmitting ? 'Registering...' : 'Add Player'}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* MODAL 4: PLAYER AVATAR CONFIG */}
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
                            className="surface-panel-gold rounded-2xl w-full max-w-md overflow-hidden relative z-10"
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
                                            Assign up to 2 signature cards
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
