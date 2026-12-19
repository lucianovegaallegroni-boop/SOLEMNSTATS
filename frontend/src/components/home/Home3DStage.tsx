import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import { MENU_SHOWCASE_MODULES, TELEMETRY_PROOFS } from './homeData'
import {
    createBattleCityDuelDisk,
    createJacketSleeve,
    createDuelCard,
    type DuelDiskRig,
} from './DuelDiskModel'
import { createCardSummon, SUMMON_IMPACT } from './CardSummon'
import { bakeSkinVertexColors, createSkinMaterial } from './HandSkin'

export interface ScrollChoreographyState {
    progress: number // 0..1 across entire page
    // Exact DOM-measured section weights (always sum to 1.0, synced 1:1 with HTML sections!)
    actWeights: [number, number, number, number, number, number]
    finaleDrawProgress: number // exact 0..1 progress inside the bottom Solemn Judgment finale band
    moduleProgress: number // continuous 0..4 across Act 2
    summonProgress: number // 0..1 card activation that opens Act 3, before the proofs
    proofProgress: number // continuous 0..2 across Act 3
    workflowProgress: number // continuous 0..3 across Act 4
    activeModuleIndex: number // 0..4 (Act 2)
    activeProofIndex: number // 0..2 (Act 3)
    activeWorkflowStep: number // 0..3 (Act 4 -> 1..4 fingers)
    activePillarIndex: number // 0..2 (Act 5)
}

interface Home3DStageProps {
    stateRef: React.MutableRefObject<ScrollChoreographyState>
    contentRef: React.RefObject<HTMLDivElement | null>
    onTileSelect?: (moduleIndex: number) => void
}

interface BoneRest {
    bone: THREE.Object3D
    restEuler: THREE.Euler
}

interface FingerChain {
    b1: BoneRest | null
    b2: BoneRest | null
    b3: BoneRest | null
}

interface SkinnedHandRig {
    root: THREE.Group
    forearm: BoneRest | null
    hand: BoneRest | null
    index: FingerChain
    middle: FingerChain
    ring: FingerChain
    pinky: FingerChain
    thumb: FingerChain
    duelDisk: DuelDiskRig | null
    fingertipGlow: THREE.Sprite
    ready: boolean
}

function clamp01(v: number) {
    return Math.max(0, Math.min(1, v))
}

function smoothstep(edge0: number, edge1: number, x: number) {
    const t = clamp01((x - edge0) / (edge1 - edge0))
    return t * t * (3 - 2 * t)
}

function damp(current: number, target: number, lambda: number, dt: number) {
    return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt))
}

function createRoundedRectShape(w: number, h: number, r: number) {
    const s = new THREE.Shape()
    const x = -w / 2
    const y = -h / 2
    s.moveTo(x + r, y)
    s.lineTo(x + w - r, y)
    s.quadraticCurveTo(x + w, y, x + w, y + r)
    s.lineTo(x + w, y + h - r)
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    s.lineTo(x + r, y + h)
    s.quadraticCurveTo(x, y + h, x, y + h - r)
    s.lineTo(x, y + r)
    s.quadraticCurveTo(x, y, x + r, y)
    return s
}

function createGlowTexture(colorHex: string, coreAlpha = 0.85) {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')!
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    grad.addColorStop(0, `rgba(255,255,255,${coreAlpha})`)
    grad.addColorStop(0.24, colorHex)
    grad.addColorStop(0.62, `${colorHex}44`)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
}

/**
 * Generates subtle procedural micro-pore skin roughness & bump maps so the
 * SkinnedMesh reads as lifelike human skin under studio lighting rather than plastic.
 */
function createSkinMicroTexture() {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')!
    const img = ctx.createImageData(size, size)

    for (let i = 0; i < img.data.length; i += 4) {
        const px = (i / 4) % size
        const py = Math.floor(i / 4 / size)
        const wave = Math.sin(px * 0.25) * Math.cos(py * 0.25) * 8
        const grain = (Math.random() - 0.5) * 28
        const v = Math.max(0, Math.min(255, Math.round(145 + wave + grain)))
        img.data[i] = v
        img.data[i + 1] = v
        img.data[i + 2] = v
        img.data[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    const tex = new THREE.CanvasTexture(canvas)
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(6, 6)
    return tex
}

function createModuleFaceTexture(
    iconKey: 'decks' | 'combos' | 'meta' | 'league' | 'market',
    label: string,
    accentHex: string
) {
    const size = 512
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')!

    const bg = ctx.createLinearGradient(0, 0, size, size)
    bg.addColorStop(0, '#161623')
    bg.addColorStop(0.55, '#0d0d16')
    bg.addColorStop(1, '#090910')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, size, size)

    const bloom = ctx.createRadialGradient(
        size * 0.5,
        size * 0.42,
        12,
        size * 0.5,
        size * 0.42,
        size * 0.46
    )
    bloom.addColorStop(0, `${accentHex}52`)
    bloom.addColorStop(0.55, `${accentHex}16`)
    bloom.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = bloom
    ctx.fillRect(0, 0, size, size)

    ctx.strokeStyle = `${accentHex}aa`
    ctx.lineWidth = 6
    const pad = 26
    const rad = 58
    ctx.beginPath()
    ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, rad)
    ctx.stroke()

    ctx.save()
    ctx.translate(size / 2, size * 0.44)
    ctx.strokeStyle = '#ffffff'
    ctx.fillStyle = accentHex
    ctx.lineWidth = 14
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    if (iconKey === 'decks') {
        ctx.beginPath()
        ctx.moveTo(0, -76)
        ctx.lineTo(86, -32)
        ctx.lineTo(0, 12)
        ctx.lineTo(-86, -32)
        ctx.closePath()
        ctx.fillStyle = `${accentHex}40`
        ctx.fill()
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(-86, 12)
        ctx.lineTo(0, 56)
        ctx.lineTo(86, 12)
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(-86, 52)
        ctx.lineTo(0, 96)
        ctx.lineTo(86, 52)
        ctx.stroke()
    } else if (iconKey === 'combos') {
        const nodes = [
            { x: -64, y: 42 },
            { x: 0, y: -58 },
            { x: 64, y: 42 },
        ]
        ctx.beginPath()
        ctx.moveTo(nodes[0].x, nodes[0].y)
        ctx.lineTo(nodes[1].x, nodes[1].y)
        ctx.lineTo(nodes[2].x, nodes[2].y)
        ctx.closePath()
        ctx.strokeStyle = `${accentHex}dd`
        ctx.stroke()

        nodes.forEach((n) => {
            ctx.beginPath()
            ctx.arc(n.x, n.y, 24, 0, Math.PI * 2)
            ctx.fillStyle = '#0d0d16'
            ctx.fill()
            ctx.strokeStyle = '#ffffff'
            ctx.stroke()
        })
    } else if (iconKey === 'meta') {
        ctx.beginPath()
        ctx.arc(0, 6, 72, -Math.PI * 0.5, Math.PI * 0.85)
        ctx.strokeStyle = accentHex
        ctx.lineWidth = 22
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(0, 6, 72, Math.PI * 0.98, Math.PI * 1.42)
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 22
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(0, 6, 26, 0, Math.PI * 2)
        ctx.fillStyle = `${accentHex}55`
        ctx.fill()
    } else if (iconKey === 'league') {
        ctx.beginPath()
        ctx.moveTo(-54, -66)
        ctx.lineTo(54, -66)
        ctx.lineTo(44, 6)
        ctx.quadraticCurveTo(0, 44, -44, 6)
        ctx.closePath()
        ctx.fillStyle = `${accentHex}38`
        ctx.fill()
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(-56, -34, 24, Math.PI * 0.5, Math.PI * 1.5)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(56, -34, 24, -Math.PI * 0.5, Math.PI * 0.5)
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(0, 26)
        ctx.lineTo(0, 70)
        ctx.moveTo(-42, 70)
        ctx.lineTo(42, 70)
        ctx.stroke()
    } else {
        ctx.beginPath()
        ctx.moveTo(-74, -18)
        ctx.lineTo(-56, -68)
        ctx.lineTo(56, -68)
        ctx.lineTo(74, -18)
        ctx.closePath()
        ctx.fillStyle = `${accentHex}40`
        ctx.fill()
        ctx.stroke()

        ctx.beginPath()
        ctx.roundRect(-60, -18, 120, 86, 14)
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(-22, 68)
        ctx.lineTo(-22, 22)
        ctx.lineTo(22, 22)
        ctx.lineTo(22, 68)
        ctx.stroke()
    }
    ctx.restore()

    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    ctx.font = '600 32px "JetBrains Mono", monospace'
    ctx.textAlign = 'center'
    ctx.fillText(label.toUpperCase(), size / 2, size - 72)

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
}

function createProofCardTexture(glyph: string, badge: string, accentHex: string) {
    const size = 512
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')!

    const bg = ctx.createLinearGradient(0, 0, size, size)
    bg.addColorStop(0, '#131626')
    bg.addColorStop(1, '#090a12')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, size, size)

    const radial = ctx.createRadialGradient(
        size / 2,
        size / 2,
        16,
        size / 2,
        size / 2,
        size * 0.5
    )
    radial.addColorStop(0, `${accentHex}66`)
    radial.addColorStop(0.55, `${accentHex}1c`)
    radial.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = radial
    ctx.fillRect(0, 0, size, size)

    ctx.strokeStyle = 'rgba(255,255,255,0.06)'
    ctx.lineWidth = 2
    for (let i = 64; i < size; i += 64) {
        ctx.beginPath()
        ctx.moveTo(i, 28)
        ctx.lineTo(i, size - 28)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(28, i)
        ctx.lineTo(size - 28, i)
        ctx.stroke()
    }

    ctx.strokeStyle = accentHex
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.roundRect(22, 22, size - 44, size - 44, 54)
    ctx.stroke()

    ctx.fillStyle = `${accentHex}ee`
    ctx.font = '700 26px "JetBrains Mono", monospace'
    ctx.textAlign = 'center'
    ctx.fillText(badge, size / 2, 108)

    ctx.fillStyle = '#ffffff'
    ctx.font = '700 132px "Space Grotesk", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(glyph, size / 2, size / 2 + 12)

    ctx.fillStyle = `${accentHex}33`
    ctx.beginPath()
    ctx.roundRect(110, size - 108, size - 220, 14, 7)
    ctx.fill()
    ctx.fillStyle = accentHex
    ctx.beginPath()
    ctx.roundRect(110, size - 108, (size - 220) * 0.78, 14, 7)
    ctx.fill()

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
}

function createVolumetricGodRays() {
    const geo = new THREE.PlaneGeometry(16, 11)
    const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
            uTime: { value: 0 },
            uOpacity: { value: 1.0 },
            uColorA: { value: new THREE.Color('#7aa2ff') },
            uColorB: { value: new THREE.Color('#d4af37') },
        },
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform float uOpacity;
            uniform vec3 uColorA;
            uniform vec3 uColorB;
            varying vec2 vUv;

            void main() {
                vec2 origin = vec2(0.5, 1.12);
                vec2 delta = vUv - origin;
                float dist = length(delta);
                float angle = atan(delta.x, -delta.y);

                float cone = smoothstep(0.88, 0.05, abs(angle));
                float ray1 = pow(0.5 + 0.5 * sin(angle * 16.0 + uTime * 0.25), 3.0);
                float ray2 = pow(0.5 + 0.5 * sin(angle * 27.0 - uTime * 0.18 + 1.4), 4.0);
                float ray3 = pow(0.5 + 0.5 * cos(angle * 9.0 + uTime * 0.12), 2.0);
                float rays = (ray1 * 0.5 + ray2 * 0.3 + ray3 * 0.35) * cone;

                float fade = smoothstep(1.25, 0.12, dist) * smoothstep(0.0, 0.25, vUv.y);
                float core = smoothstep(0.62, 0.0, length(vUv - vec2(0.5, 0.96))) * 0.55;

                vec3 col = mix(uColorA, uColorB, 0.35 + 0.35 * sin(angle * 4.0 + uTime * 0.15));
                float alpha = (rays * 0.55 + core) * fade * uOpacity;
                gl_FragColor = vec4(col, alpha);
            }
        `,
    })

    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(0, 0.9, -3.5)
    return { mesh, material: mat }
}

function createConstellationField() {
    const group = new THREE.Group()
    const count = 95
    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 15
        positions[i * 3 + 1] = (Math.random() - 0.5) * 9
        positions[i * 3 + 2] = (Math.random() - 0.5) * 5 - 1.8
    }

    const starGeo = new THREE.BufferGeometry()
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const starMat = new THREE.PointsMaterial({
        color: '#e6f0ff',
        size: 0.075,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    })
    const stars = new THREE.Points(starGeo, starMat)
    group.add(stars)

    const lineCoords: number[] = []
    for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
            const dx = positions[i * 3] - positions[j * 3]
            const dy = positions[i * 3 + 1] - positions[j * 3 + 1]
            const dz = positions[i * 3 + 2] - positions[j * 3 + 2]
            const d2 = dx * dx + dy * dy + dz * dz
            if (d2 < 3.4) {
                lineCoords.push(
                    positions[i * 3],
                    positions[i * 3 + 1],
                    positions[i * 3 + 2],
                    positions[j * 3],
                    positions[j * 3 + 1],
                    positions[j * 3 + 2]
                )
            }
        }
    }
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineCoords, 3))
    const lineMat = new THREE.LineBasicMaterial({
        color: '#7aa7ff',
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    })
    const lines = new THREE.LineSegments(lineGeo, lineMat)
    group.add(lines)

    return { group, starMat, lineMat }
}

function captureBone(root: THREE.Object3D, name: string): BoneRest | null {
    const bone = root.getObjectByName(name)
    if (!bone) return null
    return {
        bone,
        restEuler: bone.rotation.clone(),
    }
}

// ---------------------------------------------------------------------------
// Finale hand poses. Joint offsets (radians, XYZ) added to each bone's rest rotation.
// ---------------------------------------------------------------------------
type JointOffset = [number, number, number]
type FingerPose = [JointOffset, JointOffset, JointOffset]
type HandPose = Record<'index' | 'middle' | 'ring' | 'pinky' | 'thumb', FingerPose>

const DRAW_HAND_SCALE = 2.42
// Pinch point in (mirrored) hand model units
const GRIP_POINT = new THREE.Vector3(0.15, 1.22, 0.2)
// Card scale, in drawHandRoot units, at which CARD_GRIP_INSET was measured
const CARD_HELD_SCALE = 1.9
// How much of the card's lower edge sits below the pinch point at CARD_HELD_SCALE
const CARD_GRIP_INSET = 0.295
const CARD_HEIGHT = 0.86
// Duel Disk zone that receives the card (middle of the elbow wing, clear of the claw)
const SUMMON_ZONE = 1
// Height over the disk at which the hand lets go of the card
const SUMMON_HOVER = 0.3
// World scale that makes the drawn card match the cards stacked on the Duel Disk
const DECK_CARD_SCALE = 0.363

// Relaxed, slightly open hand while it travels to the deck
const REACH_POSE: HandPose = {
    index: [[0.2, 0, 0], [0.22, 0, 0], [0.12, 0, 0]],
    middle: [[0.3, 0, 0], [0.3, 0, 0], [0.15, 0, 0]],
    ring: [[0.45, 0, 0.04], [0.45, 0, 0], [0.25, 0, 0]],
    pinky: [[0.5, 0, 0.16], [0.5, 0, 0], [0.25, 0, 0]],
    thumb: [[0.3, 0, -0.2], [0, 0, 0], [0, 0, 0]],
}

// Card grip: index + middle flat behind the card, thumb across its face, ring + pinky tucked
const GRIP_POSE: HandPose = {
    index: [[0.26, 0, -0.04], [0, 0, 0], [0.05, 0, 0]],
    middle: [[0.22, 0, 0], [0.02, 0, 0], [0.05, 0, 0]],
    ring: [[1.0, 0, 0.05], [1.35, 0, 0], [0.7, 0, 0]],
    pinky: [[1.05, 0, 0.25], [1.35, 0, 0], [0.7, 0, 0]],
    thumb: [[0.42, 0, -0.55], [0, 0, 0.1], [-0.1, 0, 0.1]],
}

// Thumb locked across the curled fingers of the Duel Disk fist
const FIST_THUMB: FingerPose = [[0.7, 0, -0.6], [0.1, 0, -0.7], [0, 0, -0.5]]

export function Home3DStage({ stateRef, contentRef, onTileSelect }: Home3DStageProps) {
    const mountRef = useRef<HTMLDivElement | null>(null)
    const onTileSelectRef = useRef(onTileSelect)
    useEffect(() => {
        onTileSelectRef.current = onTileSelect
    }, [onTileSelect])

    useEffect(() => {
        const container = mountRef.current
        if (!container) return

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

        // Renderer
        const renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(container.clientWidth, container.clientHeight)
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.12
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFShadowMap
        container.appendChild(renderer.domElement)

        // Scene & Studio Environment
        const scene = new THREE.Scene()
        const pmrem = new THREE.PMREMGenerator(renderer)
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
        scene.environment = envTex
        scene.environmentIntensity = 0.38

        // Camera
        const camera = new THREE.PerspectiveCamera(
            36,
            container.clientWidth / Math.max(1, container.clientHeight),
            0.1,
            50
        )
        camera.position.set(0, 0.15, 7.6)

        // Dramatic Studio Lighting for realistic skin depth, subsurface warmth & crisp colored rim
        const ambient = new THREE.AmbientLight('#4c5a7a', 0.35)
        scene.add(ambient)

        const hemiLight = new THREE.HemisphereLight('#ffd8be', '#121836', 0.65)
        scene.add(hemiLight)

        const keyLight = new THREE.DirectionalLight('#ffe4cc', 1.72)
        keyLight.position.set(3.4, 4.6, 4.0)
        // Soft contact shadows: fingers over the palm, card over the hand, hand over the Duel Disk
        keyLight.castShadow = true
        keyLight.shadow.mapSize.set(2048, 2048)
        keyLight.shadow.camera.left = -4.5
        keyLight.shadow.camera.right = 4.5
        keyLight.shadow.camera.top = 4
        keyLight.shadow.camera.bottom = -4
        keyLight.shadow.camera.near = 1
        keyLight.shadow.camera.far = 14
        keyLight.shadow.normalBias = 0.02
        keyLight.shadow.radius = 3
        scene.add(keyLight)

        const fillLight = new THREE.DirectionalLight('#7ea8ff', 0.78)
        fillLight.position.set(-4.2, 1.5, 2.5)
        scene.add(fillLight)

        const rimLight = new THREE.PointLight('#60a5fa', 15, 16, 1.45)
        rimLight.position.set(-3.2, 2.2, -1.8)
        scene.add(rimLight)

        const accentLight = new THREE.PointLight('#d4af37', 13, 16, 1.35)
        accentLight.position.set(2.8, 2.0, 2.6)
        scene.add(accentLight)

        const backRim = new THREE.DirectionalLight('#a78bfa', 1.9)
        backRim.position.set(0.4, 3.2, -4.8)
        scene.add(backRim)

        // Volumetric God-Rays
        const godRays = createVolumetricGodRays()
        scene.add(godRays.mesh)

        // Rigged Seamless Human Hand (loaded from /models/hand.glb — CC0 Blender Studio base mesh)
        const handRoot = new THREE.Group()
        handRoot.position.set(0, -2.95, 0)
        // Twists the forearm around its own axis: palm to the viewer (0) -> Duel Disk to the viewer (-PI)
        const armSpin = new THREE.Group()
        handRoot.add(armSpin)
        scene.add(handRoot)

        const sparkTex = createGlowTexture('#f5d26a', 1.0)
        const sparkMat = new THREE.SpriteMaterial({
            map: sparkTex,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        })
        const fingertipGlow = new THREE.Sprite(sparkMat)
        fingertipGlow.scale.set(0.32, 0.32, 1)

        const handRig: SkinnedHandRig = {
            root: handRoot,
            forearm: null,
            hand: null,
            index: { b1: null, b2: null, b3: null },
            middle: { b1: null, b2: null, b3: null },
            ring: { b1: null, b2: null, b3: null },
            pinky: { b1: null, b2: null, b3: null },
            thumb: { b1: null, b2: null, b3: null },
            duelDisk: null,
            fingertipGlow,
            ready: false,
        }

        // Second Rigged Human Hand (Mirrored Right Hand) for the Act 6 Anime Top-Deck Draw!
        // Its root origin sits right at the index/middle pinch fingertips so it lands
        // pixel-perfectly on duelDisk.deckTopAnchor and physically pulls Solemn Judgment!
        const drawHandRoot = new THREE.Group()
        drawHandRoot.visible = false
        scene.add(drawHandRoot)

        const drawHandRig: SkinnedHandRig = {
            root: drawHandRoot,
            forearm: null,
            hand: null,
            index: { b1: null, b2: null, b3: null },
            middle: { b1: null, b2: null, b3: null },
            ring: { b1: null, b2: null, b3: null },
            pinky: { b1: null, b2: null, b3: null },
            thumb: { b1: null, b2: null, b3: null },
            duelDisk: null,
            fingertipGlow,
            ready: false,
        }

        const skinMicroTex = createSkinMicroTexture()
        const skinMaterial = createSkinMaterial(skinMicroTex)

        let disposed = false
        const loader = new GLTFLoader()
        loader.load(
            '/models/hand.glb',
            (gltf) => {
                if (disposed) return
                const model = gltf.scene
                model.traverse((child) => {
                    if (child instanceof THREE.SkinnedMesh) bakeSkinVertexColors(child)
                })

                model.traverse((child) => {
                    if (child instanceof THREE.Mesh) {
                        child.material = skinMaterial
                        child.frustumCulled = false
                        child.castShadow = true
                        child.receiveShadow = true
                    }
                })

                // Scale up from Blender meters (~1.45m forearm+hand) to match our Three.js camera framing
                model.scale.setScalar(2.65)
                // Center horizontally around wrist pivot
                model.position.set(-0.28, -0.35, 0)
                armSpin.add(model)

                // Bind all 17 anatomical bones
                handRig.forearm = captureBone(model, 'forearm')
                handRig.hand = captureBone(model, 'hand')
                handRig.index = {
                    b1: captureBone(model, 'index_01'),
                    b2: captureBone(model, 'index_02'),
                    b3: captureBone(model, 'index_03'),
                }
                handRig.middle = {
                    b1: captureBone(model, 'middle_01'),
                    b2: captureBone(model, 'middle_02'),
                    b3: captureBone(model, 'middle_03'),
                }
                handRig.ring = {
                    b1: captureBone(model, 'ring_01'),
                    b2: captureBone(model, 'ring_02'),
                    b3: captureBone(model, 'ring_03'),
                }
                handRig.pinky = {
                    b1: captureBone(model, 'pinky_01'),
                    b2: captureBone(model, 'pinky_02'),
                    b3: captureBone(model, 'pinky_03'),
                }
                handRig.thumb = {
                    b1: captureBone(model, 'thumb_01'),
                    b2: captureBone(model, 'thumb_02'),
                    b3: captureBone(model, 'thumb_03'),
                }

                // Attach luminous fingertip spark right at the index distal tip
                if (handRig.index.b3) {
                    fingertipGlow.position.set(0, 0.13, 0.02)
                    handRig.index.b3.bone.add(fingertipGlow)
                }

                // Clone clean mirrored Right Hand (17 anatomical bones, NO Duel Disk) for the Act 6 draw!
                const drawModel = SkeletonUtils.clone(gltf.scene)
                drawModel.traverse((child) => {
                    if (child instanceof THREE.Mesh) {
                        child.material = skinMaterial
                        child.frustumCulled = false
                        child.castShadow = true
                        child.receiveShadow = true
                    }
                })
                // Mirror across X to form an anatomical right hand, offset so drawHandRoot's origin
                // is the pinch point between thumb and index/middle (where the card is held)
                drawModel.scale.set(-DRAW_HAND_SCALE, DRAW_HAND_SCALE, DRAW_HAND_SCALE)
                drawModel.position.copy(GRIP_POINT).multiplyScalar(-DRAW_HAND_SCALE)
                drawHandRoot.add(drawModel)

                drawHandRig.forearm = captureBone(drawModel, 'forearm')
                drawHandRig.hand = captureBone(drawModel, 'hand')
                drawHandRig.index = {
                    b1: captureBone(drawModel, 'index_01'),
                    b2: captureBone(drawModel, 'index_02'),
                    b3: captureBone(drawModel, 'index_03'),
                }
                drawHandRig.middle = {
                    b1: captureBone(drawModel, 'middle_01'),
                    b2: captureBone(drawModel, 'middle_02'),
                    b3: captureBone(drawModel, 'middle_03'),
                }
                drawHandRig.ring = {
                    b1: captureBone(drawModel, 'ring_01'),
                    b2: captureBone(drawModel, 'ring_02'),
                    b3: captureBone(drawModel, 'ring_03'),
                }
                drawHandRig.pinky = {
                    b1: captureBone(drawModel, 'pinky_01'),
                    b2: captureBone(drawModel, 'pinky_02'),
                    b3: captureBone(drawModel, 'pinky_03'),
                }
                drawHandRig.thumb = {
                    b1: captureBone(drawModel, 'thumb_01'),
                    b2: captureBone(drawModel, 'thumb_02'),
                    b3: captureBone(drawModel, 'thumb_03'),
                }
                const clothe = (bone: THREE.Object3D, cuffY: number) => {
                    const sleeve = createJacketSleeve(cuffY)
                    sleeve.traverse((child) => {
                        if (child instanceof THREE.Mesh) {
                            child.castShadow = true
                            child.receiveShadow = true
                            child.frustumCulled = false
                        }
                    })
                    bone.add(sleeve)
                }
                if (drawHandRig.forearm) clothe(drawHandRig.forearm.bone, 0.3)
                if (handRig.forearm) clothe(handRig.forearm.bone, 0.07)
                drawHandRig.ready = true

                // Mount the Duel Disk on the back of the left wrist (disk +Z = forearm -Z)
                if (handRig.forearm) {
                    const duelDisk = createBattleCityDuelDisk()
                    duelDisk.root.position.set(-0.02, 0.56, 0.0)
                    duelDisk.root.rotation.set(0.0, Math.PI, 0.0)
                    duelDisk.root.scale.setScalar(0.62)
                    duelDisk.root.traverse((child) => {
                        if (child instanceof THREE.Mesh) {
                            child.castShadow = true
                            child.receiveShadow = true
                        }
                    })
                    handRig.forearm.bone.add(duelDisk.root)
                    handRig.duelDisk = duelDisk
                }

                handRig.ready = true
            },
            undefined,
            (err) => {
                console.error('Failed to load /models/hand.glb:', err)
            }
        )

        // 5 Glassmorphic Menu Tiles
        const tileGroup = new THREE.Group()
        scene.add(tileGroup)

        const tileShape = createRoundedRectShape(0.84, 0.84, 0.16)
        const tileSlabGeo = new THREE.ExtrudeGeometry(tileShape, {
            depth: 0.08,
            bevelEnabled: true,
            bevelSegments: 4,
            steps: 1,
            bevelSize: 0.03,
            bevelThickness: 0.03,
        })
        tileSlabGeo.center()

        const faceGeo = new THREE.PlaneGeometry(0.78, 0.78)
        const tiles: {
            group: THREE.Group
            hitMesh: THREE.Mesh
            slabMat: THREE.MeshPhysicalMaterial
            faceMat: THREE.MeshBasicMaterial
            glowSprite: THREE.Sprite
            accentColor: THREE.Color
        }[] = []
        const tileHitMeshes: THREE.Mesh[] = []

        MENU_SHOWCASE_MODULES.forEach((mod, idx) => {
            const g = new THREE.Group()
            const accentColor = new THREE.Color(mod.accentHex)

            const slabMat = new THREE.MeshPhysicalMaterial({
                color: new THREE.Color('#131420'),
                roughness: 0.18,
                metalness: 0.35,
                clearcoat: 1.0,
                clearcoatRoughness: 0.12,
                emissive: accentColor,
                emissiveIntensity: 0.18,
                transparent: true,
                opacity: 0.94,
            })
            const slab = new THREE.Mesh(tileSlabGeo, slabMat)
            slab.userData.moduleIndex = idx
            g.add(slab)
            tileHitMeshes.push(slab)

            const faceTex = createModuleFaceTexture(mod.iconKey, mod.title, mod.accentHex)
            const faceMat = new THREE.MeshBasicMaterial({
                map: faceTex,
                transparent: true,
            })
            const face = new THREE.Mesh(faceGeo, faceMat)
            face.position.z = 0.075
            face.userData.moduleIndex = idx
            g.add(face)

            const haloTex = createGlowTexture(mod.accentHex, 0.65)
            const haloMat = new THREE.SpriteMaterial({
                map: haloTex,
                transparent: true,
                opacity: 0.4,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            })
            const glowSprite = new THREE.Sprite(haloMat)
            glowSprite.scale.set(1.75, 1.75, 1)
            glowSprite.position.z = -0.06
            g.add(glowSprite)

            tileGroup.add(g)
            tiles.push({ group: g, hitMesh: slab, slabMat, faceMat, glowSprite, accentColor })
        })

        // Act 3 Enlarged Telemetry Showcase Cards (3 separate physical 3D tablets for smooth
        // slide-in from Marketplace, 3D card-to-card glide transitions 1M -> 85% -> 360°, and clean exit!)
        const proofSlabGeo = new THREE.ExtrudeGeometry(
            createRoundedRectShape(1.55, 1.55, 0.24),
            {
                depth: 0.1,
                bevelEnabled: true,
                bevelSegments: 5,
                steps: 1,
                bevelSize: 0.04,
                bevelThickness: 0.04,
            }
        )
        proofSlabGeo.center()
        const proofFaceGeo = new THREE.PlaneGeometry(1.44, 1.44)

        const proofCards = TELEMETRY_PROOFS.map((proof) => {
            const group = new THREE.Group()
            const accentColor = new THREE.Color(proof.accentHex)

            const slabMat = new THREE.MeshPhysicalMaterial({
                color: '#111424',
                roughness: 0.15,
                metalness: 0.3,
                clearcoat: 1.0,
                emissive: accentColor,
                emissiveIntensity: 0.38,
                transparent: true,
                opacity: 0,
            })
            const slab = new THREE.Mesh(proofSlabGeo, slabMat)
            group.add(slab)

            const faceTex = createProofCardTexture(proof.cardGlyph, proof.cardBadge, proof.accentHex)
            const faceMat = new THREE.MeshBasicMaterial({
                map: faceTex,
                transparent: true,
                opacity: 0,
            })
            const face = new THREE.Mesh(proofFaceGeo, faceMat)
            face.position.z = 0.095
            group.add(face)

            const haloMat = new THREE.SpriteMaterial({
                map: createGlowTexture(proof.accentHex, 0.72),
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            })
            const halo = new THREE.Sprite(haloMat)
            halo.scale.set(3.6, 3.6, 1)
            halo.position.z = -0.15
            group.add(halo)

            // Pre-park off-screen left so first entrance glides cleanly into the viewport
            group.position.set(-5.6, -0.85, -1.2)
            group.rotation.set(0.18, -0.92, 0.14)
            group.scale.setScalar(0.55)
            group.visible = false
            scene.add(group)

            return { group, slabMat, faceMat, haloMat, accentColor }
        })

        // Act 6 Constellation Field
        const constellation = createConstellationField()
        scene.add(constellation.group)

        // Finale Drawn Card: "Solemn Judgment" (drawn off the top of the Duel Disk deck in Act 6!)
        const solemnCard = createDuelCard('/cards/solemn-judgment.jpg')
        solemnCard.group.visible = false
        // The card lives inside the hand's own space, so it can never drift out of the grip
        drawHandRoot.add(solemnCard.group)
        solemnCard.group.children.forEach((child) => {
            if (child instanceof THREE.Mesh && !child.material.transparent) child.castShadow = true
        })
        // Keep the halo behind both arms so it lights the background instead of washing out skin
        solemnCard.haloSprite.position.set(0.1, 0, -1.25)
        solemnCard.haloSprite.scale.set(2.5, 3.0, 1)

        // Reusable vectors/quaternions for zero-GC draw arc calculation
        const deckWorldPos = new THREE.Vector3()
        const deckWorldQuat = new THREE.Quaternion()
        const arcMidPos = new THREE.Vector3()
        const revealQuat = new THREE.Quaternion()

        // Act 3 opening: Blue-Eyes White Dragon is placed on the Duel Disk and summoned
        const blueEyesCard = createDuelCard('/cards/blue-eyes-white-dragon.jpg')
        blueEyesCard.group.visible = false
        blueEyesCard.haloSprite.visible = false
        blueEyesCard.group.children.forEach((child) => {
            if (child instanceof THREE.Mesh && !child.material.transparent) child.castShadow = true
        })
        scene.add(blueEyesCard.group)
        const summon = createCardSummon()
        summon.group.visible = true
        scene.add(summon.group)
        const zonePos = new THREE.Vector3()
        const zoneQuat = new THREE.Quaternion()
        const heldPos = new THREE.Vector3()
        const showQuat = new THREE.Quaternion()
        const revealEuler = new THREE.Euler()
        const deckGripQuat = new THREE.Quaternion()
        const gripOffset = new THREE.Vector3()
        const faceDownQuat = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            Math.PI
        )
        const tempPos = new THREE.Vector3()

        // Ambient floating gold dust
        const dustCount = 120
        const dustPositions = new Float32Array(dustCount * 3)
        for (let i = 0; i < dustCount; i++) {
            dustPositions[i * 3] = (Math.random() - 0.5) * 14
            dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 8
            dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 4 - 1
        }
        const dustGeo = new THREE.BufferGeometry()
        dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3))
        const dustMat = new THREE.PointsMaterial({
            color: '#d4af37',
            size: 0.032,
            transparent: true,
            opacity: 0.35,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        })
        const dust = new THREE.Points(dustGeo, dustMat)
        scene.add(dust)

        // Pointer parallax + 3D tile raycasting (hover highlight & click-to-jump)
        const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
        const raycaster = new THREE.Raycaster()
        const ndc = new THREE.Vector2()
        let hoveredTileIdx = -1

        const isInteractiveHtmlTarget = (target: EventTarget | null) => {
            if (!(target instanceof Element)) return false
            return Boolean(target.closest('a, button, input, select, textarea, nav, aside'))
        }

        const raycastTileIndex = (clientX: number, clientY: number): number => {
            const weights = stateRef.current.actWeights
            // Tiles are interactive when Hero, Menu Carousel, Wrist Bracelet, or Pillars are dominant
            if (weights[2] > 0.45 || weights[5] > 0.45) return -1

            const rect = renderer.domElement.getBoundingClientRect()
            if (rect.width <= 0 || rect.height <= 0) return -1
            ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1
            ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1

            raycaster.setFromCamera(ndc, camera)
            const hits = raycaster.intersectObjects(tileHitMeshes, false)
            for (const hit of hits) {
                const idx = hit.object.userData?.moduleIndex
                if (typeof idx === 'number' && tiles[idx] && tiles[idx].slabMat.opacity > 0.35) {
                    return idx
                }
            }
            return -1
        }

        const onPointerMove = (e: PointerEvent) => {
            pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2
            pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2

            if (isInteractiveHtmlTarget(e.target)) {
                if (hoveredTileIdx !== -1) {
                    hoveredTileIdx = -1
                    document.body.style.cursor = ''
                }
                return
            }

            const hitIdx = raycastTileIndex(e.clientX, e.clientY)
            if (hitIdx !== hoveredTileIdx) {
                hoveredTileIdx = hitIdx
                document.body.style.cursor = hitIdx !== -1 ? 'pointer' : ''
            }
        }

        const onWindowClick = (e: MouseEvent) => {
            if (isInteractiveHtmlTarget(e.target)) return
            const hitIdx = raycastTileIndex(e.clientX, e.clientY)
            if (hitIdx !== -1) {
                onTileSelectRef.current?.(hitIdx)
            }
        }

        window.addEventListener('pointermove', onPointerMove, { passive: true })
        window.addEventListener('click', onWindowClick)

        // Cache content viewport metrics via ResizeObserver (NEVER call getBoundingClientRect inside rAF!)
        const layoutMetrics = {
            contentWidth: contentRef.current?.clientWidth || container.clientWidth,
            sidebarPx: contentRef.current?.getBoundingClientRect().left || 0,
            viewportWidth: container.clientWidth,
            viewportHeight: Math.max(1, container.clientHeight),
        }

        const syncLayoutMetrics = () => {
            if (!container) return
            const w = container.clientWidth
            const h = Math.max(1, container.clientHeight)
            layoutMetrics.viewportWidth = w
            layoutMetrics.viewportHeight = h
            if (contentRef.current) {
                const r = contentRef.current.getBoundingClientRect()
                layoutMetrics.contentWidth = r.width
                layoutMetrics.sidebarPx = r.left
            } else {
                layoutMetrics.contentWidth = w
                layoutMetrics.sidebarPx = 0
            }
            camera.aspect = w / h
            camera.updateProjectionMatrix()
            renderer.setSize(w, h)
        }

        const resizeObserver = new ResizeObserver(syncLayoutMetrics)
        resizeObserver.observe(container)
        if (contentRef.current) resizeObserver.observe(contentRef.current)
        window.addEventListener('resize', syncLayoutMetrics)
        syncLayoutMetrics()

        // Lifelike per-finger curl + splay state (0 = straight up, 1 = naturally curled into palm)
        const fingerTarget = {
            index: 0.0,
            middle: 0.95,
            ring: 0.98,
            pinky: 0.95,
            thumb: 0.72,
            spread: 0.0,
            wristPitch: 0.0,
            wristRoll: 0.0,
        }
        const fingerCurrent = { ...fingerTarget }

        // Smooth natural joint curl helper (slightly staggered per phalanx for anatomical realism)
        const poseFinger = (
            chain: FingerChain,
            curl: number,
            splayZ: number,
            microWave: number
        ) => {
            if (chain.b1) {
                chain.b1.bone.rotation.x =
                    chain.b1.restEuler.x + curl * 1.28 + microWave * 0.035
                chain.b1.bone.rotation.z = chain.b1.restEuler.z + splayZ
            }
            if (chain.b2) {
                chain.b2.bone.rotation.x =
                    chain.b2.restEuler.x + curl * 1.48 - (1 - curl) * 0.16 + microWave * 0.04
            }
            if (chain.b3) {
                chain.b3.bone.rotation.x =
                    chain.b3.restEuler.x + curl * 0.92 + microWave * 0.025
            }
        }

        const poseThumb = (chain: FingerChain, curl: number, microWave: number) => {
            if (chain.b1) {
                chain.b1.bone.rotation.x = chain.b1.restEuler.x + curl * 0.52 + microWave * 0.02
                chain.b1.bone.rotation.y = chain.b1.restEuler.y + curl * 0.42
                chain.b1.bone.rotation.z = chain.b1.restEuler.z - curl * 0.36
            }
            if (chain.b2) {
                chain.b2.bone.rotation.x = chain.b2.restEuler.x + curl * 0.65
                chain.b2.bone.rotation.z = chain.b2.restEuler.z - curl * 0.25
            }
            if (chain.b3) {
                chain.b3.bone.rotation.x = chain.b3.restEuler.x + curl * 0.55
            }
        }

        const blendFingerPose = (
            chain: FingerChain,
            from: FingerPose,
            to: FingerPose,
            t: number,
            microWave: number
        ) => {
            ;[chain.b1, chain.b2, chain.b3].forEach((joint, k) => {
                if (!joint) return
                const { bone, restEuler } = joint
                bone.rotation.set(
                    restEuler.x + THREE.MathUtils.lerp(from[k][0], to[k][0], t) + microWave * 0.02,
                    restEuler.y + THREE.MathUtils.lerp(from[k][1], to[k][1], t),
                    restEuler.z + THREE.MathUtils.lerp(from[k][2], to[k][2], t)
                )
            })
        }

        // Pulls a joint chain from whatever pose it has now toward a fixed one
        const mixTowardPose = (chain: FingerChain, pose: FingerPose, t: number) => {
            if (t < 0.001) return
            ;[chain.b1, chain.b2, chain.b3].forEach((joint, k) => {
                if (!joint) return
                const { bone, restEuler } = joint
                bone.rotation.x = THREE.MathUtils.lerp(bone.rotation.x, restEuler.x + pose[k][0], t)
                bone.rotation.y = THREE.MathUtils.lerp(bone.rotation.y, restEuler.y + pose[k][1], t)
                bone.rotation.z = THREE.MathUtils.lerp(bone.rotation.z, restEuler.z + pose[k][2], t)
            })
        }

        let smoothP = stateRef.current.progress
        let smoothMod = stateRef.current.moduleProgress
        let smoothSummon = stateRef.current.summonProgress
        let smoothProof = stateRef.current.proofProgress
        let smoothWf = stateRef.current.workflowProgress
        let smoothDraw = stateRef.current.finaleDrawProgress
        const smoothW = [...stateRef.current.actWeights]
        const targetAccent = new THREE.Color('#d4af37')
        const targetRim = new THREE.Color('#60a5fa')
        const finaleSkinLight = new THREE.Color('#ffc49a')
        const blendColorA = new THREE.Color()
        const blendColorB = new THREE.Color()
        const summonZoneColor = new THREE.Color('#ffcf6b')
        const defaultZoneColor = new THREE.Color('#ffe45c')
        const moduleZoneColors = MENU_SHOWCASE_MODULES.map((m) => new THREE.Color(m.accentHex))
        const clock = new THREE.Clock()
        let rafId = 0

        const animate = () => {
            rafId = window.requestAnimationFrame(animate)
            const dt = Math.min(clock.getDelta(), 0.05)
            const elapsed = clock.elapsedTime

            const raw = stateRef.current
            const { activePillarIndex } = raw

            // Responsive silky damping on DOM-synced weights & floats (ZERO drift between HTML & 3D!)
            const scrollLambda = reducedMotion ? 24 : 11.5
            smoothP = damp(smoothP, raw.progress, scrollLambda, dt)
            smoothMod = damp(smoothMod, raw.moduleProgress, scrollLambda, dt)
            smoothSummon = damp(smoothSummon, raw.summonProgress, scrollLambda, dt)
            smoothProof = damp(smoothProof, raw.proofProgress, scrollLambda, dt)
            smoothWf = damp(smoothWf, raw.workflowProgress, scrollLambda, dt)
            smoothDraw = damp(smoothDraw, raw.finaleDrawProgress, scrollLambda, dt)

            for (let k = 0; k < 6; k++) {
                smoothW[k] = damp(smoothW[k], raw.actWeights[k], scrollLambda, dt)
            }
            const wSum = Math.max(
                0.0001,
                smoothW[0] + smoothW[1] + smoothW[2] + smoothW[3] + smoothW[4] + smoothW[5]
            )
            const wHero = smoothW[0] / wSum
            const wAct2 = smoothW[1] / wSum
            const wAct3 = smoothW[2] / wSum
            const wAct4 = smoothW[3] / wSum
            const wAct5 = smoothW[4] / wSum
            const wAct6 = smoothW[5] / wSum

            const p = smoothP

            const frustumHeight =
                2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * camera.position.z
            const frustumWidth = frustumHeight * camera.aspect
            const centerX =
                (layoutMetrics.sidebarPx / Math.max(1, layoutMetrics.viewportWidth)) *
                frustumWidth *
                0.5

            const contentFrustumWidth =
                (layoutMetrics.contentWidth / Math.max(1, layoutMetrics.viewportWidth)) *
                frustumWidth
            // Match Tailwind's exact `lg:` breakpoint (1024px) so split-screen desktop windows stay aligned!
            const isCompact = layoutMetrics.viewportWidth < 1024
            const sideShift = isCompact ? 0.35 : Math.min(2.15, contentFrustumWidth * 0.22)
            const act2StageX = isCompact ? 0.0 : Math.min(1.92, contentFrustumWidth * 0.19)
            const act2TileCenterX = isCompact ? 0.0 : Math.min(1.62, contentFrustumWidth * 0.16)

            // Smooth pointer parallax
            pointer.x = damp(pointer.x, reducedMotion ? 0 : pointer.tx, 4.5, dt)
            pointer.y = damp(pointer.y, reducedMotion ? 0 : pointer.ty, 4.5, dt)

            // Smooth finale draw curve (0 during directory band -> 1 at end of sticky finale!)
            const drawT = smoothstep(0.02, 0.96, smoothDraw)
            const act6StanceT = smoothstep(0.0, 0.24, drawT)
            // The arm rises first with the palm still showing, then the forearm turns over and the
            // blade sweeps past the viewer to present the Duel Disk, just before the draw
            const presentT = smoothstep(0.07, 0.3, drawT)

            // Act 3 opening: the arm presents the Duel Disk for the card, then turns the
            // palm back to the viewer to hold the proof cards
            const summonStance = smoothstep(0.0, 0.2, smoothSummon) * (1 - smoothstep(0.78, 1.0, smoothSummon))
            armSpin.rotation.y = -Math.PI * Math.max(presentT, summonStance)
            const summonScale = isCompact ? 1.0 : 1.12
            const summonRotZ = 0.95
            const summonReach = 1.21 * summonScale * (isCompact ? 0.78 : 1)
            const summonHubX = isCompact ? 0.22 : -sideShift + 0.5
            const summonHubY = isCompact ? -1.05 : -0.72
            const act3X = THREE.MathUtils.lerp(
                -sideShift,
                summonHubX + Math.sin(summonRotZ) * summonReach,
                summonStance
            )
            const act3Y = THREE.MathUtils.lerp(
                -2.85,
                summonHubY - Math.cos(summonRotZ) * summonReach,
                summonStance
            )
            const fistIn3 = (open: number, fist: number) => THREE.MathUtils.lerp(open, fist, summonStance)

            // =================================================================
            // RIGGED HAND 1 (LEFT ARM + BATTLE CITY DUEL DISK) CHOREOGRAPHY
            // =================================================================
            // In Act 6 the arm swings up into the duelist stance: forearm held across the body, fist to
            // the left, Duel Disk facing the opponent. The pose is defined by where the disk's hub goes;
            // the arm root (elbow) is derived from it.
            const act6Scale = isCompact ? 0.66 : 1.0
            const act6RotX = THREE.MathUtils.lerp(0.06, -0.12, act6StanceT)
            const act6RotY = THREE.MathUtils.lerp(-0.1, -0.2, act6StanceT)
            const act6RotZ = THREE.MathUtils.lerp(0.3, 1.88, act6StanceT)
            const hubReach = 1.21 * act6Scale * (isCompact ? 0.78 : 1)
            const hubX = isCompact ? 0.42 : Math.min(2.5, contentFrustumWidth * 0.232)
            const hubY = THREE.MathUtils.lerp(-2.6, isCompact ? -0.72 : 0.0, act6StanceT)
            const act6HandX = hubX + Math.sin(act6RotZ) * hubReach
            const act6HandY = hubY - Math.cos(act6RotZ) * hubReach
            const act6HandZ = 0.1

            const handX =
                centerX +
                (wHero * 0.04 +
                    wAct2 * act2StageX +
                    wAct3 * act3X +
                    wAct4 * sideShift +
                    wAct5 * (isCompact ? -0.02 : -0.14) +
                    wAct6 * act6HandX)

            const handY =
                wHero * -3.15 +
                wAct2 * -2.85 +
                wAct3 * act3Y +
                wAct4 * -2.78 +
                wAct5 * -3.76 +
                wAct6 * act6HandY

            const handZ =
                wHero * 0.15 +
                wAct2 * 0.15 +
                wAct3 * 0.1 +
                wAct4 * 0.22 +
                wAct5 * 0.26 +
                wAct6 * act6HandZ

            const handRotY =
                wHero * 0.06 +
                wAct2 * (-0.54 + Math.sin(smoothMod * 1.15) * 0.18) +
                wAct3 * THREE.MathUtils.lerp(0.56 - smoothProof * 0.08, -0.1, summonStance) +
                wAct4 * -0.16 +
                wAct5 * 0.03 +
                wAct6 * act6RotY

            const handRotZ =
                wHero * -0.1 +
                wAct2 * 0.1 +
                wAct3 * THREE.MathUtils.lerp(-0.1, summonRotZ, summonStance) +
                wAct4 * 0.04 +
                wAct5 * 0.02 +
                wAct6 * act6RotZ

            const handRotX =
                wHero * 0.04 +
                wAct2 * 0.08 +
                wAct3 * THREE.MathUtils.lerp(0.14, -0.1, summonStance) +
                wAct4 * 0.02 +
                wAct5 * -0.06 +
                wAct6 * act6RotX

            const actScaleMul =
                wHero * 0.98 +
                wAct2 * 0.96 +
                wAct3 * THREE.MathUtils.lerp(0.96, summonScale, summonStance) +
                wAct4 * 0.95 +
                wAct5 * 0.86 +
                wAct6 * act6Scale
            const handScale = (isCompact ? 0.78 : 1.0) * actScaleMul

            const breatheY = reducedMotion ? 0 : Math.sin(elapsed * 1.35) * 0.05
            const breatheRot = reducedMotion ? 0 : Math.sin(elapsed * 0.9) * 0.024

            handRoot.position.x = damp(handRoot.position.x, handX + pointer.x * 0.16, 7.5, dt)
            handRoot.position.y = damp(
                handRoot.position.y,
                handY + breatheY - pointer.y * 0.1,
                7.5,
                dt
            )
            handRoot.position.z = damp(handRoot.position.z, handZ, 7.5, dt)
            handRoot.rotation.x = damp(handRoot.rotation.x, handRotX + pointer.y * 0.07, 7.5, dt)
            handRoot.rotation.y = damp(
                handRoot.rotation.y,
                handRotY + pointer.x * 0.18 + breatheRot,
                7.5,
                dt
            )
            handRoot.rotation.z = damp(handRoot.rotation.z, handRotZ, 7.5, dt)
            handRoot.scale.setScalar(damp(handRoot.scale.x, handScale, 7.5, dt))

            // Continuous weighted finger pose targets (NO abrupt if/else jumps!)
            // Act 4 smooth continuous finger count: as smoothWf goes 0 -> 1 -> 2 -> 3,
            // middle unfolds smoothly over [0.35..0.95], ring over [1.35..1.95], pinky over [2.35..2.95]!
            const wfIndex = -0.04
            const wfMiddle = THREE.MathUtils.lerp(0.98, -0.04, smoothstep(0.35, 0.95, smoothWf))
            const wfRing = THREE.MathUtils.lerp(0.98, -0.03, smoothstep(1.35, 1.95, smoothWf))
            const wfPinky = THREE.MathUtils.lerp(0.98, -0.02, smoothstep(2.35, 2.95, smoothWf))
            const wfSpread = THREE.MathUtils.lerp(0.02, 0.09, smoothstep(0.4, 1.2, smoothWf))

            const modWave = Math.sin(smoothMod * 1.4) * 0.06
            const wOpen = wAct5

            // Act 6 Arm 1 (Duel Disk Arm): Strong determined anime duelist fist holding the Duel Disk steady!
            const act6Index = THREE.MathUtils.lerp(0.35, 1.05, act6StanceT)
            const act6Middle = THREE.MathUtils.lerp(0.4, 1.08, act6StanceT)
            const act6Thumb = THREE.MathUtils.lerp(0.45, 0.72, act6StanceT)

            fingerTarget.index =
                wHero * -0.05 +
                wAct2 * (0.08 + modWave) +
                wAct3 * fistIn3(0.16, 1.05) +
                wAct4 * wfIndex +
                wOpen * 0.0 +
                wAct6 * act6Index

            fingerTarget.middle =
                wHero * 0.96 +
                wAct2 * (0.18 - modWave) +
                wAct3 * fistIn3(0.24, 1.08) +
                wAct4 * wfMiddle +
                wOpen * 0.0 +
                wAct6 * act6Middle

            fingerTarget.ring =
                wHero * 1.0 +
                wAct2 * (0.28 + modWave) +
                wAct3 * fistIn3(0.32, 1.08) +
                wAct4 * wfRing +
                wOpen * 0.02 +
                wAct6 * THREE.MathUtils.lerp(0.5, 1.08, act6StanceT)

            fingerTarget.pinky =
                wHero * 0.96 +
                wAct2 * 0.36 +
                wAct3 * fistIn3(0.38, 1.08) +
                wAct4 * wfPinky +
                wOpen * 0.04 +
                wAct6 * THREE.MathUtils.lerp(0.55, 1.08, act6StanceT)

            fingerTarget.thumb =
                wHero * 0.78 +
                wAct2 * 0.22 +
                wAct3 * fistIn3(0.18, 0.72) +
                wAct4 * 0.84 +
                wOpen * 0.04 +
                wAct6 * act6Thumb

            fingerTarget.spread =
                wHero * 0.0 +
                wAct2 * 0.09 +
                wAct3 * fistIn3(0.07, -0.14) +
                wAct4 * wfSpread +
                wOpen * 0.13 +
                wAct6 * THREE.MathUtils.lerp(0.03, -0.14, act6StanceT)

            fingerTarget.wristPitch =
                wHero * 0.04 +
                wAct2 * -0.06 +
                wAct3 * 0.1 +
                wAct4 * 0.02 +
                wOpen * -0.05 +
                wAct6 * -0.08

            fingerTarget.wristRoll =
                wHero * 0.0 +
                wAct2 * 0.08 +
                wAct3 * -0.08 +
                wAct4 * 0.0 +
                wOpen * 0.0 +
                wAct6 * -0.04

            // Silky organic per-finger spring damping
            fingerCurrent.index = damp(fingerCurrent.index, fingerTarget.index, 11.0, dt)
            fingerCurrent.middle = damp(fingerCurrent.middle, fingerTarget.middle, 9.8, dt)
            fingerCurrent.ring = damp(fingerCurrent.ring, fingerTarget.ring, 8.8, dt)
            fingerCurrent.pinky = damp(fingerCurrent.pinky, fingerTarget.pinky, 8.0, dt)
            fingerCurrent.thumb = damp(fingerCurrent.thumb, fingerTarget.thumb, 9.2, dt)
            fingerCurrent.spread = damp(fingerCurrent.spread, fingerTarget.spread, 7.5, dt)
            fingerCurrent.wristPitch = damp(fingerCurrent.wristPitch, fingerTarget.wristPitch, 6.5, dt)
            fingerCurrent.wristRoll = damp(fingerCurrent.wristRoll, fingerTarget.wristRoll, 6.5, dt)

            if (handRig.ready) {
                const w = reducedMotion ? 0 : 1
                if (handRig.hand) {
                    handRig.hand.bone.rotation.x =
                        handRig.hand.restEuler.x +
                        fingerCurrent.wristPitch +
                        w * Math.sin(elapsed * 1.1) * 0.022
                    handRig.hand.bone.rotation.z =
                        handRig.hand.restEuler.z +
                        fingerCurrent.wristRoll +
                        w * Math.cos(elapsed * 0.85) * 0.016
                }

                poseFinger(
                    handRig.index,
                    fingerCurrent.index,
                    fingerCurrent.spread * 0.9,
                    w * Math.sin(elapsed * 1.6)
                )
                poseFinger(
                    handRig.middle,
                    fingerCurrent.middle,
                    fingerCurrent.spread * 0.2,
                    w * Math.sin(elapsed * 1.6 + 0.7)
                )
                poseFinger(
                    handRig.ring,
                    fingerCurrent.ring,
                    -fingerCurrent.spread * 0.45,
                    w * Math.sin(elapsed * 1.6 + 1.4)
                )
                poseFinger(
                    handRig.pinky,
                    fingerCurrent.pinky,
                    -fingerCurrent.spread * 1.05 + Math.max(0, fingerCurrent.pinky) * 0.3,
                    w * Math.sin(elapsed * 1.6 + 2.1)
                )
                poseThumb(handRig.thumb, fingerCurrent.thumb, w * Math.sin(elapsed * 1.4 + 0.4))
                mixTowardPose(handRig.thumb, FIST_THUMB, wAct6 * act6StanceT + wAct3 * summonStance)

                // Animate Duel Disk blade angle & illuminate the 5 Monster Zones with the active module!
                if (handRig.duelDisk) {
                    // Slight negative X pitch angles the V-blade cleanly forward away from the forearm (zero clipping!)
                    const deployPitch =
                        wHero * -0.06 +
                        wAct2 * -0.14 +
                        wAct3 * -0.1 +
                        wAct4 * -0.08 +
                        wOpen * -0.1
                    handRig.duelDisk.bladePivot.rotation.x = damp(
                        handRig.duelDisk.bladePivot.rotation.x,
                        deployPitch,
                        6,
                        dt
                    )

                    handRig.duelDisk.zoneGlowMaterials.forEach((zMat, zIdx) => {
                        const modHighlight = Math.exp(-Math.pow(zIdx - smoothMod, 2) * 2.8)
                        const activeBoost = wAct2 * modHighlight
                        // The zone under the card flashes as the card lands
                        const summonBoost =
                            zIdx === SUMMON_ZONE
                                ? smoothstep(SUMMON_IMPACT - 0.03, SUMMON_IMPACT + 0.02, smoothSummon) *
                                  (1 - smoothstep(0.66, 0.8, smoothSummon))
                                : 0
                        const targetZoneColor =
                            summonBoost > 0.05
                                ? summonZoneColor
                                : activeBoost > 0.2
                                ? moduleZoneColors[zIdx] || defaultZoneColor
                                : defaultZoneColor
                        zMat.emissive.lerp(targetZoneColor, 1 - Math.exp(-6 * dt))
                        const idlePulse = 0.22 + Math.sin(elapsed * 2.2 + zIdx * 0.9) * 0.08
                        zMat.emissiveIntensity = damp(
                            zMat.emissiveIntensity,
                            idlePulse + activeBoost * 1.9 + summonBoost * 2.2,
                            7,
                            dt
                        )
                    })
                }
            }

            // Fingertip light spark (Hero & Step 1)
            const wfStep1Glow = 1 - smoothstep(0.25, 0.85, smoothWf)
            const sparkTarget = handRig.ready ? wHero * 0.95 + wAct4 * wfStep1Glow * 0.85 : 0
            handRig.fingertipGlow.material.opacity = damp(
                handRig.fingertipGlow.material.opacity,
                sparkTarget,
                7,
                dt
            )
            const sparkPulse = 0.9 + Math.sin(elapsed * 4.5) * 0.14
            handRig.fingertipGlow.scale.setScalar(sparkPulse * 0.34)

            // =================================================================
            // VOLUMETRIC GOD RAYS & CONTINUOUS STUDIO LIGHTING
            // =================================================================
            godRays.mesh.position.x = damp(godRays.mesh.position.x, centerX, 7, dt)
            godRays.material.uniforms.uTime.value = elapsed
            godRays.material.uniforms.uOpacity.value = damp(
                godRays.material.uniforms.uOpacity.value,
                wHero * 0.95 + wAct5 * 0.38 + wAct6 * 0.45,
                5,
                dt
            )

            // Continuous module color blend in Act 2
            const modFloor = Math.min(MENU_SHOWCASE_MODULES.length - 1, Math.floor(smoothMod))
            const modCeil = Math.min(MENU_SHOWCASE_MODULES.length - 1, modFloor + 1)
            const modFrac = smoothMod - modFloor
            blendColorA.set(MENU_SHOWCASE_MODULES[modFloor].accentHex)
            blendColorB.set(MENU_SHOWCASE_MODULES[modCeil].accentHex)
            blendColorA.lerp(blendColorB, modFrac)

            if (wHero > 0.5) {
                targetAccent.set('#d4af37')
                targetRim.set('#7aa2ff')
            } else if (wAct2 > 0.35) {
                targetAccent.copy(blendColorA)
                targetRim.copy(blendColorA).lerp(new THREE.Color('#ffffff'), 0.25)
            } else if (wAct3 > 0.35) {
                const pFloor = Math.min(TELEMETRY_PROOFS.length - 1, Math.floor(smoothProof))
                const pCeil = Math.min(TELEMETRY_PROOFS.length - 1, pFloor + 1)
                const pFrac = smoothProof - pFloor
                blendColorA.set(TELEMETRY_PROOFS[pFloor].accentHex)
                blendColorB.set(TELEMETRY_PROOFS[pCeil].accentHex)
                blendColorA.lerp(blendColorB, pFrac)
                targetAccent.copy(blendColorA)
                blendColorA.set(TELEMETRY_PROOFS[pFloor].glowHex)
                blendColorB.set(TELEMETRY_PROOFS[pCeil].glowHex)
                blendColorA.lerp(blendColorB, pFrac)
                targetRim.copy(blendColorA)
                if (smoothSummon < 0.8) {
                    targetAccent.set('#ffcf6b')
                    targetRim.set('#ffcf6b')
                }
            } else if (wAct4 > 0.35) {
                targetAccent.set('#38bdf8')
                targetRim.set('#4f46e5')
            } else if (wAct5 > 0.35) {
                const pillarColors = ['#d4af37', '#a78bfa', '#fb923c']
                targetAccent.set(pillarColors[activePillarIndex] || '#d4af37')
                targetRim.set('#60a5fa')
            } else {
                targetAccent.set('#2dd4bf')
                targetRim.set('#d4af37')
            }

            // In the finale the teal accent stays on the background; skin gets a warm light instead
            accentLight.color.lerp(wAct6 > 0.5 ? finaleSkinLight : targetAccent, 1 - Math.exp(-5 * dt))
            rimLight.color.lerp(targetRim, 1 - Math.exp(-5 * dt))
            // The finale holds the Duel Disk right next to this light: dim it so its colors stay rich
            accentLight.intensity = THREE.MathUtils.lerp(13, 2.5, Math.max(wAct6, wAct3 * summonStance))
            godRays.material.uniforms.uColorB.value.lerp(targetAccent, 1 - Math.exp(-4 * dt))

            // =================================================================
            // 5 FLOATING GLASSMORPHIC MENU TILES — CONTINUOUS WEIGHTED BLEND!
            // =================================================================
            const totalTiles = tiles.length
            const pillarMap = [0, 2, 4]
            const carouselCenterX = centerX + act2TileCenterX
            const carouselCenterY = isCompact ? 0.25 : 0.02
            const ringRadiusX = isCompact
                ? Math.min(1.3, contentFrustumWidth * 0.3)
                : Math.min(1.36, contentFrustumWidth * 0.135)
            const ringDepthLiftY = isCompact ? 0.54 : 0.72
            const activeTileScale = isCompact
                ? 0.9
                : Math.min(1.12, Math.max(0.88, contentFrustumWidth * 0.105))

            tiles.forEach((tile, i) => {
                // --- Act 1 Hero pose ---
                const norm = (i - 2) / 2
                const heroAngle = norm * 1.12
                const h1x = centerX + Math.sin(heroAngle) * (isCompact ? 1.5 : 2.18)
                const h1y =
                    Math.cos(heroAngle) * (isCompact ? 0.82 : 1.02) -
                    0.42 +
                    Math.sin(elapsed * 1.7 + i) * 0.055
                const h1z = -Math.abs(norm) * 0.85 + 0.15
                const h1ry = -norm * 0.36
                const h1rz = -norm * 0.12
                const h1sc = (isCompact ? 0.58 : 0.78) * (1 - Math.abs(norm) * 0.08)
                const h1op = 0.96
                const h1em = i === 2 ? 0.48 : 0.24
                const h1ha = i === 2 ? 0.58 : 0.32

                // --- Act 2 Closed 3D Rotary Depth Carousel ---
                // Active tile sits front & center; the other 4 ALWAYS stay visible on screen
                // layered in a symmetric 3D amphitheater ring cleanly BEHIND the active tile!
                const ringAngle = ((i - smoothMod) / totalTiles) * Math.PI * 2
                const wrappedAngle = Math.atan2(Math.sin(ringAngle), Math.cos(ringAngle))
                const frontness = (Math.cos(wrappedAngle) + 1) * 0.5 // 1 at front, ~0.095 at far back
                const focus = Math.exp(-wrappedAngle * wrappedAngle * 2.2)

                const h2x =
                    carouselCenterX +
                    Math.sin(wrappedAngle) * ringRadiusX +
                    focus * pointer.x * 0.08
                const h2y =
                    carouselCenterY +
                    (1 - Math.cos(wrappedAngle)) * ringDepthLiftY +
                    Math.sin(elapsed * 1.6 + i * 1.1) * 0.045
                const h2z = THREE.MathUtils.lerp(-1.15, 1.82, frontness)
                const h2rx = focus * pointer.y * 0.08
                const h2ry = THREE.MathUtils.lerp(
                    -Math.sin(wrappedAngle) * 0.34,
                    -0.14 + pointer.x * 0.14,
                    focus
                )
                const h2rz = -Math.sin(wrappedAngle) * 0.06
                const h2sc = THREE.MathUtils.lerp(
                    activeTileScale * 0.52,
                    activeTileScale,
                    Math.pow(frontness, 1.35)
                )
                const h2op = THREE.MathUtils.lerp(0.76, 1.0, frontness)
                const h2em = THREE.MathUtils.lerp(0.22, 0.65, focus)
                const h2ha = THREE.MathUtils.lerp(0.28, 0.85, focus)

                // --- Act 3 Telemetry Proof (hide menu tiles cleanly so the 3 sliding proof tablets own the stage) ---
                const ang3 = elapsed * 0.35 + (i / totalTiles) * Math.PI * 2
                const h3x = centerX - sideShift + Math.cos(ang3) * 1.9
                const h3y = 0.2 + Math.sin(ang3) * 1.2
                const h3z = -2.4
                const h3sc = 0.01
                const h3op = 0.0
                const h3em = 0.0
                const h3ha = 0.0

                // --- Act 4 Scroll-Driven Step Reveals (tiles appear and exit smoothly as you scroll!) ---
                // Step 1 -> My Decks (0), Step 2 -> Combo Lab (1), Step 3 -> Meta Report (2),
                // Step 4 ("Meta, League & Market") -> Competitive League (3) & Marketplace (4)
                const wfTargetStep = i === 4 ? 3 : i
                const wfDelta = smoothWf - wfTargetStep
                const wfEnter = smoothstep(-0.82, -0.14, wfDelta)
                const wfExit = 1 - smoothstep(0.14, 0.82, wfDelta)
                const wfPresence = wfEnter * wfExit
                const wfTravel = THREE.MathUtils.clamp(wfDelta / 0.82, -1, 1)

                const step4SplitX = i === 3 ? -0.62 : i === 4 ? 0.56 : 0
                const step4SplitY = i === 3 ? -0.06 : i === 4 ? 0.16 : 0
                const wfBaseX =
                    handRoot.position.x -
                    (isCompact ? 0.25 : 0.72) +
                    step4SplitX * (isCompact ? 0.75 : 1.0)
                const wfBaseY =
                    handRoot.position.y +
                    (isCompact ? 3.25 : 3.68) +
                    step4SplitY

                const h4x = wfBaseX + wfTravel * 0.34
                const h4y =
                    wfBaseY +
                    wfTravel * 0.92 +
                    Math.sin(elapsed * 1.7 + i) * 0.045 * wfPresence
                const h4z =
                    handRoot.position.z +
                    THREE.MathUtils.lerp(-0.95, 1.05, wfPresence)
                const h4ry = -0.16 - wfTravel * 0.24 + (i === 3 ? 0.14 : i === 4 ? -0.14 : 0)
                const wfActiveScale =
                    wfTargetStep === 3
                        ? isCompact
                            ? 0.54
                            : 0.68
                        : isCompact
                        ? 0.62
                        : 0.78
                const h4sc = THREE.MathUtils.lerp(0.18, wfActiveScale, wfPresence)
                const h4op = wfPresence
                const h4em = wfPresence * 0.62
                const h4ha = wfPresence * 0.78

                // --- Act 5 Three Pillars (front-facing glowing tiles cleanly above open palm!) ---
                const pillarSlot = pillarMap.indexOf(i)
                let h5x = centerX + (i === 1 ? -1.8 : 1.8)
                let h5y = 0.8
                let h5z = -1.8
                let h5ry = 0
                let h5sc = 0.01
                let h5op = 0.0
                let h5em = 0.0
                let h5ha = 0.0
                if (pillarSlot !== -1) {
                    const offset = pillarSlot - 1
                    const isSelected = pillarSlot === activePillarIndex
                    h5x = centerX - (isCompact ? 0.02 : 0.08) + offset * (isCompact ? 0.86 : 1.08)
                    h5y =
                        (isSelected ? 0.48 : 0.2) +
                        Math.sin(elapsed * 2 + pillarSlot) * 0.045
                    h5z = isSelected ? 1.18 : 0.52
                    h5ry = -offset * 0.22
                    h5sc = isSelected ? (isCompact ? 0.78 : 0.94) : isCompact ? 0.6 : 0.72
                    h5op = 1.0
                    h5em = isSelected ? 0.65 : 0.26
                    h5ha = isSelected ? 0.82 : 0.32
                }

                // --- Act 6 Finale lift (cleanly dissolved so directory & Solemn Judgment stay uncluttered) ---
                const ang6 = (i / totalTiles) * Math.PI * 2 + elapsed * 0.2
                const h6x = centerX + Math.cos(ang6) * 2.6
                const h6y = 2.4 + Math.sin(ang6) * 0.5
                const h6z = -2.2
                const h6sc = 0.01
                const h6op = 0.0
                const h6em = 0.0
                const h6ha = 0.0

                // Blend ALL 6 acts seamlessly by normalized weight!
                let tx = wHero * h1x + wAct2 * h2x + wAct3 * h3x + wAct4 * h4x + wAct5 * h5x + wAct6 * h6x
                let ty = wHero * h1y + wAct2 * h2y + wAct3 * h3y + wAct4 * h4y + wAct5 * h5y + wAct6 * h6y
                let tz = wHero * h1z + wAct2 * h2z + wAct3 * h3z + wAct4 * h4z + wAct5 * h5z + wAct6 * h6z
                const rx = wAct2 * h2rx
                const ry = wHero * h1ry + wAct2 * h2ry + wAct4 * h4ry + wAct5 * h5ry
                const rz = wHero * h1rz + wAct2 * h2rz
                let sc = wHero * h1sc + wAct2 * h2sc + wAct3 * h3sc + wAct4 * h4sc + wAct5 * h5sc + wAct6 * h6sc
                const opacity = wHero * h1op + wAct2 * h2op + wAct3 * h3op + wAct4 * h4op + wAct5 * h5op + wAct6 * h6op
                let emissive = wHero * h1em + wAct2 * h2em + wAct3 * h3em + wAct4 * h4em + wAct5 * h5em + wAct6 * h6em
                let haloOpacity = wHero * h1ha + wAct2 * h2ha + wAct3 * h3ha + wAct4 * h4ha + wAct5 * h5ha + wAct6 * h6ha

                // Tactile hover lift & glow feedback when pointing at a clickable 3D tile
                if (i === hoveredTileIdx && opacity > 0.35) {
                    ty += 0.14
                    tz += 0.32
                    sc *= 1.14
                    emissive = Math.max(emissive, 0.72)
                    haloOpacity = Math.max(haloOpacity, 0.85)
                }

                tile.group.position.x = damp(tile.group.position.x, tx, 8.5, dt)
                tile.group.position.y = damp(tile.group.position.y, ty, 8.5, dt)
                tile.group.position.z = damp(tile.group.position.z, tz, 8.5, dt)
                tile.group.rotation.x = damp(tile.group.rotation.x, rx, 8, dt)
                tile.group.rotation.y = damp(tile.group.rotation.y, ry, 8, dt)
                tile.group.rotation.z = damp(tile.group.rotation.z, rz, 8, dt)
                tile.group.scale.setScalar(damp(tile.group.scale.x, sc, 8.5, dt))

                tile.slabMat.opacity = damp(tile.slabMat.opacity, opacity, 9.5, dt)
                tile.faceMat.opacity = damp(tile.faceMat.opacity, opacity, 9.5, dt)
                tile.group.visible = tile.slabMat.opacity > 0.025 && tile.group.scale.x > 0.03
                tile.slabMat.emissiveIntensity = damp(
                    tile.slabMat.emissiveIntensity,
                    emissive,
                    8.5,
                    dt
                )
                tile.glowSprite.material.opacity = damp(
                    tile.glowSprite.material.opacity,
                    haloOpacity,
                    9.5,
                    dt
                )
            })

            // =================================================================
            // ACT 3 ENLARGED TELEMETRY PROOF CARDS (3D SLIDE-IN + CARD-TO-CARD GLIDE!)
            // =================================================================
            // Smooth entry from Marketplace (off-screen left -> into left hand) & exit into Act 4 (glide up-left)
            // The proof cards wait for the summon to finish
            const act3Engage = smoothstep(0.08, 0.98, wAct3) * smoothstep(0.78, 1.0, smoothSummon)
            const enteringAct3 = smoothSummon < 0.995
            const aboveAct3Bias = wHero + wAct2 // > 0 while entering from Marketplace
            const belowAct3Bias = wAct4 + wAct5 + wAct6 // > 0 while exiting toward Four Steps
            const baseProofX = centerX + (isCompact ? -0.15 : -Math.min(1.52, contentFrustumWidth * 0.145))
            const baseProofY = 0.34
            const baseProofScale = isCompact ? 0.76 : Math.min(1.02, Math.max(0.84, contentFrustumWidth * 0.098))

            proofCards.forEach((card, idx) => {
                // rel = 0 when active, < 0 when outgoing (already passed), > 0 when incoming (upcoming)
                const rel = idx - smoothProof
                const absRel = Math.abs(rel)
                // Smooth bell visibility for each individual card as you scrub 0 -> 1 -> 2
                const cardSlotAlpha = 1 - smoothstep(0.18, 0.92, absRel)
                const totalAlpha = act3Engage * cardSlotAlpha

                // Section-level slide offset (entering from Marketplace slides from LEFT; exiting glides UP-LEFT)
                const sectionOut = 1 - act3Engage
                const enterSlide = sectionOut * (enteringAct3 || aboveAct3Bias >= belowAct3Bias ? 1 : 0)
                const exitSlide = sectionOut * (!enteringAct3 && belowAct3Bias > aboveAct3Bias ? 1 : 0)

                // Card-to-card 3D glide arc inside Act 3 (stays cleanly in front of palm with zero clipping!):
                // Incoming (rel > 0) sweeps & banks in from below-left;
                // Outgoing (rel < 0) lifts & banks away up-left!
                const clampedRel = THREE.MathUtils.clamp(rel, -1.2, 1.2)
                const swapOffsetX = -absRel * 0.92
                const swapOffsetY = -clampedRel * 1.55 // incoming starts lower (-), outgoing exits higher (+)
                const swapOffsetZ = -absRel * 0.68
                const swapRotY = clampedRel * 0.72
                const swapRotX = clampedRel * 0.22
                const swapRotZ = -clampedRel * 0.12

                const targetX =
                    baseProofX +
                    pointer.x * 0.14 * totalAlpha +
                    swapOffsetX -
                    enterSlide * 4.2 -
                    exitSlide * 3.4
                const targetY =
                    baseProofY +
                    Math.sin(elapsed * 1.6 + idx * 1.2) * 0.055 * totalAlpha -
                    pointer.y * 0.08 * totalAlpha +
                    swapOffsetY -
                    enterSlide * 0.85 +
                    exitSlide * 1.85
                const targetZ = 1.64 + swapOffsetZ - enterSlide * 2.5 - exitSlide * 2.2

                const targetRotY =
                    0.24 + pointer.x * 0.12 * totalAlpha + swapRotY - enterSlide * 1.15 - exitSlide * 0.85
                const targetRotX =
                    -0.04 + pointer.y * 0.08 * totalAlpha + swapRotX + enterSlide * 0.16 - exitSlide * 0.22
                const targetRotZ = swapRotZ + enterSlide * 0.16 + exitSlide * 0.14

                const targetScale =
                    baseProofScale *
                    THREE.MathUtils.lerp(0.56, 1.0, cardSlotAlpha) *
                    THREE.MathUtils.lerp(0.58, 1.0, act3Engage)

                if (totalAlpha > 0.008 || card.faceMat.opacity > 0.015) {
                    const posLambda = 9.0
                    card.group.position.x = damp(card.group.position.x, targetX, posLambda, dt)
                    card.group.position.y = damp(card.group.position.y, targetY, posLambda, dt)
                    card.group.position.z = damp(card.group.position.z, targetZ, posLambda, dt)
                    card.group.rotation.x = damp(card.group.rotation.x, targetRotX, 8.5, dt)
                    card.group.rotation.y = damp(card.group.rotation.y, targetRotY, 8.5, dt)
                    card.group.rotation.z = damp(card.group.rotation.z, targetRotZ, 8.5, dt)
                    card.group.scale.setScalar(damp(card.group.scale.x, targetScale, 9.0, dt))
                    card.slabMat.opacity = damp(card.slabMat.opacity, totalAlpha * 0.96, 10, dt)
                    card.faceMat.opacity = damp(card.faceMat.opacity, totalAlpha, 10, dt)
                    card.haloMat.opacity = damp(card.haloMat.opacity, totalAlpha * 0.8, 10, dt)
                    card.group.visible = card.faceMat.opacity > 0.015
                } else {
                    // Snap cleanly to parked off-screen staging pose while hidden so next entry glides smoothly!
                    card.group.position.set(targetX, targetY, targetZ)
                    card.group.rotation.set(targetRotX, targetRotY, targetRotZ)
                    card.group.scale.setScalar(targetScale)
                    card.slabMat.opacity = 0
                    card.faceMat.opacity = 0
                    card.haloMat.opacity = 0
                    card.group.visible = false
                }
            })

            // =================================================================
            // ACT 6 FINALE: TWO-HAND ANIME TOP-DECK DRAW -> "SOLEMN JUDGMENT"!!
            // Arm 1 (Left Arm) presents the Battle City Duel Disk;
            // Arm 2 (Mirrored Right Hand) reaches onto the Duel Disk deck, pinches
            // Solemn Judgment, pulls it off the top in a dramatic arc, and reveals it!
            // =================================================================
            if (handRig.ready && handRig.duelDisk && drawHandRig.ready && drawT > 0.02) {
                // Ensure Duel Disk deck world matrix reflects current frame's Arm 1 transform (zero lag!)
                handRoot.updateWorldMatrix(true, true)
                handRig.duelDisk.deckTopAnchor.getWorldPosition(deckWorldPos)
                handRig.duelDisk.deckTopAnchor.getWorldQuaternion(deckWorldQuat)

                // 3-Stage scroll choreography:
                // 1) reachT (0.16 -> 0.40): Right hand sweeps in from the LEFT directly onto the Duel Disk deck!
                // 2) pullT  (0.40 -> 0.90): Right hand physically pulls Solemn Judgment UP & LEFT off the deck & flips it!
                // 3) hold   (0.90 -> 1.00): Heroic 2-hand composition (Right Hand + Card on center, Left Arm + Duel Disk on right!)
                const reachT = smoothstep(0.16, 0.4, drawT)
                const pullT = smoothstep(0.4, 0.9, drawT)
                const drawHandAppear = smoothstep(0.14, 0.24, drawT)

                // Stage 1 entry point (from lower-left) -> exact Duel Disk deck top
                const entryX = centerX - (isCompact ? 2.2 : 3.4)
                const entryY = -1.9
                const entryZ = 1.15

                // Pinch point: lower edge of the top card, just off the deck's surface
                gripOffset
                    .set(0, -0.1, 0.06)
                    .multiplyScalar(handRoot.scale.x)
                    .applyQuaternion(deckWorldQuat)
                const deckGripX = deckWorldPos.x + gripOffset.x
                const deckGripY = deckWorldPos.y + gripOffset.y
                const deckGripZ = deckWorldPos.z + gripOffset.z

                // Stage 3 heroic reveal grip point: cleanly LEFT of Arm 1 + Duel Disk (ZERO overlapping arms!)
                // and cleanly RIGHT of "Ready for round one?"
                const revealGripX =
                    centerX + (isCompact ? -0.3 : -0.72) + pointer.x * 0.08
                const revealGripY =
                    (isCompact ? 0.2 : -0.18) + Math.sin(elapsed * 1.9) * 0.035
                const revealGripZ = 1.18

                // Dramatic curved anime draw arc pulling UP & LEFT off the Duel Disk deck
                arcMidPos.set(
                    (deckGripX + revealGripX) * 0.5 - 0.1,
                    Math.max(deckGripY, revealGripY) + 0.4,
                    Math.max(deckGripZ, revealGripZ) + 0.45
                )

                // Compute Right Hand (Arm 2) fingertip world position seamlessly across Stage 1 -> Stage 2 -> Stage 3
                if (pullT <= 0.001) {
                    tempPos.set(
                        THREE.MathUtils.lerp(entryX, deckGripX, reachT),
                        THREE.MathUtils.lerp(entryY, deckGripY, reachT) +
                            Math.sin(reachT * Math.PI) * 0.25,
                        THREE.MathUtils.lerp(entryZ, deckGripZ, reachT)
                    )
                } else {
                    const invP = 1 - pullT
                    tempPos.set(
                        invP * invP * deckGripX +
                            2 * invP * pullT * arcMidPos.x +
                            pullT * pullT * revealGripX,
                        invP * invP * deckGripY +
                            2 * invP * pullT * arcMidPos.y +
                            pullT * pullT * revealGripY,
                        invP * invP * deckGripZ +
                            2 * invP * pullT * arcMidPos.z +
                            pullT * pullT * revealGripZ
                    )
                }

                drawHandRoot.visible = drawHandAppear > 0.01
                drawHandRoot.position.copy(tempPos)

                // At the deck the card is face-down: the back of the hand faces the viewer, fingers on the
                // card back. Drawing turns the wrist over, so hand and card reveal together as one piece.
                deckGripQuat.copy(deckWorldQuat).multiply(faceDownQuat)
                revealEuler.set(
                    -0.04 + pointer.y * 0.06,
                    0.1 + pointer.x * 0.12 + Math.sin(elapsed * 1.1) * 0.025,
                    -0.11
                )
                revealQuat.setFromEuler(revealEuler)
                drawHandRoot.quaternion
                    .copy(deckGripQuat)
                    .slerp(revealQuat, smoothstep(0.05, 0.9, pullT))

                const drawHandScale =
                    (isCompact ? 0.56 : 0.8) * THREE.MathUtils.lerp(0.75, 1.0, drawHandAppear)
                drawHandRoot.scale.setScalar(drawHandScale)

                // Pose the 17 anatomical bones of Right Hand (Arm 2):
                // relaxed on the way in, closing on the card as it touches the deck
                const w2 = reducedMotion ? 0 : 1
                const pinch = smoothstep(0.3, 0.42, drawT)
                // The hand stops fidgeting once it holds the card, so the card stays seated in the grip
                const idle = w2 * (1 - pinch)
                if (drawHandRig.hand) {
                    drawHandRig.hand.bone.rotation.x =
                        drawHandRig.hand.restEuler.x + idle * Math.sin(elapsed * 1.3) * 0.018
                }
                ;(['index', 'middle', 'ring', 'pinky', 'thumb'] as const).forEach((finger, k) => {
                    blendFingerPose(
                        drawHandRig[finger],
                        REACH_POSE[finger],
                        GRIP_POSE[finger],
                        pinch,
                        idle * Math.sin(elapsed * 1.6 + k * 0.5)
                    )
                })

                // The card grows from real deck-card size to the showcase size, always anchored
                // at the pinch point so the thumb and fingers never lose it
                if (reachT > 0.97) {
                    solemnCard.group.visible = true
                    const cardScale = THREE.MathUtils.lerp(
                        (DECK_CARD_SCALE * handRoot.scale.x) / drawHandScale,
                        CARD_HELD_SCALE,
                        smoothstep(0.0, 0.8, pullT)
                    )
                    solemnCard.group.scale.setScalar(cardScale)
                    solemnCard.group.position.set(
                        cardScale * 0.02,
                        cardScale * (CARD_HEIGHT * 0.5 - CARD_GRIP_INSET / CARD_HELD_SCALE),
                        0
                    )
                    solemnCard.group.rotation.set(-0.03, 0, 0)

                    // Radiant Counter-Trap aura flares softly behind Solemn Judgment without washing out hand skin!
                    const revealGlow = smoothstep(0.4, 0.95, pullT)
                    solemnCard.haloSprite.material.opacity =
                        revealGlow * (0.36 + Math.sin(elapsed * 3.0) * 0.06)
                    solemnCard.edgeMat.emissiveIntensity = 0.4 + revealGlow * 0.85
                } else {
                    solemnCard.group.visible = false
                    solemnCard.haloSprite.material.opacity = 0
                }
            } else {
                drawHandRoot.visible = false
                solemnCard.group.visible = false
                solemnCard.haloSprite.material.opacity = 0
            }

            // =================================================================
            // ACT 3 OPENING: the right hand shows Blue-Eyes White Dragon, sets it on the Duel Disk,
            // and it flares up. Once played, the card stays on its zone.
            // =================================================================
            if (handRig.ready && handRig.duelDisk && drawHandRig.ready && smoothSummon > 0.04) {
                handRoot.updateWorldMatrix(true, true)
                const zoneMesh = handRig.duelDisk.zoneMeshes[SUMMON_ZONE]
                zoneMesh.getWorldQuaternion(zoneQuat)
                zoneMesh.localToWorld(zonePos.set(0, 0, 0.012))

                const enterT = smoothstep(0.06, 0.2, smoothSummon)
                // The hand stops short of the zone, above the disk, and slides the card onto it:
                // its fingers are behind the card, so following it down would push them through the blade
                const placeT = smoothstep(0.23, SUMMON_IMPACT - 0.08, smoothSummon)
                const releaseT = smoothstep(SUMMON_IMPACT - 0.09, SUMMON_IMPACT - 0.02, smoothSummon)
                const dropT = smoothstep(SUMMON_IMPACT - 0.045, SUMMON_IMPACT, smoothSummon)
                const leaveT = smoothstep(SUMMON_IMPACT - 0.07, SUMMON_IMPACT + 0.1, smoothSummon)

                const zoneCardScale = DECK_CARD_SCALE * handRoot.scale.x
                const cardScale = THREE.MathUtils.lerp(isCompact ? 0.72 : 1.05, zoneCardScale, placeT)

                if (smoothSummon < SUMMON_IMPACT + 0.14) {
                    const handScale3 = isCompact ? 0.66 : 0.95
                    revealEuler.set(-0.04, 0.12 + Math.sin(elapsed * 1.1) * 0.02, -0.14)
                    showQuat.setFromEuler(revealEuler)
                    drawHandRoot.quaternion.copy(showQuat).slerp(zoneQuat, placeT)

                    // Off-screen -> showing the card -> grip point that lands the card on the zone -> away
                    const startX = centerX - (isCompact ? 1.9 : 4.2)
                    const startY = -2.9
                    // Keep the whole card clear of the sidebar (the hand is closer to the camera than z = 0)
                    const contentLeft =
                        (centerX - contentFrustumWidth * 0.5) * (1 - 1.35 / camera.position.z)
                    const showX = isCompact ? centerX - 0.42 : Math.max(centerX - 2.35, contentLeft + 0.62)
                    const showY = isCompact ? -0.35 : -0.1
                    heldPos
                        .set(0, -zoneCardScale * CARD_HEIGHT * 1.75, SUMMON_HOVER)
                        .applyQuaternion(zoneQuat)
                        .add(zonePos)
                    tempPos.set(
                        THREE.MathUtils.lerp(startX, showX, enterT),
                        THREE.MathUtils.lerp(startY, showY, enterT),
                        1.35
                    )
                    tempPos.lerp(heldPos, placeT)
                    tempPos.z += Math.sin(placeT * Math.PI) * 0.35
                    tempPos.x = THREE.MathUtils.lerp(tempPos.x, startX - 0.4, leaveT)
                    tempPos.y = THREE.MathUtils.lerp(tempPos.y, startY - 0.6, leaveT)
                    tempPos.z = THREE.MathUtils.lerp(tempPos.z, 1.5, Math.sin(Math.min(1, leaveT * 1.6) * Math.PI * 0.5))

                    drawHandRoot.visible = true
                    drawHandRoot.position.copy(tempPos)
                    drawHandRoot.scale.setScalar(handScale3)
                    ;(['index', 'middle', 'ring', 'pinky', 'thumb'] as const).forEach((finger) => {
                        blendFingerPose(drawHandRig[finger], GRIP_POSE[finger], REACH_POSE[finger], releaseT, 0)
                    })
                }

                // Held: seated in the grip. Released: flat on the zone, moving with the disk.
                heldPos
                    .set(
                        cardScale * 0.02,
                        cardScale * (CARD_HEIGHT * 0.5 - CARD_GRIP_INSET / CARD_HELD_SCALE),
                        0
                    )
                    .applyQuaternion(drawHandRoot.quaternion)
                    .add(drawHandRoot.position)
                blueEyesCard.group.visible = true
                if (dropT >= 1) {
                    blueEyesCard.group.position.copy(zonePos)
                    blueEyesCard.group.quaternion.copy(zoneQuat)
                } else {
                    // Slides off the fingers at hover height, then drops flat onto the zone
                    tempPos
                        .set(0, 0, SUMMON_HOVER * (1 - dropT))
                        .applyQuaternion(zoneQuat)
                        .add(zonePos)
                    blueEyesCard.group.position.lerpVectors(heldPos, tempPos, releaseT)
                    blueEyesCard.group.quaternion.copy(drawHandRoot.quaternion).slerp(zoneQuat, releaseT)
                }
                blueEyesCard.group.scale.setScalar(cardScale)
            } else {
                blueEyesCard.group.visible = false
            }
            summon.update({
                t: smoothSummon,
                elapsed: reducedMotion ? 0 : elapsed,
                zonePosition: zonePos,
                zoneQuaternion: zoneQuat,
            })

            // =================================================================
            // CONSTELLATION & AMBIENT DUST
            // =================================================================
            const constellationAlpha = wAct5 * 0.55 + wAct4 * 0.42 + wAct6 * 0.25
            constellation.starMat.opacity = damp(
                constellation.starMat.opacity,
                Math.min(0.85, constellationAlpha),
                5,
                dt
            )
            constellation.lineMat.opacity = damp(
                constellation.lineMat.opacity,
                Math.min(0.28, constellationAlpha * 0.34),
                5,
                dt
            )
            if (!reducedMotion) {
                constellation.group.rotation.y = elapsed * 0.025 + p * 0.8
                constellation.group.rotation.x = Math.sin(elapsed * 0.1) * 0.06
                dust.rotation.y = elapsed * 0.018
            }

            camera.position.x = damp(camera.position.x, pointer.x * 0.22, 4, dt)
            camera.position.y = damp(camera.position.y, 0.15 - pointer.y * 0.12, 4, dt)
            camera.lookAt(0, -0.1, 0)

            renderer.render(scene, camera)
        }

        rafId = window.requestAnimationFrame(animate)

        return () => {
            disposed = true
            document.body.style.cursor = ''
            resizeObserver.disconnect()
            window.cancelAnimationFrame(rafId)
            window.removeEventListener('pointermove', onPointerMove)
            window.removeEventListener('click', onWindowClick)
            window.removeEventListener('resize', syncLayoutMetrics)
            pmrem.dispose()
            envTex.dispose()
            skinMicroTex.dispose()
            skinMaterial.dispose()
            scene.traverse((obj) => {
                if (
                    obj instanceof THREE.Mesh ||
                    obj instanceof THREE.Points ||
                    obj instanceof THREE.LineSegments
                ) {
                    obj.geometry?.dispose()
                    if (Array.isArray(obj.material)) {
                        obj.material.forEach((m) => m.dispose())
                    } else {
                        obj.material?.dispose()
                    }
                }
            })
            renderer.dispose()
            if (renderer.domElement.parentNode === container) {
                container.removeChild(renderer.domElement)
            }
        }
    }, [stateRef, contentRef])

    return (
        <div
            ref={mountRef}
            aria-hidden="true"
            className="fixed inset-0 z-[5] pointer-events-none select-none overflow-hidden"
        />
    )
}
