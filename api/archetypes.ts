import type { VercelRequest, VercelResponse } from '@vercel/node';
import { supabase } from './_lib/supabase';
import { requireAdmin, setSecurityHeaders } from './_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
    setSecurityHeaders(res);
    // GET: List archetype configs (from list-archetype-configs.ts)
    if (req.method === 'GET') {
        try {
            const { data, error } = await supabase
                .from('archetype_configs')
                .select('*');
            if (error) throw error;
            return res.status(200).json(data);
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    }

    // POST: Save archetype config (Admin only)
    if (req.method === 'POST') {
        const auth = await requireAdmin(req, res);
        if (!auth) return;

        const { name, cardNames, card_names } = req.body;
        const names = cardNames || card_names;

        if (!name || !Array.isArray(names)) {
            return res.status(400).json({ error: 'Missing name or card_names array' });
        }

        try {
            const { data, error } = await auth.supabaseClient
                .from('archetype_configs')
                .upsert({ name, card_names: names, updated_at: new Date() }, { onConflict: 'name' })
                .select();

            if (error) throw error;
            return res.status(200).json({ success: true, data });
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    }

    return res.status(405).json({ error: 'Method not allowed' });
}
