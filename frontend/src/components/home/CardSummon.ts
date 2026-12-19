import * as THREE from 'three'

export interface CardSummonFrame {
    /** Scrubbed summon progress, 0..1. The card touches the Duel Disk at SUMMON_IMPACT. */
    t: number
    elapsed: number
    /** Where the card lies on the Duel Disk, in world space. */
    zonePosition: THREE.Vector3
    zoneQuaternion: THREE.Quaternion
}

export interface CardSummonRig {
    group: THREE.Group
    update: (frame: CardSummonFrame) => void
}

/** Progress at which the card lands on its zone; every effect is timed from here. */
export const SUMMON_IMPACT = 0.42

function ramp(edge0: number, edge1: number, x: number) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
    return t * t * (3 - 2 * t)
}

const UV_VERTEX = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`

const NOISE = `
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
        );
    }
`

function additive(uniforms: Record<string, THREE.IUniform>, fragmentShader: string) {
    return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: UV_VERTEX,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    })
}

/**
 * Card activation: light column, shockwaves and sparks from the card as it lands on the Duel Disk.
 * Purely a function of scroll progress, so it plays backwards when scrolling up.
 */
export function createCardSummon(): CardSummonRig {
    const group = new THREE.Group()
    group.visible = false

    // --- Light column and shockwaves at the card ------------------------------
    const columnUniforms = { uPower: { value: 0 }, uTime: { value: 0 } }
    const columnGeo = new THREE.PlaneGeometry(1, 1)
    columnGeo.translate(0, 0.5, 0)
    const column = new THREE.Mesh(
        columnGeo,
        additive(
            columnUniforms,
            `
            uniform float uPower;
            uniform float uTime;
            varying vec2 vUv;
            ${NOISE}
            void main() {
                float x = abs(vUv.x - 0.5) * 2.0;
                float core = exp(-x * x * 26.0);
                float halo = exp(-x * x * 5.0) * 0.4;
                float streaks = 0.6 + 0.4 * noise(vec2(vUv.x * 22.0, vUv.y * 5.0 - uTime * 5.0));
                float fade = smoothstep(1.0, 0.15, vUv.y) * smoothstep(0.0, 0.03, vUv.y);
                vec3 color = mix(vec3(1.0, 0.62, 0.16), vec3(1.0), core * 0.8);
                gl_FragColor = vec4(color, (core + halo) * streaks * fade * uPower);
            }
        `
        )
    )
    column.renderOrder = 3
    group.add(column)

    const rings = [0, 1, 2].map(() => {
        const uniforms = { uPower: { value: 0 } }
        const ring = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            additive(
                uniforms,
                `
                uniform float uPower;
                varying vec2 vUv;
                void main() {
                    float d = length(vUv - 0.5) * 2.0;
                    float line = exp(-pow((d - 0.86) * 24.0, 2.0)) + exp(-pow((d - 0.8) * 7.0, 2.0)) * 0.3;
                    gl_FragColor = vec4(vec3(1.0, 0.78, 0.35), min(1.0, line) * uPower * step(d, 1.0));
                }
            `
            )
        )
        ring.renderOrder = 4
        group.add(ring)
        return { ring, uniforms }
    })

    // --- Sparks thrown up from the card ----------------------------------------
    const sparkCount = 170
    const seeds = new Float32Array(sparkCount * 3)
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
    const sparkGeo = new THREE.BufferGeometry()
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sparkCount * 3), 3))
    sparkGeo.setAttribute('seed', new THREE.BufferAttribute(seeds, 3))
    const sparkUniforms = { uT: { value: 0 }, uPower: { value: 0 } }
    const sparks = new THREE.Points(
        sparkGeo,
        new THREE.ShaderMaterial({
            uniforms: sparkUniforms,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            vertexShader: `
                attribute vec3 seed;
                uniform float uT;
                varying float vLife;
                void main() {
                    float life = clamp(uT * (0.7 + seed.z * 0.9) - seed.x * 0.25, 0.0, 1.0);
                    float angle = seed.y * 6.2831 + life * 2.5;
                    float spread = (0.15 + seed.z * 1.5) * sqrt(life);
                    vec3 p = vec3(cos(angle) * spread, life * (1.0 + seed.x * 2.6), sin(angle) * spread * 0.6);
                    vLife = sin(life * 3.14159);
                    vec4 mv = modelViewMatrix * vec4(p, 1.0);
                    gl_Position = projectionMatrix * mv;
                    gl_PointSize = (3.0 + seed.y * 7.0) * (7.0 / -mv.z);
                }
            `,
            fragmentShader: `
                uniform float uPower;
                varying float vLife;
                void main() {
                    float d = length(gl_PointCoord - 0.5) * 2.0;
                    gl_FragColor = vec4(vec3(1.0, 0.84, 0.5), pow(max(0.0, 1.0 - d), 2.0) * vLife * uPower);
                }
            `,
        })
    )
    sparks.frustumCulled = false
    sparks.renderOrder = 4
    group.add(sparks)

    // Real light, so the hands and the Duel Disk react to the flash
    const light = new THREE.PointLight('#ffd27a', 0, 9, 1.5)
    group.add(light)

    const normal = new THREE.Vector3()

    const update = (frame: CardSummonFrame) => {
        const { t, elapsed, zonePosition, zoneQuaternion } = frame
        const impact = SUMMON_IMPACT
        // The light stays in the scene at zero intensity: hiding it would force a shader recompile
        const active = t > impact - 0.02 && t < impact + 0.36
        ;[column, sparks, ...rings.map((r) => r.ring)].forEach((o) => {
            o.visible = active
        })
        if (!active) {
            light.intensity = 0
            return
        }

        normal.set(0, 0, 1).applyQuaternion(zoneQuaternion)

        // Column + shockwaves
        const columnPower = ramp(impact, impact + 0.04, t) * (1 - ramp(impact + 0.16, impact + 0.3, t))
        column.position.copy(zonePosition).addScaledVector(normal, 0.04)
        column.scale.set(1.5, 4.6, 1)
        columnUniforms.uPower.value = columnPower * 0.9
        columnUniforms.uTime.value = elapsed

        rings.forEach(({ ring, uniforms }, i) => {
            const life = Math.max(0, Math.min(1, (t - impact - i * 0.03) / 0.17))
            ring.position.copy(zonePosition).addScaledVector(normal, 0.05 + i * 0.02)
            ring.quaternion.copy(zoneQuaternion)
            ring.scale.setScalar(0.3 + (1 - Math.pow(1 - life, 2)) * (2.6 + i * 0.7))
            uniforms.uPower.value = life > 0 ? Math.pow(1 - life, 1.5) : 0
        })

        sparks.position.copy(zonePosition)
        sparkUniforms.uT.value = Math.max(0, (t - impact) / 0.34)
        sparkUniforms.uPower.value = ramp(impact, impact + 0.02, t)

        light.position.copy(zonePosition).addScaledVector(normal, 0.7)
        light.intensity = columnPower * 4.5
    }

    return { group, update }
}
