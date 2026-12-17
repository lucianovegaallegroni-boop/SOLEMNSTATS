import type { LucideIcon } from 'lucide-react'
import {
    BarChart3,
    Home,
    Layers,
    Radar,
    Store,
    Trophy,
} from 'lucide-react'

export interface NavItem {
    to: string
    label: string
    icon: LucideIcon
    group: 'workspace' | 'competitive' | 'admin'
    private?: boolean
    adminOnly?: boolean
    matchPrefixes?: string[]
}

export const NAV_ITEMS: NavItem[] = [
    {
        to: '/',
        label: 'Home',
        icon: Home,
        group: 'workspace',
    },
    {
        to: '/decks',
        label: 'My Decks',
        icon: Layers,
        group: 'workspace',
        private: true,
        matchPrefixes: ['/import', '/dashboard', '/edit-deck', '/combos', '/combo'],
    },
    {
        to: '/meta-report',
        label: 'Meta Report',
        icon: BarChart3,
        group: 'competitive',
    },
    {
        to: '/league',
        label: 'League',
        icon: Trophy,
        group: 'competitive',
    },
    {
        to: '/market',
        label: 'Market',
        icon: Store,
        group: 'competitive',
    },
    {
        to: '/lobby',
        label: 'Duel Lobby',
        icon: Radar,
        group: 'admin',
        adminOnly: true,
        matchPrefixes: ['/duel-simulator'],
    },
]

export function isNavItemActive(item: NavItem, pathname: string): boolean {
    if (item.to === '/') return pathname === '/'
    if (pathname === item.to || pathname.startsWith(`${item.to}/`)) return true
    if (item.matchPrefixes) {
        return item.matchPrefixes.some(
            (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
        )
    }
    return false
}

export function isTopbarRoute(pathname: string): boolean {
    return pathname === '/' || pathname === '/login'
}

export function getPageTitle(pathname: string): string {
    if (pathname === '/') return 'Home'
    if (pathname === '/login') return 'Sign In'
    if (pathname === '/profile') return 'Profile'
    if (pathname === '/import') return 'Create Deck'
    if (pathname.startsWith('/dashboard')) return 'Deck Analysis'
    if (pathname.startsWith('/edit-deck')) return 'Edit Deck'
    if (pathname.startsWith('/combos') || pathname === '/combo') return 'Combos'
    if (pathname.startsWith('/duel-simulator')) return 'Duel Simulator'
    const matched = NAV_ITEMS.find((item) => isNavItemActive(item, pathname))
    return matched ? matched.label : 'SolemnStats'
}
