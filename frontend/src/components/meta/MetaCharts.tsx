import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { EASE_OUT } from '../motion/MotionPrimitives'

export interface DonutDatum {
    name: string
    count: number
    percentage: number
    hex: string
    images: string[]
}

interface InteractiveMetaDonutProps {
    data: DonutDatum[]
    totalEntries: number
    hoveredName: string | null
    onHover: (name: string | null) => void
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
    const rad = ((angleDeg - 90) * Math.PI) / 180
    return {
        x: cx + r * Math.cos(rad),
        y: cy + r * Math.sin(rad),
    }
}

function buildAnnularSectorPath(
    cx: number,
    cy: number,
    rIn: number,
    rOut: number,
    startDeg: number,
    endDeg: number
): string {
    const sweep = Math.min(359.95, Math.max(0.1, endDeg - startDeg))
    const actualEnd = startDeg + sweep
    const largeArc = sweep > 180 ? 1 : 0

    const p1 = polarToCartesian(cx, cy, rOut, startDeg)
    const p2 = polarToCartesian(cx, cy, rOut, actualEnd)
    const p3 = polarToCartesian(cx, cy, rIn, actualEnd)
    const p4 = polarToCartesian(cx, cy, rIn, startDeg)

    return [
        `M ${p1.x.toFixed(3)} ${p1.y.toFixed(3)}`,
        `A ${rOut} ${rOut} 0 ${largeArc} 1 ${p2.x.toFixed(3)} ${p2.y.toFixed(3)}`,
        `L ${p3.x.toFixed(3)} ${p3.y.toFixed(3)}`,
        `A ${rIn} ${rIn} 0 ${largeArc} 0 ${p4.x.toFixed(3)} ${p4.y.toFixed(3)}`,
        'Z',
    ].join(' ')
}

function buildArcPath(
    cx: number,
    cy: number,
    r: number,
    startDeg: number,
    endDeg: number
): string {
    const sweep = Math.min(359.95, Math.max(0.1, endDeg - startDeg))
    const actualEnd = startDeg + sweep
    const largeArc = sweep > 180 ? 1 : 0
    const p1 = polarToCartesian(cx, cy, r, startDeg)
    const p2 = polarToCartesian(cx, cy, r, actualEnd)
    return `M ${p1.x.toFixed(3)} ${p1.y.toFixed(3)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(3)} ${p2.y.toFixed(3)}`
}

function computeSectorBounds(
    cx: number,
    cy: number,
    rIn: number,
    rOut: number,
    startDeg: number,
    endDeg: number
) {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity

    const steps = 16
    for (let i = 0; i <= steps; i++) {
        const angle = startDeg + ((endDeg - startDeg) * i) / steps
        for (const r of [rIn, rOut]) {
            const pt = polarToCartesian(cx, cy, r, angle)
            if (pt.x < minX) minX = pt.x
            if (pt.x > maxX) maxX = pt.x
            if (pt.y < minY) minY = pt.y
            if (pt.y > maxY) maxY = pt.y
        }
    }

    const pad = 1.5
    return {
        x: minX - pad,
        y: minY - pad,
        width: Math.max(12, maxX - minX + pad * 2),
        height: Math.max(12, maxY - minY + pad * 2),
    }
}

export function InteractiveMetaDonut({
    data,
    totalEntries,
    hoveredName,
    onHover,
}: InteractiveMetaDonutProps) {
    const activeItem = useMemo(
        () => data.find((d) => d.name === hoveredName) || null,
        [data, hoveredName]
    )

    const rIn = 22.5
    const rOut = 45.5
    const rAccent = 48.2
    const gapDeg = data.length > 1 ? 1.4 : 0

    const slices = useMemo(() => {
        let currentDeg = 0
        return data.map((item, idx) => {
            const rawSweep = (item.percentage / 100) * 360
            const startDeg = currentDeg + gapDeg / 2
            const endDeg = currentDeg + Math.max(gapDeg + 0.5, rawSweep) - gapDeg / 2
            const midDeg = currentDeg + rawSweep / 2
            currentDeg += rawSweep

            const patternId = `meta-art-${idx}-${item.name.replace(/[^a-zA-Z0-9]/g, '') || 'other'}`
            const bounds = computeSectorBounds(50, 50, rIn, rOut, startDeg, endDeg)
            const labelPos = polarToCartesian(50, 50, (rIn + rOut) / 2, midDeg)
            const hoverShift = polarToCartesian(0, 0, 1.8, midDeg)

            return {
                item,
                patternId,
                sectorPath: buildAnnularSectorPath(50, 50, rIn, rOut, startDeg, endDeg),
                accentPath: buildArcPath(50, 50, rAccent, startDeg, endDeg),
                bounds,
                labelPos,
                hoverShift,
            }
        })
    }, [data, gapDeg])

    return (
        <div className="relative w-full max-w-[340px] aspect-square mx-auto flex items-center justify-center select-none">
            <svg
                viewBox="0 0 100 100"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label="Meta distribution chart with deck artwork"
            >
                <defs>
                    {slices.map(({ item, patternId, bounds }) => {
                        const [img1, img2] = item.images
                        return (
                            <pattern
                                key={patternId}
                                id={patternId}
                                patternUnits="userSpaceOnUse"
                                x="0"
                                y="0"
                                width="100"
                                height="100"
                            >
                                <rect width="100" height="100" fill={item.hex} />
                                {img1 && img2 ? (
                                    <>
                                        <image
                                            href={img1}
                                            x={bounds.x}
                                            y={bounds.y}
                                            width={bounds.width / 2}
                                            height={bounds.height}
                                            preserveAspectRatio="xMidYMid slice"
                                        />
                                        <image
                                            href={img2}
                                            x={bounds.x + bounds.width / 2}
                                            y={bounds.y}
                                            width={bounds.width / 2}
                                            height={bounds.height}
                                            preserveAspectRatio="xMidYMid slice"
                                        />
                                    </>
                                ) : img1 ? (
                                    <image
                                        href={img1}
                                        x={bounds.x}
                                        y={bounds.y}
                                        width={bounds.width}
                                        height={bounds.height}
                                        preserveAspectRatio="xMidYMid slice"
                                    />
                                ) : (
                                    <rect
                                        x={bounds.x}
                                        y={bounds.y}
                                        width={bounds.width}
                                        height={bounds.height}
                                        fill={item.hex}
                                        opacity="0.85"
                                    />
                                )}
                                {/* Subtle dark veil so colors & outer rim stay cohesive */}
                                <rect
                                    width="100"
                                    height="100"
                                    fill="#08080c"
                                    opacity={img1 ? '0.24' : '0.1'}
                                />
                            </pattern>
                        )
                    })}
                </defs>

                {/* Subtle outer ring track */}
                <circle
                    cx="50"
                    cy="50"
                    r={rAccent}
                    fill="transparent"
                    stroke="rgba(255,255,255,0.05)"
                    strokeWidth="1.2"
                />

                {/* Artwork Sectors + Color-Coded Outer Accent Rim */}
                {slices.map(({ item, patternId, sectorPath, accentPath, hoverShift }) => {
                    const isHovered = hoveredName === item.name
                    const isDimmed = hoveredName !== null && !isHovered

                    return (
                        <motion.g
                            key={item.name}
                            initial={{ opacity: 0, scale: 0.94 }}
                            animate={{
                                opacity: isDimmed ? 0.3 : 1,
                                scale: 1,
                                x: isHovered ? hoverShift.x : 0,
                                y: isHovered ? hoverShift.y : 0,
                            }}
                            transition={{ duration: 0.28, ease: EASE_OUT }}
                            style={{ transformOrigin: '50px 50px' }}
                            onMouseEnter={() => onHover(item.name)}
                            onMouseLeave={() => onHover(null)}
                            className="cursor-pointer"
                        >
                            {/* Deck artwork slice */}
                            <path
                                d={sectorPath}
                                fill={`url(#${patternId})`}
                                stroke={isHovered ? item.hex : '#0b0b11'}
                                strokeWidth={isHovered ? '1.1' : '0.8'}
                                style={{
                                    filter: isHovered
                                        ? `drop-shadow(0 0 8px ${item.hex}66)`
                                        : 'none',
                                }}
                            />

                            {/* Crisp outer color accent matching the breakdown bar */}
                            <path
                                d={accentPath}
                                fill="transparent"
                                stroke={item.hex}
                                strokeWidth={isHovered ? '2.4' : '1.6'}
                                strokeLinecap="round"
                            />
                        </motion.g>
                    )
                })}

                {/* Clean Inner Dark Disc */}
                <circle
                    cx="50"
                    cy="50"
                    r={rIn - 0.6}
                    fill="#0d0d13"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="0.6"
                />
            </svg>

            {/* Uncluttered % pills ONLY on slices large enough (>= 12%) so labels never collide */}
            {slices.map(({ item, labelPos }) => {
                if (item.percentage < 12) return null
                const isHovered = hoveredName === item.name
                const isDimmed = hoveredName !== null && !isHovered

                return (
                    <div
                        key={`pct-${item.name}`}
                        className={`absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 transition-opacity duration-200 ${
                            isDimmed ? 'opacity-25' : 'opacity-100'
                        }`}
                        style={{
                            left: `${labelPos.x}%`,
                            top: `${labelPos.y}%`,
                        }}
                    >
                        <span
                            className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold tabular-nums backdrop-blur-md border transition-colors ${
                                isHovered
                                    ? 'bg-black/85 text-white border-primary/60'
                                    : 'bg-black/70 text-white/95 border-white/15'
                            }`}
                        >
                            {Math.round(item.percentage)}%
                        </span>
                    </div>
                )
            })}

            {/* Clean Dynamic Center Readout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-12">
                {activeItem ? (
                    <>
                        <span
                            className="w-2 h-2 rounded-full mb-1"
                            style={{ backgroundColor: activeItem.hex }}
                        />
                        <span className="font-mono text-2xl font-bold text-white tabular-nums leading-none">
                            {activeItem.percentage.toFixed(1)}%
                        </span>
                        <span className="text-[11px] font-semibold text-slate-200 mt-1 truncate max-w-[125px]">
                            {activeItem.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 mt-0.5 tabular-nums">
                            {activeItem.count} {activeItem.count === 1 ? 'entry' : 'entries'}
                        </span>
                    </>
                ) : (
                    <>
                        <span className="font-mono text-3xl font-bold text-white tabular-nums leading-none">
                            {totalEntries}
                        </span>
                        <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-500 mt-1.5">
                            Top Entries
                        </span>
                        {data[0] && (
                            <span className="text-[11px] text-primary font-medium mt-1 truncate max-w-[125px]">
                                #1 {data[0].name}
                            </span>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}

interface HeatmapTournament {
    id: string
    name: string
    date: string
    results: unknown[]
}

interface MetaActivityHeatmapProps {
    tournaments: HeatmapTournament[]
}

export function MetaActivityHeatmap({ tournaments }: MetaActivityHeatmapProps) {
    const { cells, totalEvents, maxCount, rangeLabel } = useMemo(() => {
        const parsed = tournaments
            .map((t) => ({
                ...t,
                parsedDate: new Date(t.date),
            }))
            .filter((t) => !Number.isNaN(t.parsedDate.getTime()))

        const anchor =
            parsed.length > 0
                ? new Date(Math.max(...parsed.map((t) => t.parsedDate.getTime())))
                : new Date()

        const totalDays = 70
        const endDay = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())
        const startDay = new Date(endDay)
        startDay.setDate(startDay.getDate() - (totalDays - 1))

        const dayMap = new Map<string, { entries: number; events: string[] }>()
        parsed.forEach((t) => {
            const key = `${t.parsedDate.getFullYear()}-${String(t.parsedDate.getMonth() + 1).padStart(2, '0')}-${String(t.parsedDate.getDate()).padStart(2, '0')}`
            const existing = dayMap.get(key) || { entries: 0, events: [] }
            existing.entries += t.results?.length || 1
            existing.events.push(t.name)
            dayMap.set(key, existing)
        })

        const builtCells: Array<{
            key: string
            label: string
            entries: number
            events: string[]
        }> = []

        let peak = 0
        for (let i = 0; i < totalDays; i++) {
            const d = new Date(startDay)
            d.setDate(startDay.getDate() + i)
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
            const info = dayMap.get(key) || { entries: 0, events: [] }
            if (info.entries > peak) peak = info.entries
            builtCells.push({
                key,
                label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
                entries: info.entries,
                events: info.events,
            })
        }

        const startStr = startDay.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
        const endStr = endDay.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })

        return {
            cells: builtCells,
            totalEvents: parsed.length,
            maxCount: peak,
            rangeLabel: startStr === endStr ? endStr : `${startStr} – ${endStr}`,
        }
    }, [tournaments])

    const getLevelClass = (entries: number) => {
        if (entries === 0) return 'bg-white/[0.04] border-white/[0.04]'
        const ratio = maxCount > 0 ? entries / maxCount : 1
        if (ratio >= 0.75) return 'bg-primary border-primary/60 shadow-[0_0_8px_rgba(212,175,55,0.4)]'
        if (ratio >= 0.45) return 'bg-primary/65 border-primary/40'
        return 'bg-primary/30 border-primary/25'
    }

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                <span>{rangeLabel}</span>
                <span className="text-slate-400 tabular-nums">
                    {totalEvents} {totalEvents === 1 ? 'event' : 'events'}
                </span>
            </div>

            <div className="grid grid-cols-10 gap-1.5">
                {cells.map((cell) => (
                    <div
                        key={cell.key}
                        title={
                            cell.entries > 0
                                ? `${cell.label}: ${cell.entries} entries (${cell.events.join(', ')})`
                                : `${cell.label}: No events`
                        }
                        className={`aspect-square rounded-[4px] border transition-transform duration-150 hover:scale-125 ${getLevelClass(
                            cell.entries
                        )}`}
                    />
                ))}
            </div>

            <div className="flex items-center justify-between pt-1 text-[10px] font-mono text-slate-500">
                <span>Activity density</span>
                <div className="flex items-center gap-1">
                    <span>Less</span>
                    <span className="w-2.5 h-2.5 rounded-[3px] bg-white/[0.04] border border-white/[0.06]" />
                    <span className="w-2.5 h-2.5 rounded-[3px] bg-primary/30" />
                    <span className="w-2.5 h-2.5 rounded-[3px] bg-primary/65" />
                    <span className="w-2.5 h-2.5 rounded-[3px] bg-primary" />
                    <span>More</span>
                </div>
            </div>
        </div>
    )
}
