import * as THREE from 'three'

export interface DuelDiskRig {
    root: THREE.Group
    bladePivot: THREE.Group
    deckTopAnchor: THREE.Object3D
    zoneGlowMaterials: THREE.MeshStandardMaterial[]
    /** Card zones, elbow -> hand. Local +Y points to the hub, +Z out of the disk. */
    zoneMeshes: THREE.Mesh[]
    lpGlowMat: THREE.MeshBasicMaterial
}

export interface DrawnCardRig {
    group: THREE.Group
    haloSprite: THREE.Sprite
    edgeMat: THREE.MeshStandardMaterial
}

/**
 * Card zone art plus a matching emissive mask: sky-blue stage with notched outer corners,
 * crimson arrow pointing away from the hub, and light strips between neighboring zones.
 */
function createCardZoneTextures() {
    const w = 256
    const h = 376

    const draw = (paint: (ctx: CanvasRenderingContext2D) => void) => {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        paint(canvas.getContext('2d')!)
        const tex = new THREE.CanvasTexture(canvas)
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = 8
        return tex
    }

    const stage = (ctx: CanvasRenderingContext2D) => {
        ctx.beginPath()
        ctx.moveTo(14, 10)
        ctx.lineTo(w - 14, 10)
        ctx.lineTo(w - 14, h - 112)
        ctx.lineTo(w - 44, h - 112)
        ctx.lineTo(w - 44, h - 62)
        ctx.lineTo(w - 66, h - 62)
        ctx.lineTo(w - 66, h - 10)
        ctx.lineTo(66, h - 10)
        ctx.lineTo(66, h - 62)
        ctx.lineTo(44, h - 62)
        ctx.lineTo(44, h - 112)
        ctx.lineTo(14, h - 112)
        ctx.closePath()
    }

    const map = draw((ctx) => {
        ctx.fillStyle = '#d9dfe6'
        ctx.fillRect(0, 0, w, h)
        stage(ctx)
        const grad = ctx.createLinearGradient(0, 0, w, h)
        grad.addColorStop(0, '#2fb1e0')
        grad.addColorStop(1, '#0f7db5')
        ctx.fillStyle = grad
        ctx.fill()
        ctx.lineWidth = 5
        ctx.strokeStyle = '#0a4d74'
        ctx.stroke()

        // Glass reflection
        ctx.save()
        stage(ctx)
        ctx.clip()
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
        ctx.beginPath()
        ctx.moveTo(w * 0.62, 0)
        ctx.lineTo(w * 0.86, 0)
        ctx.lineTo(w * 0.3, h)
        ctx.lineTo(w * 0.06, h)
        ctx.closePath()
        ctx.fill()
        ctx.restore()

        ctx.beginPath()
        ctx.moveTo(w * 0.5 - 36, h * 0.4)
        ctx.lineTo(w * 0.5 + 36, h * 0.4)
        ctx.lineTo(w * 0.5, h * 0.4 + 58)
        ctx.closePath()
        ctx.fillStyle = '#d51f2b'
        ctx.fill()
        ctx.lineWidth = 5
        ctx.strokeStyle = '#6d0a12'
        ctx.stroke()
    })

    const glow = draw((ctx) => {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        stage(ctx)
        ctx.fillStyle = '#1c1c1c'
        ctx.fill()
    })

    return { map, glow }
}

/** Paper edges of the stacked deck: fine lines so the side reads as ~40 separate cards. */
function createCardStackEdgeTexture() {
    const canvas = document.createElement('canvas')
    canvas.width = 8
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    for (let y = 0; y < 128; y++) {
        ctx.fillStyle = y % 4 === 0 ? '#8d7b5c' : y % 4 === 2 ? '#efe3c8' : '#d8c8a4'
        ctx.fillRect(0, y, 8, 1)
    }
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
}

function createLpDisplayTexture(lpText = '8000') {
    const w = 256
    const h = 96
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!

    ctx.fillStyle = '#07080d'
    ctx.fillRect(0, 0, w, h)

    ctx.strokeStyle = '#334155'
    ctx.lineWidth = 6
    ctx.strokeRect(3, 3, w - 6, h - 6)

    ctx.shadowColor = '#8b6cff'
    ctx.shadowBlur = 16
    ctx.fillStyle = '#f1ecff'
    ctx.font = '700 58px "JetBrains Mono", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(lpText, w / 2, h / 2 + 4)

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
}

function createGlowSpriteTexture(innerHex: string, outerHex: string) {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')!
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    grad.addColorStop(0, `${innerHex}ee`)
    grad.addColorStop(0.32, `${outerHex}88`)
    grad.addColorStop(0.68, `${outerHex}22`)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
}

type Point = [number, number]

/** Beveled plate from a polygon with softened corners. Front face ends up at z = depth + bevel. */
function createPlate(points: Point[], radius: number, depth: number, bevel: number, hole?: Point[]) {
    const trace = (path: THREE.Path, pts: Point[], r: number) => {
        pts.forEach((pt, i) => {
            const cur = new THREE.Vector2(...pt)
            const prev = new THREE.Vector2(...pts[(i + pts.length - 1) % pts.length])
            const next = new THREE.Vector2(...pts[(i + 1) % pts.length])
            const from = cur.clone().add(prev.sub(cur).setLength(r))
            const to = cur.clone().add(next.sub(cur).setLength(r))
            if (i === 0) path.moveTo(from.x, from.y)
            else path.lineTo(from.x, from.y)
            path.quadraticCurveTo(cur.x, cur.y, to.x, to.y)
        })
        path.closePath()
    }
    const shape = new THREE.Shape()
    trace(shape, points, radius)
    if (hole) {
        const inner = new THREE.Path()
        trace(inner, hole, radius * 0.6)
        shape.holes.push(inner)
    }
    return new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevel > 0,
        bevelSegments: 3,
        bevelSize: bevel,
        bevelThickness: bevel,
        curveSegments: 6,
    })
}

function rect(w: number, h: number): Point[] {
    return [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
    ]
}

/**
 * Battle City Duel Disk (the model Yugi wears), following the anime design sheets.
 *
 * Disk space, as seen looking at the BACK of the left hand with the fingers up:
 * +Y toward the hand, -X toward the pinky side, +Z out of the back of the arm.
 * - Round white hub on the back of the wrist, crimson core and graveyard "claw"
 * - LP counter bar across the core; it reads upright when the arm is held across the body
 * - Deck tray sticking out toward the hand, so cards are drawn past the fist
 * - V blade on the pinky side: 2 zones toward the hand, 3 toward the elbow
 */
export function createBattleCityDuelDisk(): DuelDiskRig {
    const root = new THREE.Group()
    const texLoader = new THREE.TextureLoader()

    const cardBackTex = texLoader.load('/cards/card-back.jpg')
    cardBackTex.colorSpace = THREE.SRGBColorSpace
    cardBackTex.anisotropy = 8

    const whiteMat = new THREE.MeshPhysicalMaterial({
        color: '#b3bbc7',
        metalness: 0.12,
        roughness: 0.36,
        clearcoat: 0.2,
        clearcoatRoughness: 0.35,
        envMapIntensity: 1,
    })
    const greyMat = new THREE.MeshStandardMaterial({
        color: '#8d96a5',
        metalness: 0.55,
        roughness: 0.38,
        envMapIntensity: 1.8,
    })
    const darkMat = new THREE.MeshStandardMaterial({
        color: '#1a1d27',
        metalness: 0.3,
        roughness: 0.5,
        envMapIntensity: 1.4,
    })
    const crimsonMat = new THREE.MeshPhysicalMaterial({
        color: '#b3121f',
        emissive: '#3d0509',
        emissiveIntensity: 0.3,
        metalness: 0.15,
        roughness: 0.5,
        specularIntensity: 0.5,
        clearcoat: 0.15,
        clearcoatRoughness: 0.35,
        envMapIntensity: 0.8,
    })
    const panelMat = new THREE.MeshStandardMaterial({
        color: '#4a5870',
        metalness: 0.3,
        roughness: 0.55,
    })
    const blueGlassMat = new THREE.MeshPhysicalMaterial({
        color: '#1187c4',
        emissive: '#0b5f96',
        emissiveIntensity: 0.45,
        roughness: 0.4,
        clearcoat: 0.3,
        envMapIntensity: 1,
    })

    const add = (
        parent: THREE.Object3D,
        geo: THREE.BufferGeometry,
        mat: THREE.Material | THREE.Material[],
        x = 0,
        y = 0,
        z = 0
    ) => {
        const mesh = new THREE.Mesh(geo, mat)
        mesh.position.set(x, y, z)
        parent.add(mesh)
        return mesh
    }
    const lathe = (pts: Point[]) =>
        new THREE.LatheGeometry(
            pts.map(([r, y]) => new THREE.Vector2(r, y)),
            72
        )

    // =========================================================================
    // 1. ARM CLAMP: closed sleeve around the wrist. Its rims curl into the arm (no gap).
    // =========================================================================
    const clamp = new THREE.Group()
    clamp.position.set(-0.07, 0, 0.01)
    clamp.scale.z = 0.95
    root.add(clamp)
    add(clamp, lathe([[0.2, -0.35], [0.268, -0.34], [0.274, -0.31], [0.218, 0.12], [0.205, 0.15], [0.15, 0.155]]), greyMat)
    add(clamp, lathe([[0.262, -0.345], [0.281, -0.338], [0.283, -0.3], [0.268, -0.292]]), whiteMat)

    // Clasp on the palm side
    add(clamp, createPlate(rect(0.17, 0.3), 0.02, 0.05, 0.008), whiteMat, 0.01, -0.1, -0.285)
    add(clamp, createPlate(rect(0.11, 0.2), 0.012, 0.012, 0.003), greyMat, 0.01, -0.1, -0.302)
    add(clamp, createPlate(rect(0.05, 0.035), 0.006, 0.014, 0.003), crimsonMat, 0.01, -0.1, -0.316)
    ;[-0.215, 0.015].forEach((y) =>
        add(clamp, createPlate(rect(0.075, 0.018), 0.004, 0.012, 0.002), darkMat, 0.01, y, -0.299)
    )

    // =========================================================================
    // 2. HUB: white ring, dark switches on the outer rim, blue display windows
    // =========================================================================
    const disk = new THREE.Group()
    disk.position.set(-0.03, 0, 0.238)
    root.add(disk)

    const disc = (pts: Point[], mat: THREE.Material) => {
        const mesh = add(disk, lathe(pts), mat)
        mesh.rotation.x = Math.PI / 2
        return mesh
    }
    disc([[0, -0.03], [0.22, -0.03], [0.25, -0.012], [0.255, 0.02], [0.24, 0.042], [0.2, 0.056], [0.186, 0.056], [0.182, 0.046], [0, 0.046]], whiteMat)
    disc([[0.2535, 0.004], [0.2565, 0.004], [0.2565, 0.009], [0.2535, 0.009]], darkMat)

    const switchGeo = createPlate(rect(0.032, 0.05), 0.005, 0.03, 0.004)
    for (let i = -2; i <= 2; i++) {
        const a = i * 0.46
        const knob = add(disk, switchGeo, darkMat, Math.cos(a) * 0.244, Math.sin(a) * 0.244, 0.012)
        knob.rotation.z = a
    }
    ;[0.06, -1.14].forEach((start) => {
        const ringWindow = new THREE.RingGeometry(0.128, 0.17, 32, 1, start, 1.08)
        add(disk, ringWindow, blueGlassMat, 0, 0, 0.0475)
    })

    // =========================================================================
    // 3. DECK TRAY toward the hand, deck lying card-backs up
    // =========================================================================
    const trayPts: Point[] = [[-0.095, 0.02], [0.095, 0.02], [0.095, 0.33], [0.055, 0.385], [-0.055, 0.385], [-0.095, 0.33]]
    add(disk, createPlate(trayPts, 0.012, 0.03, 0.007), whiteMat, 0, 0, 0.0)
    ;[-1, 1].forEach((side) =>
        add(disk, createPlate(rect(0.016, 0.22), 0.005, 0.034, 0.004), whiteMat, side * 0.084, 0.205, 0.034)
    )

    const cardW = 0.13
    const cardH = 0.19
    const stackD = 0.05
    const deckGroup = new THREE.Group()
    deckGroup.position.set(0, 0.235, 0.037)
    disk.add(deckGroup)
    const edgeTex = createCardStackEdgeTexture()
    const edgeXTex = edgeTex.clone()
    edgeXTex.center.set(0.5, 0.5)
    edgeXTex.rotation = Math.PI / 2
    const paper = { roughness: 0.7, metalness: 0 }
    const edgeYMat = new THREE.MeshStandardMaterial({ map: edgeTex, ...paper })
    const edgeXMat = new THREE.MeshStandardMaterial({ map: edgeXTex, ...paper })
    const deckTopMat = new THREE.MeshStandardMaterial({
        map: cardBackTex,
        roughness: 0.4,
        metalness: 0.05,
        envMapIntensity: 1.4,
    })
    add(
        deckGroup,
        new THREE.BoxGeometry(cardW, cardH, stackD),
        [edgeXMat, edgeXMat, edgeYMat, edgeYMat, deckTopMat, edgeYMat],
        0,
        0,
        stackD / 2
    )

    // Draw anchor on top of the deck. Its +Y points from the fist to the elbow: the direction
    // the drawing hand's fingers point when they take the card by its free end.
    const deckTopAnchor = new THREE.Object3D()
    deckTopAnchor.position.set(0, 0, stackD + 0.002)
    deckTopAnchor.rotation.z = Math.PI
    deckGroup.add(deckTopAnchor)

    // =========================================================================
    // 4. CRIMSON CORE + graveyard claw reaching over the blade
    // =========================================================================
    disc([[0.126, 0.04], [0.126, 0.072], [0.114, 0.086], [0, 0.09]], crimsonMat)
    const clawPts: Point[] = [
        [0.0, 0.1], [-0.15, 0.088], [-0.215, 0.158], [-0.325, 0.142], [-0.365, 0.07], [-0.262, 0.046],
        [-0.262, -0.046], [-0.365, -0.07], [-0.325, -0.142], [-0.215, -0.158], [-0.15, -0.088], [0.0, -0.1],
    ]
    add(disk, createPlate(clawPts, 0.014, 0.05, 0.01), crimsonMat, 0, 0, 0.018)
    add(disk, new THREE.BoxGeometry(0.1, 0.1, 0.02), darkMat, -0.29, 0, 0.03)
    // Duelist search shield: white pointer with a dark arrow
    const shieldPts: Point[] = [[-0.175, 0.034], [-0.175, -0.034], [-0.305, -0.02], [-0.318, 0], [-0.305, 0.02]]
    add(disk, createPlate(shieldPts, 0.006, 0.016, 0.004), whiteMat, 0, 0, 0.074)
    add(disk, createPlate([[-0.19, 0.02], [-0.19, -0.02], [-0.292, 0]], 0.003, 0.003, 0.001), darkMat, 0, 0, 0.094)

    // =========================================================================
    // 5. LP COUNTER BAR along the arm, across the core
    // =========================================================================
    const bar = new THREE.Group()
    bar.position.set(0.012, -0.005, 0.084)
    bar.rotation.z = -Math.PI / 2 // local +X -> elbow, local +Y -> away from the blade
    disk.add(bar)
    const barPts: Point[] = [[-0.15, -0.028], [-0.135, -0.04], [0.15, -0.04], [0.165, -0.03], [0.165, 0.03], [0.15, 0.04], [-0.135, 0.04], [-0.15, 0.028]]
    add(bar, createPlate(barPts, 0.005, 0.026, 0.005), whiteMat)
    add(bar, createPlate(rect(0.036, 0.048), 0.005, 0.004, 0.002), crimsonMat, -0.118, 0, 0.031)
    add(bar, createPlate(rect(0.176, 0.056), 0.005, 0.002, 0.001), darkMat, 0.002, 0, 0.031)
    const lpGlowMat = new THREE.MeshBasicMaterial({ map: createLpDisplayTexture('8000') })
    add(bar, new THREE.PlaneGeometry(0.168, 0.05), lpGlowMat, 0.002, 0, 0.0355)

    // =========================================================================
    // 6. BLADE: two wings meeting in a V. bladePivot's X axis runs along the arm.
    // =========================================================================
    const bladeMount = new THREE.Group()
    bladeMount.position.set(-0.235, 0, -0.012)
    bladeMount.rotation.z = -Math.PI / 2
    disk.add(bladeMount)
    const bladePivot = new THREE.Group()
    bladeMount.add(bladePivot)
    const blade = new THREE.Group()
    blade.rotation.z = Math.PI / 2
    bladePivot.add(blade)

    const zoneTex = createCardZoneTextures()
    const pitch = 0.172
    const width = 0.31
    const zoneGeo = new THREE.PlaneGeometry(pitch, 0.25)
    const zoneGlowMaterials: THREE.MeshStandardMaterial[] = []
    const zoneMeshes: THREE.Mesh[] = []

    /** dir: +1 = wing toward the hand, -1 = toward the elbow. sweep: how far it bends back to the arm. */
    const buildWing = (dir: 1 | -1, zones: number, sweep: number) => {
        const wing = new THREE.Group()
        wing.rotation.z = -dir * sweep
        blade.add(wing)

        // (along, outward) -> wing plane. The root edge is mitered so both wings share one seam.
        const at = (along: number, out: number): Point => [-out, dir * along]
        const miter = Math.tan(sweep)
        const start = 0.012
        const len = start + zones * pitch
        const order = (pts: Point[]) => (dir === 1 ? pts : pts.reverse())
        const outline = order([
            at(0, 0),
            at(-width * miter, width),
            at(len + 0.035, width),
            at(len + 0.2, 0.0),
        ])
        const inset = order([
            at(start - 0.027 * miter, 0.027),
            at(start - (width - 0.027) * miter, width - 0.027),
            at(len + 0.016, width - 0.027),
            at(len + 0.15, 0.027),
        ])
        add(wing, createPlate(outline, 0.004, 0.03, 0.006), whiteMat, 0, 0, -0.018)
        add(wing, createPlate(outline, 0.004, 0.012, 0.003, inset), whiteMat, 0, 0, 0.018)

        // Underside: recessed panel with ribs fanning out from the hinge
        add(wing, createPlate(inset.map(([x, y]): Point => [x, y]), 0.004, 0.004, 0), panelMat, 0, 0, -0.0285)
        const tipAlong = len + 0.15
        const ribEnds: Point[] = []
        for (let i = 0; i <= zones; i++) ribEnds.push([start + pitch * i, width - 0.03])
        ribEnds.push([(len + 0.016 + tipAlong) / 2, width / 2])
        ribEnds.forEach(([along, out]) => {
            const [x, y] = at(along, out)
            const rib = add(wing, new THREE.BoxGeometry(Math.hypot(x, y), 0.009, 0.006), whiteMat, x / 2, y / 2, -0.03)
            rib.rotation.z = Math.atan2(y, x)
        })

        for (let i = 0; i < zones; i++) {
            const along = start + pitch * (i + 0.5)
            const mat = new THREE.MeshStandardMaterial({
                map: zoneTex.map,
                emissiveMap: zoneTex.glow,
                emissive: new THREE.Color('#ffe45c'),
                emissiveIntensity: 0.28,
                roughness: 0.6,
                metalness: 0,
                envMapIntensity: 0.6,
            })
            zoneGlowMaterials.push(mat)
            const [x, y] = at(along, width / 2)
            const zone = add(wing, zoneGeo, mat, x, y, 0.0205)
            zoneMeshes.push(zone)
            zone.rotation.z = -Math.PI / 2 // arrow points away from the hub

            // Spell/Trap slot on the inner rim, blue activation switch on the outer edge
            const [sx, sy] = at(along, 0.0135)
            add(wing, new THREE.BoxGeometry(0.006, pitch * 0.72, 0.004), darkMat, sx, sy, 0.0335)
            const [ox, oy] = at(along, width)
            add(wing, new THREE.BoxGeometry(0.026, pitch * 0.5, 0.026), blueGlassMat, ox, oy, 0.002)
        }
    }
    const hinge = add(blade, new THREE.CylinderGeometry(0.075, 0.085, 0.022, 40), crimsonMat, 0, 0, -0.032)
    hinge.rotation.x = -Math.PI / 2
    // Elbow wing first, from its tip inward, so zone indices run continuously elbow -> hand
    buildWing(-1, 3, 0.15)
    zoneGlowMaterials.reverse()
    zoneMeshes.reverse()
    buildWing(1, 2, 0.24)

    return {
        root,
        bladePivot,
        deckTopAnchor,
        zoneGlowMaterials,
        zoneMeshes,
        lpGlowMat,
    }
}

/**
 * Navy school-jacket sleeve. Gives the arm a natural continuation past the model's cut end.
 * Forearm bone space: the cuff opens at `cuffY` and the sleeve runs down toward the elbow.
 */
export function createJacketSleeve(cuffY: number): THREE.Group {
    const group = new THREE.Group()
    const cloth = new THREE.MeshStandardMaterial({
        color: '#1d2c5e',
        roughness: 0.92,
        metalness: 0,
        side: THREE.DoubleSide,
    })
    const length = 2.4
    const geo = new THREE.CylinderGeometry(0.214, 0.32, length, 72, 90, true)
    const pos = geo.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i)
        const y = pos.getY(i)
        const z = pos.getZ(i)
        const angle = Math.atan2(z, x)
        const down = length / 2 - y
        // Soft diagonal folds, fading out at the cuff so the opening stays clean
        const fold =
            (Math.sin(down * 17 + Math.sin(angle * 2) * 1.6) * 0.5 +
                Math.sin(down * 9 - angle * 2 + 1.3) * 0.5) *
            0.013 *
            Math.min(1, down * 5)
        const k = 1 + fold / Math.hypot(x, z)
        pos.setXYZ(i, x * k, y, z * k)
    }
    geo.computeVertexNormals()
    const tube = new THREE.Mesh(geo, cloth)
    tube.position.set(0.017, cuffY - length / 2, 0)
    group.add(tube)

    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.214, 0.011, 12, 72), cloth)
    hem.rotation.x = Math.PI / 2
    hem.position.set(0.017, cuffY, 0)
    group.add(hem)
    return group
}

/**
 * Creates a crisp 3D double-sided card from its full front scan
 * (exact 59:86 Yu-Gi-Oh! TCG ratio) with metallic gold edges & radiant reveal aura.
 */
export function createDuelCard(
    frontUrl: string,
    haloColors: [string, string] = ['#ffe699', '#d946ef']
): DrawnCardRig {
    const group = new THREE.Group()
    const loader = new THREE.TextureLoader()

    const frontTex = loader.load(frontUrl)
    frontTex.colorSpace = THREE.SRGBColorSpace
    frontTex.anisotropy = 8

    const backTex = loader.load('/cards/card-back.jpg')
    backTex.colorSpace = THREE.SRGBColorSpace
    backTex.anisotropy = 8

    // Exact 59:86 Yu-Gi-Oh! card proportions
    const cardW = 0.59
    const cardH = 0.86
    const cardD = 0.014

    const edgeMat = new THREE.MeshStandardMaterial({
        color: '#f5d26a',
        metalness: 0.88,
        roughness: 0.2,
        emissive: '#d4af37',
        emissiveIntensity: 0.55,
    })

    // Crisp, saturated, unwashed card face (never blown out by keyLight!)
    const frontMat = new THREE.MeshBasicMaterial({
        map: frontTex,
        color: new THREE.Color('#eae4e9'),
    })

    const backMat = new THREE.MeshStandardMaterial({
        map: backTex,
        roughness: 0.42,
        metalness: 0.08,
    })

    const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(cardW, cardH, cardD), [
        edgeMat,
        edgeMat,
        edgeMat,
        edgeMat,
        frontMat, // +Z face: card front
        backMat, // -Z face: Classic Yu-Gi-Oh! card back
    ])
    group.add(cardMesh)

    // Subtle holographic foil glaze over the front face so it catches gentle studio rim light
    const foilSheenMat = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.11,
        roughness: 0.18,
        metalness: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.14,
        depthWrite: false,
    })
    const foilSheen = new THREE.Mesh(new THREE.PlaneGeometry(cardW * 0.97, cardH * 0.97), foilSheenMat)
    foilSheen.position.z = cardD * 0.5 + 0.0015
    group.add(foilSheen)

    // Radiant reveal halo behind the drawn card
    const haloTex = createGlowSpriteTexture(haloColors[0], haloColors[1])
    const haloMat = new THREE.SpriteMaterial({
        map: haloTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    })
    const haloSprite = new THREE.Sprite(haloMat)
    haloSprite.scale.set(2.05, 2.45, 1)
    haloSprite.position.z = -0.26
    group.add(haloSprite)

    return {
        group,
        haloSprite,
        edgeMat,
    }
}
