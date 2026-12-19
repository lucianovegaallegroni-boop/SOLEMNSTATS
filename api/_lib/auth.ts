import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { getSupabase } from './supabase';

export interface AuthContext {
    user: User;
    token: string;
    supabaseClient: SupabaseClient;
}

export function setSecurityHeaders(res: VercelResponse, privateResponse = false): void {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (privateResponse) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.setHeader('Pragma', 'no-cache');
    }
}

export function extractBearerToken(req: VercelRequest): string | null {
    const rawHeader = req.headers.authorization || req.headers.Authorization;
    const authHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!authHeader || typeof authHeader !== 'string') return null;

    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : null;
}

function isJwtExpired(token: string): boolean {
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return true;
        const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
        const payload = JSON.parse(payloadJson);
        if (typeof payload.exp !== 'number') return false;
        const nowSeconds = Math.floor(Date.now() / 1000);
        return payload.exp <= nowSeconds;
    } catch {
        return true;
    }
}

const ADMIN_USER_IDS = new Set([
    '312cfd99-5941-4d9e-85e1-0cabbc263f4d', // SerSupremo
]);

export function isAdminRole(user: User | null | undefined): boolean {
    if (!user) return false;
    if (ADMIN_USER_IDS.has(user.id)) return true;

    const appRole =
        typeof user.app_metadata?.role === 'string'
            ? user.app_metadata.role.trim().toLowerCase()
            : '';
    if (appRole === 'admin') return true;

    const appRoles = Array.isArray(user.app_metadata?.roles)
        ? user.app_metadata.roles
        : [];
    if (
        appRoles.some(
            (r: unknown) => typeof r === 'string' && r.trim().toLowerCase() === 'admin'
        )
    ) {
        return true;
    }

    const userRole =
        typeof user.user_metadata?.role === 'string'
            ? user.user_metadata.role.trim().toLowerCase()
            : '';
    return userRole === 'admin';
}

export async function getOptionalUser(req: VercelRequest): Promise<User | null> {
    const token = extractBearerToken(req);
    if (!token || isJwtExpired(token)) return null;

    const supabaseClient = getSupabase(req);
    const { data, error } = await supabaseClient.auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user;
}

export async function requireAuth(
    req: VercelRequest,
    res: VercelResponse
): Promise<AuthContext | null> {
    setSecurityHeaders(res, true);

    const token = extractBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return null;
    }

    if (isJwtExpired(token)) {
        res.status(401).json({ error: 'Session expired. Please sign in again.' });
        return null;
    }

    const supabaseClient = getSupabase(req);
    const { data, error } = await supabaseClient.auth.getUser(token);

    if (error || !data?.user) {
        res.status(401).json({ error: 'Invalid or expired session' });
        return null;
    }

    return {
        user: data.user,
        token,
        supabaseClient,
    };
}

export async function requireAdmin(
    req: VercelRequest,
    res: VercelResponse
): Promise<AuthContext | null> {
    const auth = await requireAuth(req, res);
    if (!auth) return null;

    if (!isAdminRole(auth.user)) {
        res.status(403).json({ error: 'Forbidden: Admin role required' });
        return null;
    }

    return auth;
}

export async function assertDeckOwner(
    supabaseClient: SupabaseClient,
    deckId: number,
    user: User,
    res: VercelResponse
): Promise<{ id: number; name?: string; user_id: string | null } | null> {
    const { data: deck, error } = await supabaseClient
        .from('decks')
        .select('id, name, user_id')
        .eq('id', deckId)
        .maybeSingle();

    if (error) {
        console.error('Deck ownership lookup error:', error);
        res.status(500).json({ error: 'Failed to verify deck permissions' });
        return null;
    }

    if (!deck) {
        res.status(404).json({ error: 'Deck not found' });
        return null;
    }

    const ownsDeck = deck.user_id
        ? deck.user_id === user.id
        : isAdminRole(user);

    if (!ownsDeck) {
        res.status(403).json({ error: 'Forbidden: You do not have permission to modify this deck' });
        return null;
    }

    return deck;
}
