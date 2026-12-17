import type { VercelRequest, VercelResponse } from '@vercel/node';
import { supabase } from './_lib/supabase';
import { requireAdmin, setSecurityHeaders } from './_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
    setSecurityHeaders(res);
    // GET: List tournaments (from list-tournaments.ts)
    if (req.method === 'GET') {
        try {
            const { data, error } = await supabase
                .from('tournaments')
                .select('*, tournament_results(*)')
                .order('date', { ascending: false });

            if (error) throw error;

            const formattedData = data.map(tournament => {
                const rawStr = String(tournament.date || '');
                const isoDate = /^\d{4}-\d{2}-\d{2}/.test(rawStr)
                    ? rawStr.slice(0, 10)
                    : new Date(rawStr).toISOString().slice(0, 10);
                const formattedDate = new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    timeZone: 'UTC',
                });

                return {
                    id: tournament.id.toString(),
                    name: tournament.name,
                    category: tournament.category || 'Advance',
                    date: formattedDate,
                    isoDate,
                    results: tournament.tournament_results.map((r: any) => ({
                        playerName: r.player_name,
                        top: r.top_placement,
                        archetype: r.archetype
                    }))
                };
            });

            return res.status(200).json(formattedData);
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    }

    // POST / PUT: Save or Update tournament (Admin only)
    if (req.method === 'POST' || req.method === 'PUT') {
        const auth = await requireAdmin(req, res);
        if (!auth) return;

        const { id, name, category, date, results } = req.body;
        if (!name || !date || !results || !Array.isArray(results)) {
            return res.status(400).json({ error: 'Missing required tournament data' });
        }

        try {
            let tournamentId = id;

            if (id) {
                // Update
                const { error: tError } = await auth.supabaseClient
                    .from('tournaments')
                    .update({ name, category, date })
                    .eq('id', id);
                if (tError) throw tError;

                // Delete old results
                const { error: dError } = await auth.supabaseClient
                    .from('tournament_results')
                    .delete()
                    .eq('tournament_id', id);
                if (dError) throw dError;
            } else {
                // Create
                const { data: tournament, error: tError } = await auth.supabaseClient
                    .from('tournaments')
                    .insert({ name, category: category || 'Advance', date })
                    .select()
                    .single();
                if (tError) throw tError;
                tournamentId = tournament.id;
            }

            // Insert Results
            const resultsToInsert = results.map(r => ({
                tournament_id: tournamentId,
                player_name: r.playerName,
                top_placement: r.top,
                archetype: r.archetype
            }));

            const { error: rError } = await auth.supabaseClient
                .from('tournament_results')
                .insert(resultsToInsert);

            if (rError) throw rError;

            return res.status(id ? 200 : 201).json({ success: true, id: tournamentId });
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    }

    // DELETE: Remove tournament (Admin only)
    if (req.method === 'DELETE') {
        const auth = await requireAdmin(req, res);
        if (!auth) return;

        const { id } = req.query;
        if (!id) return res.status(400).json({ error: 'Missing tournament ID' });

        try {
            const { error } = await auth.supabaseClient
                .from('tournaments')
                .delete()
                .eq('id', id);
            if (error) throw error;
            return res.status(200).json({ success: true });
        } catch (error: any) {
            return res.status(500).json({ error: error.message });
        }
    }

    return res.status(405).json({ error: 'Method not allowed' });
}
