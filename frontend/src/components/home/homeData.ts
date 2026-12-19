export interface MenuShowcaseModule {
    id: string
    eyebrow: string
    title: string
    subtitle: string
    description: string
    highlights: string[]
    statLabel: string
    statValue: string
    accentHex: string
    glowHex: string
    to: string
    ctaLabel: string
    requiresAuth?: boolean
    iconKey: 'decks' | 'combos' | 'meta' | 'league' | 'market'
}

export interface TelemetryProof {
    id: string
    tag: string
    metric: string
    title: string
    description: string
    cardBadge: string
    cardGlyph: string
    accentHex: string
    glowHex: string
    to: string
}

export interface WorkflowStep {
    number: 1 | 2 | 3 | 4
    kicker: string
    title: string
    description: string
    accentHex: string
}

export interface AccessPillar {
    id: string
    title: string
    tag: string
    priceOrBadge: string
    summary: string
    bullets: string[]
    accentHex: string
    to: string
    ctaLabel: string
    tileIndex: number
}

export const MENU_SHOWCASE_MODULES: MenuShowcaseModule[] = [
    {
        id: 'my-decks',
        eyebrow: '01 · WORKSPACE MODULE',
        title: 'My Decks',
        subtitle: 'Deck Studio, Role Tagging & Opening Hand Math',
        description:
            'Build, import, and tune Main, Extra, and Side decks with real-time legality checks, role spotlights, and exact hypergeometric probabilities.',
        highlights: [
            'Instant Main, Extra & Side card previews with smart autocomplete',
            'Role tagging (Starters, Extenders, Handtraps, Bricks) & ratio bars',
            'Interactive 5-card & 6-card test hands with live combo detection',
        ],
        statLabel: 'Deck Math Engine',
        statValue: 'Exact Hypergeometric',
        accentHex: '#d4af37',
        glowHex: '#f5d26a',
        to: '/decks',
        ctaLabel: 'Open My Decks',
        requiresAuth: true,
        iconKey: 'decks',
    },
    {
        id: 'combo-lab',
        eyebrow: '02 · SIMULATION ENGINE',
        title: 'Combo Lab',
        subtitle: '1,000,000-Hand Monte Carlo Consistency',
        description:
            'Define multi-slot AND/OR combo requirements, bulk-add cards by role tag, and simulate a million opening hands going first or second in milliseconds.',
        highlights: [
            'Multi-slot AND/OR formulas with custom copy thresholds',
            'Going 1st (5-card) and Going 2nd (6-card) probability toggles',
            '5-tier consistency gauge saved directly to your Deck Dashboard',
        ],
        statLabel: 'Monte Carlo Runs',
        statValue: '1,000,000 Hands',
        accentHex: '#38bdf8',
        glowHex: '#7dd3fc',
        to: '/decks',
        ctaLabel: 'Launch Combo Lab',
        requiresAuth: true,
        iconKey: 'combos',
    },
    {
        id: 'meta-report',
        eyebrow: '03 · FORMAT INTELLIGENCE',
        title: 'Meta Report',
        subtitle: 'Live Top-Cut Shares & Archetype Breakdown',
        description:
            'Track the competitive landscape with an artwork-powered meta donut, 10-week event cadence heatmap, top rankers, and searchable tournament registry.',
        highlights: [
            'Interactive card-art Meta Distribution chart with live shares',
            'Filter by Format (Advance / Edison / Genesys), Month, or Event',
            'Top Rankers leaderboard and full tournament placement registry',
        ],
        statLabel: 'Format Coverage',
        statValue: 'Live Top Cuts',
        accentHex: '#a78bfa',
        glowHex: '#c4b5fd',
        to: '/meta-report',
        ctaLabel: 'Explore Meta Report',
        iconKey: 'meta',
    },
    {
        id: 'league',
        eyebrow: '04 · SEASONAL CIRCUIT',
        title: 'Competitive League',
        subtitle: 'Standings, Podiums & Event History',
        description:
            'Follow every point across seasonal circuits with decimal-precision scoring, top-3 podium spotlights, and expandable round-by-round event archives.',
        highlights: [
            'Live seasonal leaderboard with Top-3 Podium & player card avatars',
            'Decimal-precision point calculation for participation & top cuts',
            'Full expandable tournament history synced with Meta Report',
        ],
        statLabel: 'Circuit Tracking',
        statValue: 'Real-Time Points',
        accentHex: '#34d399',
        glowHex: '#6ee7b7',
        to: '/league',
        ctaLabel: 'View League Standings',
        iconKey: 'league',
    },
    {
        id: 'market',
        eyebrow: '05 · COMMUNITY TRADE HUB',
        title: 'Marketplace',
        subtitle: 'Singles, Deck Cores & Active Buy Requests',
        description:
            'Post cards for sale or publish multi-card buy lists with rarity filters and instant one-tap WhatsApp contact directly with verified duelists.',
        highlights: [
            'Dedicated For Sale & Buying boards with live card search',
            'Multi-card buy-list builder with automatic card art previews',
            'Direct WhatsApp trade connect and owner-protected listings',
        ],
        statLabel: 'Trade Network',
        statValue: 'Direct P2P',
        accentHex: '#fb923c',
        glowHex: '#fdba74',
        to: '/market',
        ctaLabel: 'Browse Market',
        iconKey: 'market',
    },
]

export const TELEMETRY_PROOFS: TelemetryProof[] = [
    {
        id: 'monte-carlo',
        tag: 'COMBO ENGINE',
        metric: '1M',
        title: 'Hands Simulated Per Line',
        description:
            'Stress-test 2-card and 3-card combos across one million randomized opening hands before round one ever starts.',
        cardBadge: 'SIMULATION',
        cardGlyph: '1M',
        accentHex: '#60a5fa',
        glowHex: '#3b82f6',
        to: '/decks',
    },
    {
        id: 'starter-math',
        tag: 'HYPERGEOMETRIC',
        metric: '85.4%',
        title: 'Target Starter Consistency',
        description:
            'Exact combinatorial math reveals the exact sweet spot between starters, extenders, handtraps, and zero-brick ratios.',
        cardBadge: 'CONSISTENCY',
        cardGlyph: '85%',
        accentHex: '#34d399',
        glowHex: '#10b981',
        to: '/decks',
    },
    {
        id: 'format-intel',
        tag: 'META & LEAGUE',
        metric: '360°',
        title: 'Competitive Format Visibility',
        description:
            'Every local top cut, seasonal circuit point, and regional meta shift unified into one dark-obsidian telemetry suite.',
        cardBadge: 'META INTEL',
        cardGlyph: '360°',
        accentHex: '#f59e0b',
        glowHex: '#d4af37',
        to: '/meta-report',
    },
]

export const WORKFLOW_STEPS: WorkflowStep[] = [
    {
        number: 1,
        kicker: 'Step 01 · Deck Studio',
        title: 'Build your list',
        description:
            'Import or compose your Main, Extra, and Side decks in seconds with smart card autocomplete and automatic copy consolidation.',
        accentHex: '#d4af37',
    },
    {
        number: 2,
        kicker: 'Step 02 · Deck Analysis',
        title: 'Tag every role',
        description:
            'Classify Starters, Extenders, Handtraps, and Bricks to inspect exact Going 1st and Going 2nd opening-hand distributions.',
        accentHex: '#38bdf8',
    },
    {
        number: 3,
        kicker: 'Step 03 · Combo Lab',
        title: 'Simulate a million hands',
        description:
            'Build multi-slot combo lines, benchmark hit rates across 1,000,000 hands, and save winning formulas right to your dashboard.',
        accentHex: '#a78bfa',
    },
    {
        number: 4,
        kicker: 'Step 04 · Meta, League & Market',
        title: 'Compete and climb',
        description:
            'Read the live Meta Report, track your points in the Competitive League, and pick up missing singles in the Community Market.',
        accentHex: '#34d399',
    },
]

export const ACCESS_PILLARS: AccessPillar[] = [
    {
        id: 'builder',
        title: 'Deck Analytics',
        tag: 'My Decks + Combo Lab',
        priceOrBadge: 'Free Account',
        summary: 'Craft tournament-ready lists backed by exact hypergeometric math and 1M-hand simulations.',
        bullets: [
            'Deck Studio with Main / Extra / Side live previews',
            'Role tagging & Going 1st / 2nd probability tables',
            'Saved multi-slot combo lines with live hand tester',
        ],
        accentHex: '#d4af37',
        to: '/decks',
        ctaLabel: 'Open My Decks',
        tileIndex: 0,
    },
    {
        id: 'competitive',
        title: 'Meta & League',
        tag: 'Public Intelligence',
        priceOrBadge: 'Live Telemetry',
        summary: 'Stay ahead of every banlist and local circuit with real tournament shares and seasonal rankings.',
        bullets: [
            'Artwork-based Meta Distribution & 10-week cadence',
            'Top Rankers & searchable placement registry',
            'Seasonal League standings with Top-3 podiums',
        ],
        accentHex: '#a78bfa',
        to: '/meta-report',
        ctaLabel: 'Open Meta Report',
        tileIndex: 2,
    },
    {
        id: 'market',
        title: 'Community Market',
        tag: 'Buy & Sell Singles',
        priceOrBadge: 'Direct Trade',
        summary: 'Finish your side deck before round one by connecting directly with duelists in your community.',
        bullets: [
            'Browse active For Sale singles and complete cores',
            'Post multi-card Buying lists with rarity preferences',
            'Instant WhatsApp connect & owner-locked listings',
        ],
        accentHex: '#fb923c',
        to: '/market',
        ctaLabel: 'Open Market',
        tileIndex: 4,
    },
]
