import type { VercelRequest, VercelResponse } from '@vercel/node';
import { assertDeckOwner, requireAuth } from '../_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const auth = await requireAuth(req, res);
    if (!auth) return;

    const id = parseInt(req.query.id as string, 10);
    if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid card ID' });
    }

    const { data: card, error: fetchError } = await auth.supabaseClient
        .from('deck_cards')
        .select('id, deck_id')
        .eq('id', id)
        .maybeSingle();

    if (fetchError || !card) {
        return res.status(404).json({ error: 'Card not found' });
    }

    const deck = await assertDeckOwner(auth.supabaseClient, card.deck_id, auth.user, res);
    if (!deck) return;

    const { tags } = req.body || {};
    if (!Array.isArray(tags)) {
        return res.status(400).json({ error: 'Invalid tags format' });
    }

    const { error: updateError } = await auth.supabaseClient
        .from('deck_cards')
        .update({ custom_tags: JSON.stringify(tags) })
        .eq('id', id);

    if (updateError) {
        console.error('Error updating card tags:', updateError);
        return res.status(500).json({ error: 'Failed to update tags' });
    }

    return res.status(200).json({ status: 'Tags updated', tags });
}
