import type { VercelRequest, VercelResponse } from '@vercel/node';
import { supabase } from './_lib/supabase';
import { requireAdmin, setSecurityHeaders } from './_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
    setSecurityHeaders(res);
    if (req.method === 'GET') {
        const { data, error } = await supabase
            .from('players')
            .select('*');

        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json(data);
    }

    if (req.method === 'POST' || req.method === 'PUT') {
        const auth = await requireAdmin(req, res);
        if (!auth) return;

        const { name, cardNames, card_names } = req.body;
        const names = Array.isArray(cardNames) ? cardNames : (Array.isArray(card_names) ? card_names : []);

        if (!name) return res.status(400).json({ error: 'Missing player name' });

        const { data, error } = await auth.supabaseClient
            .from('players')
            .upsert({
                name,
                card_names: names
            }, { onConflict: 'name' })
            .select()
            .single();

        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json(data);
    }

    return res.status(405).json({ error: 'Method not allowed' });
}
