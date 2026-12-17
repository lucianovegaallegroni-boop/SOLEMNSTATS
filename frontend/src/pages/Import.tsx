import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { API_BASE_URL } from '../config'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { DeckStudio, type DeckLists } from '../components/decks/DeckStudio'

function Import() {
    const navigate = useNavigate()
    const { user, session } = useAuth()
    const { showToast } = useToast()
    const [isAnalyzing, setIsAnalyzing] = useState(false)

    const handleCreate = async ({ name, lists }: { name: string; lists: DeckLists }) => {
        if (!user || !session?.access_token) {
            showToast('Please sign in to create a deck', 'error')
            navigate('/login')
            return
        }
        setIsAnalyzing(true)
        try {
            const response = await fetch(`${API_BASE_URL}/api/decks`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({
                    main_list: lists.MAIN,
                    extra_list: lists.EXTRA,
                    side_list: lists.SIDE,
                    name: name || 'Untitled Deck',
                }),
            })

            if (response.ok) {
                const data = await response.json()
                showToast('Deck created! Opening analytics...', 'success')
                navigate(`/dashboard/${data.id}`)
            } else {
                const errorData = await response.json().catch(() => ({}))
                showToast(errorData.error || 'Could not save deck', 'error')
            }
        } catch (error) {
            console.error('Error saving deck:', error)
            showToast('Server connection error', 'error')
        } finally {
            setIsAnalyzing(false)
        }
    }

    return (
        <DeckStudio
            mode="create"
            backTo="/decks"
            backLabel="Back to My Decks"
            title="Create Deck"
            subtitle="Build or paste your Main, Extra, and Side lists with instant card previews and legality checks."
            submitLabel="Save & Analyze"
            submittingLabel="Analyzing..."
            isSubmitting={isAnalyzing}
            onSubmit={handleCreate}
        />
    )
}

export default Import
