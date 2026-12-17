import type { VercelRequest, VercelResponse } from '@vercel/node';
import { supabase } from '../../_lib/supabase';
import { assertDeckOwner, requireAuth, setSecurityHeaders } from '../../_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
    setSecurityHeaders(res);
    const deckId = parseInt(req.query.id as string);

    if (isNaN(deckId)) {
        return res.status(400).json({ error: 'Invalid deck ID' });
    }

    // GET: List all combos for the deck
    if (req.method === 'GET') {
        const { data, error } = await supabase
            .from('deck_combos')
            .select('*')
            .eq('deck_id', deckId)
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Error fetching deck combos:', error);
            return res.status(500).json({ error: 'Failed to load combos' });
        }

        return res.status(200).json(data);
    }

    // POST: Create or Update a combo (authenticated deck owner only)
    if (req.method === 'POST') {
        const auth = await requireAuth(req, res);
        if (!auth) return;

        const deck = await assertDeckOwner(auth.supabaseClient, deckId, auth.user, res);
        if (!deck) return;

        const body = req.body || {};
        const { id: comboId, name, steps, probability } = body;

        if (!name || !steps || probability === undefined) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // Prevent cross-deck combo overwrite when updating by ID
        if (comboId) {
            const { data: existingCombo, error: lookupError } = await auth.supabaseClient
                .from('deck_combos')
                .select('id, deck_id')
                .eq('id', comboId)
                .maybeSingle();

            if (lookupError) {
                console.error('Error checking combo ownership:', lookupError);
                return res.status(500).json({ error: 'Failed to verify combo' });
            }
            if (!existingCombo || existingCombo.deck_id !== deckId) {
                return res.status(403).json({ error: 'Forbidden: Combo does not belong to this deck' });
            }
        }

        const upsertData: any = {
            deck_id: deckId,
            name,
            steps, // JSONB
            probability
        };

        if (comboId) {
            upsertData.id = comboId;
        }

        const { data, error } = await auth.supabaseClient
            .from('deck_combos')
            .upsert([upsertData], { onConflict: 'id' })
            .select()
            .single();

        if (error) {
            console.error('Error saving deck combo:', error);
            return res.status(500).json({ error: 'Failed to save combo' });
        }

        return res.status(201).json(data);
    }

    // DELETE: Remove a combo (authenticated deck owner only)
    if (req.method === 'DELETE') {
        const auth = await requireAuth(req, res);
        if (!auth) return;

        const deck = await assertDeckOwner(auth.supabaseClient, deckId, auth.user, res);
        if (!deck) return;

        const body = req.body || {};
        const comboId = req.query.comboId || body.comboId;

        if (!comboId) {
            return res.status(400).json({ error: 'Missing combo ID' });
        }

        const { error } = await auth.supabaseClient
            .from('deck_combos')
            .delete()
            .eq('id', comboId)
            .eq('deck_id', deckId);

        if (error) {
            console.error('Error deleting deck combo:', error);
            return res.status(500).json({ error: 'Failed to delete combo' });
        }

        return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
}
