import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { API_BASE_URL } from '../config'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import {
    DeckStudio,
    type CardMeta,
    type DeckLists,
} from '../components/decks/DeckStudio'

function EditDeck() {
    const { id } = useParams()
    const navigate = useNavigate()
    const { user, session } = useAuth()
    const { showToast } = useToast()

    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [initialData, setInitialData] = useState<{
        name: string
        lists: DeckLists
        metadata: Record<string, CardMeta>
    } | null>(null)

    useEffect(() => {
        if (!id) return
        setIsLoading(true)
        setLoadError(null)

        const headers: Record<string, string> = {}
        if (session?.access_token) {
            headers['Authorization'] = `Bearer ${session.access_token}`
        }

        fetch(`${API_BASE_URL}/api/deck/${id}`, { headers })
            .then(async (res) => {
                if (!res.ok) throw new Error('Deck not found')
                return res.json()
            })
            .then((data) => {
                if (data.isOwner === false) {
                    setLoadError('You do not have permission to edit this deck.')
                    setIsLoading(false)
                    return
                }
                const metadata: Record<string, CardMeta> = {}
                const areaMaps: Record<
                    'MAIN' | 'EXTRA' | 'SIDE',
                    Map<string, { name: string; qty: number }>
                > = {
                    MAIN: new Map(),
                    EXTRA: new Map(),
                    SIDE: new Map(),
                }

                ;(data.cards || []).forEach((card: any) => {
                    const cardName = (card.cardName || card.card_name || '').trim()
                    if (!cardName) return
                    const qty = Number(card.quantity) || 1
                    const area =
                        card.area === 'EXTRA'
                            ? 'EXTRA'
                            : card.area === 'SIDE'
                            ? 'SIDE'
                            : 'MAIN'

                    const key = cardName.toLowerCase()
                    const existing = areaMaps[area].get(key)
                    if (existing) {
                        existing.qty += qty
                    } else {
                        areaMaps[area].set(key, { name: cardName, qty })
                    }

                    const imgUrl = card.imageUrl || card.image_url
                    if (!metadata[key]) {
                        metadata[key] = {
                            name: cardName,
                            type: card.cardType || card.card_type,
                            image_url: imgUrl,
                            image_url_small: imgUrl,
                        }
                    }
                })

                const formatArea = (map: Map<string, { name: string; qty: number }>) =>
                    Array.from(map.values())
                        .map((item) => `${item.name} x${item.qty}`)
                        .join('\n')

                setInitialData({
                    name: data.name || '',
                    lists: {
                        MAIN: formatArea(areaMaps.MAIN),
                        EXTRA: formatArea(areaMaps.EXTRA),
                        SIDE: formatArea(areaMaps.SIDE),
                    },
                    metadata,
                })
                setIsLoading(false)
            })
            .catch((err) => {
                console.error('Error fetching deck:', err)
                setLoadError(err.message || 'Failed to load deck')
                setIsLoading(false)
            })
    }, [id, session?.access_token])

    const handleSave = async ({ name, lists }: { name: string; lists: DeckLists }) => {
        if (!user || !session?.access_token) {
            showToast('Please sign in to save changes', 'error')
            navigate('/login')
            return
        }
        setIsSaving(true)
        try {
            const response = await fetch(`${API_BASE_URL}/api/deck/${id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({
                    name: name || initialData?.name || 'Untitled Deck',
                    main_list: lists.MAIN,
                    extra_list: lists.EXTRA,
                    side_list: lists.SIDE,
                }),
            })

            if (response.ok) {
                showToast('Deck updated successfully', 'success')
                navigate(`/dashboard/${id}`)
            } else {
                const errorData = await response.json().catch(() => ({}))
                showToast(errorData.error || 'Could not update deck', 'error')
            }
        } catch (error) {
            console.error('Error updating deck:', error)
            showToast('Server connection error', 'error')
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] gap-3">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="font-mono text-xs uppercase tracking-widest text-slate-500">
                    Loading deck...
                </span>
            </div>
        )
    }

    if (loadError || !initialData) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] gap-4 px-4 text-center">
                <p className="font-mono text-sm text-rose-400">
                    {loadError || 'Deck not found'}
                </p>
                <button
                    type="button"
                    onClick={() => navigate('/decks')}
                    className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-white cursor-pointer"
                >
                    Back to My Decks
                </button>
            </div>
        )
    }

    return (
        <DeckStudio
            key={id}
            mode="edit"
            backTo={`/dashboard/${id}`}
            backLabel="Back to Deck Analysis"
            title="Edit Deck"
            subtitle="Update your Main, Extra, and Side lists with instant card previews and legality checks."
            submitLabel="Save Changes"
            submittingLabel="Saving..."
            initialDeckName={initialData.name}
            initialDeckLists={initialData.lists}
            initialMetadata={initialData.metadata}
            isSubmitting={isSaving}
            onSubmit={handleSave}
            onCancel={() => navigate(`/dashboard/${id}`)}
        />
    )
}

export default EditDeck
