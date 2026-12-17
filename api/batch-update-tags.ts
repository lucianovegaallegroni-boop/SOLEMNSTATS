import type { VercelRequest, VercelResponse } from '@vercel/node';
import { assertDeckOwner, requireAuth } from './_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const auth = await requireAuth(req, res);
    if (!auth) return;

    const { deckId, cardName, tags } = req.body || {};
    const parsedDeckId = parseInt(String(deckId), 10);

    if (isNaN(parsedDeckId) || !cardName || !Array.isArray(tags)) {
        return res.status(400).json({ error: 'Invalid request body. Required: deckId, cardName, tags[]' });
    }

    // Ownership check strictly against verified JWT user
    const deck = await assertDeckOwner(auth.supabaseClient, parsedDeckId, auth.user, res);
    if (!deck) return;

    // 1. Find all cards in this deck with this name
    const { data: cards, error: fetchError } = await auth.supabaseClient
        .from('deck_cards')
        .select('id')
        .eq('deck_id', parsedDeckId)
        .ilike('card_name', cardName);

    if (fetchError) {
        console.error('Error fetching cards:', fetchError);
        return res.status(500).json({ error: 'Failed to find matching cards' });
    }

    if (!cards || cards.length === 0) {
        return res.status(404).json({ error: 'No matching cards found in deck' });
    }

    const cardIds = (cards as { id: number }[]).map(c => c.id);

    // 2. Update all of them
    const { error: updateError } = await auth.supabaseClient
        .from('deck_cards')
        .update({ custom_tags: JSON.stringify(tags) })
        .in('id', cardIds);

    if (updateError) {
        console.error('Error updating tags:', updateError);
        return res.status(500).json({ error: 'Failed to update tags' });
    }

    return res.status(200).json({
        status: 'Tags updated',
        count: cardIds.length,
        updatedIds: cardIds,
        tags
    });
}
