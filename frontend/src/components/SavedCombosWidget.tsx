import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FlaskConical, Pencil, Plus, Trash2 } from 'lucide-react'
import { API_BASE_URL } from '../config'
import { ConfirmationModal } from './ConfirmationModal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export interface ComboStep {
    id: string
    label: string
    quantity: number
    cards: any[]
}

export interface SavedCombo {
    id: number
    name: string
    probability: number
    steps: ComboStep[]
    created_at: string
}

// Evaluates whether a dealt hand (array of card names) satisfies a saved combo
export function doesHandSatisfyCombo(handCardNames: string[], combo: SavedCombo): boolean {
    const steps = (combo.steps || []).map((s) => ({
        allowed: new Set(
            (s.cards || []).map((c: any) =>
                (c.cardName || c.card_name || c.name || '').toLowerCase()
            )
        ),
        quantity: s.quantity || 1,
    }))
    if (steps.length === 0 || steps.some((s) => s.quantity > 0 && s.allowed.size === 0)) {
        return false
    }

    const lowerHand = handCardNames.map((n) => n.toLowerCase())

    const canSatisfy = (remaining: string[], stepIdx: number): boolean => {
        if (stepIdx >= steps.length) return true
        const req = steps[stepIdx]

        const findMatches = (cur: string[], needed: number): boolean => {
            if (needed === 0) return canSatisfy(cur, stepIdx + 1)
            for (let i = 0; i < cur.length; i++) {
                if (req.allowed.has(cur[i])) {
                    const next = [...cur]
                    next.splice(i, 1)
                    if (findMatches(next, needed - 1)) return true
                }
            }
            return false
        }
        return findMatches(remaining, req.quantity)
    }

    return canSatisfy(lowerHand, 0)
}

interface SavedCombosWidgetProps {
    deckId: string
    isOwner?: boolean
    onCombosLoaded?: (combos: SavedCombo[]) => void
}

export function SavedCombosWidget({
    deckId,
    isOwner = false,
    onCombosLoaded,
}: SavedCombosWidgetProps) {
    const [combos, setCombos] = useState<SavedCombo[]>([])
    const navigate = useNavigate()
    const { session } = useAuth()
    const { showToast } = useToast()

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

    const fetchCombos = () => {
        fetch(`${API_BASE_URL}/api/deck/${deckId}/combos`)
            .then((res) => res.json())
            .then((data) => {
                if (Array.isArray(data)) {
                    setCombos(data)
                    onCombosLoaded?.(data)
                }
            })
            .catch(console.error)
    }

    const deleteCombo = (comboId: number, comboName: string) => {
        if (!isOwner || !session?.access_token) {
            showToast('Only the deck owner can delete combos', 'error')
            return
        }
        setModalConfig({
            isOpen: true,
            title: 'Delete Combo',
            message: `Are you sure you want to delete "${comboName}"?`,
            type: 'danger',
            onConfirm: async () => {
                try {
                    const res = await fetch(
                        `${API_BASE_URL}/api/deck/${deckId}/combos?comboId=${comboId}`,
                        {
                            method: 'DELETE',
                            headers: {
                                Authorization: `Bearer ${session.access_token}`,
                            },
                        }
                    )
                    if (res.ok) {
                        fetchCombos()
                        showToast(`Deleted combo "${comboName}"`, 'info')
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

    useEffect(() => {
        if (deckId) fetchCombos()
    }, [deckId])

    if (combos.length === 0) return null

    return (
        <section className="surface-panel rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.06]">
                <div className="flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-primary" />
                    <h2 className="text-base font-bold text-white tracking-tight">Saved Combos</h2>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 tabular-nums">
                    {combos.length} {combos.length === 1 ? 'line' : 'lines'}
                </span>
            </div>

            <div
                className={`grid grid-cols-1 gap-4 ${
                    combos.length > 1 ? 'xl:grid-cols-2' : ''
                }`}
            >
                {combos.map((combo) => {
                    const prob = Number(combo.probability) || 0
                    const tierColor =
                        prob >= 80
                            ? 'text-emerald-400 bg-emerald-500/12 border-emerald-500/25'
                            : prob >= 60
                            ? 'text-primary bg-primary/12 border-primary/25'
                            : 'text-amber-300 bg-amber-500/12 border-amber-500/25'
                    const barColor =
                        prob >= 80
                            ? 'bg-emerald-400'
                            : prob >= 60
                            ? 'bg-primary'
                            : 'bg-amber-400'

                    return (
                        <div
                            key={combo.id}
                            className="p-4 sm:p-5 rounded-xl bg-black/30 border border-white/[0.06] hover:border-primary/30 transition-colors group space-y-4"
                        >
                            {/* Top Row: Prob + Title + Progress */}
                            <div className="space-y-2.5">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span
                                            className={`px-2.5 py-1 rounded-lg border font-mono text-sm font-bold tabular-nums shrink-0 ${tierColor}`}
                                        >
                                            {prob.toFixed(1)}%
                                        </span>
                                        <div className="min-w-0">
                                            <div className="text-sm font-bold text-white truncate">
                                                {combo.name}
                                            </div>
                                            <div className="font-mono text-[10px] text-slate-500">
                                                {combo.steps.length}-slot combo ·{' '}
                                                {combo.steps.reduce((a, s) => a + s.quantity, 0)}{' '}
                                                cards needed in hand
                                            </div>
                                        </div>
                                    </div>

                                    {isOwner && (
                                        <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity shrink-0">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    navigate(`/combos/${deckId}`, {
                                                        state: { comboToEdit: combo },
                                                    })
                                                }
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                                title="Edit Combo"
                                            >
                                                <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => deleteCombo(combo.id, combo.name)}
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                title="Delete Combo"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                    <div
                                        className={`h-full rounded-full ${barColor}`}
                                        style={{ width: `${Math.min(100, prob)}%` }}
                                    />
                                </div>
                            </div>

                            {/* Formula Steps */}
                            <div className="flex flex-col gap-3">
                                {combo.steps.map((step, idx) => (
                                    <div key={step.id} className="space-y-2">
                                        {idx > 0 && (
                                            <div className="flex items-center gap-2 py-0.5">
                                                <div className="h-px flex-1 bg-white/[0.06]" />
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 border border-primary/25 font-mono text-[9px] font-bold text-primary uppercase">
                                                    <Plus className="w-2.5 h-2.5" />
                                                    AND
                                                </span>
                                                <div className="h-px flex-1 bg-white/[0.06]" />
                                            </div>
                                        )}

                                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.05] space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                                                    Slot #{idx + 1} · Any{' '}
                                                    <strong className="text-white">
                                                        {step.quantity}
                                                    </strong>{' '}
                                                    of {step.cards.length}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {step.cards.map((card, cIdx) => (
                                                    <div
                                                        key={`${step.id}-${cIdx}`}
                                                        className="w-10 aspect-[2.5/3.6] rounded overflow-hidden border border-white/[0.12] hover:border-primary/70 hover:scale-110 transition-all bg-surface-dark"
                                                    >
                                                        <img
                                                            src={card.imageUrl || card.image_url}
                                                            alt={card.cardName || card.card_name}
                                                            className="w-full h-full object-cover"
                                                            title={card.cardName || card.card_name}
                                                            loading="lazy"
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )
                })}
            </div>

            <ConfirmationModal
                {...modalConfig}
                onCancel={() => setModalConfig((prev) => ({ ...prev, isOpen: false }))}
            />
        </section>
    )
}
