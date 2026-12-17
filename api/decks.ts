import type { VercelRequest, VercelResponse } from '@vercel/node';
import { parseDeckList } from './_lib/parser';
import { getCardsMetadata, findBestMatch } from './_lib/card-service';
import { requireAuth } from './_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
    // GET: List only the authenticated user's own decks
    if (req.method === 'GET') {
        const auth = await requireAuth(req, res);
        if (!auth) return;

        const { data: decks, error } = await auth.supabaseClient
            .from('decks')
            .select(`
                *,
                cards:deck_cards(*)
            `)
            .eq('user_id', auth.user.id)
            .order('created_at', { ascending: false })
            .order('id', { foreignTable: 'cards', ascending: true });

        if (error) {
            console.error('Error listing decks:', error);
            return res.status(500).json({ error: 'Failed to load decks' });
        }

        const mappedDecks = decks?.map(deck => ({
            ...deck,
            createdAt: deck.created_at,
            totalCards: deck.total_cards,
            coverImageUrl: deck.cover_image_url,
            rawList: deck.raw_list,
            isOwner: true,
            cards: deck.cards.map((c: any) => ({
                ...c,
                deckId: c.deck_id,
                cardName: c.card_name,
                cardType: c.card_type,
                imageUrl: c.image_url,
                customTags: c.custom_tags,
            }))
        }));

        return res.status(200).json(mappedDecks);
    }

    // POST: Save deck (authenticated user only; user_id comes strictly from JWT)
    if (req.method === 'POST') {
        const auth = await requireAuth(req, res);
        if (!auth) return;

        const { main_list = '', extra_list = '', side_list = '', name = 'My New Deck' } = req.body;
        if (!main_list && !extra_list && !side_list) {
            return res.status(400).json({ error: 'No deck list provided' });
        }

        const allCards = [
            ...parseDeckList(main_list, 'MAIN'),
            ...parseDeckList(extra_list, 'EXTRA'),
            ...parseDeckList(side_list, 'SIDE'),
        ];
        const totalCount = allCards.reduce((acc, c) => acc + c.quantity, 0);
        const cardNames = allCards.map((c) => c.name);
        const metadata = await getCardsMetadata(cardNames);

        const { data: deck, error: deckError } = await auth.supabaseClient
            .from('decks')
            .insert({ name, raw_list: main_list, total_cards: totalCount, user_id: auth.user.id })
            .select().single();

        if (deckError || !deck) {
            console.error('Error creating deck:', deckError);
            return res.status(500).json({ error: 'Failed to create deck' });
        }

        const cardsToInsert = [];
        for (const cardData of allCards) {
            let meta = metadata[cardData.name.toLowerCase()];
            let cardName = cardData.name;
            if (!meta) {
                const fuzzy = await findBestMatch(cardData.name);
                if (fuzzy) {
                    meta = { id: fuzzy.id, type: fuzzy.type, image_url: fuzzy.image_url, attribute: fuzzy.attribute, level: fuzzy.level, atk: fuzzy.atk, def: fuzzy.def };
                    cardName = fuzzy.name;
                }
            }
            cardsToInsert.push({
                deck_id: deck.id, card_name: cardName, area: cardData.area, quantity: cardData.quantity,
                card_type: meta?.type || 'Unknown', image_url: meta?.image_url || '', attribute: meta?.attribute || '',
                level: meta?.level ?? null, atk: meta?.atk ?? null, defense: meta?.def ?? null
            });
        }

        if (cardsToInsert.length > 0) {
            const { error: cardsError } = await auth.supabaseClient.from('deck_cards').insert(cardsToInsert);
            if (cardsError) {
                console.error('Error inserting deck cards:', cardsError);
                return res.status(500).json({ error: 'Failed to save deck cards' });
            }
        }

        const { data: fullDeck, error: fetchError } = await auth.supabaseClient
            .from('decks').select('*, deck_cards(*)').eq('id', deck.id)
            .order('id', { foreignTable: 'deck_cards', ascending: true }).single();

        if (fetchError) return res.status(500).json({ error: 'Failed to fetch created deck' });
        return res.status(201).json(fullDeck);
    }

    return res.status(405).json({ error: 'Method not allowed' });
}
