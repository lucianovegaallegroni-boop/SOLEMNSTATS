import type { VercelRequest, VercelResponse } from '@vercel/node';
import { searchCards, getCardsMetadata } from './_lib/card-service';
import { setSecurityHeaders } from './_lib/auth';

const MAX_METADATA_NAMES = 200;

export default async function handler(req: VercelRequest, res: VercelResponse) {
    setSecurityHeaders(res);

    // GET: Read-only card search
    if (req.method === 'GET') {
        const query = ((req.query.q as string) || '').slice(0, 120);
        const results = await searchCards(query);
        return res.status(200).json(results);
    }

    // POST: Read-only batch metadata lookup (capped to prevent abuse)
    if (req.method === 'POST') {
        const { names } = req.body || {};
        if (!names || !Array.isArray(names)) {
            return res.status(400).json({ error: 'Missing names array in request body' });
        }

        const sanitizedNames = names
            .filter((n: unknown): n is string => typeof n === 'string' && n.trim().length > 0)
            .slice(0, MAX_METADATA_NAMES);

        try {
            const metadata = await getCardsMetadata(sanitizedNames);
            return res.status(200).json(metadata);
        } catch (error: any) {
            console.error('Error fetching cards metadata:', error);
            return res.status(500).json({ error: 'Failed to load card metadata' });
        }
    }

    return res.status(405).json({ error: 'Method not allowed' });
}
