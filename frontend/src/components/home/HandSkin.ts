import * as THREE from 'three'

const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'] as const

function gauss(d: number, radius: number) {
    return Math.exp(-(d * d) / (radius * radius))
}

/**
 * Bakes skin tone variation into vertex colors, once at load: flushed fingertips and
 * joints, a pinker palm, darker creases (from mesh concavity) and lighter nails.
 * Must run on the bind-pose geometry; every clone of the hand shares the result.
 */
export function bakeSkinVertexColors(mesh: THREE.SkinnedMesh) {
    const geo = mesh.geometry
    const pos = geo.getAttribute('position')
    const nor = geo.getAttribute('normal')
    const index = geo.getIndex()
    if (!index) return
    const count = pos.count

    // Weld UV-seam duplicates so shading has no visible seams
    const weld = new Int32Array(count)
    const seen = new Map<string, number>()
    for (let i = 0; i < count; i++) {
        const key = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`
        const first = seen.get(key)
        if (first === undefined) seen.set(key, i)
        weld[i] = first ?? i
    }

    const neighbors: Set<number>[] = Array.from({ length: count }, () => new Set<number>())
    for (let t = 0; t < index.count; t += 3) {
        const a = weld[index.getX(t)]
        const b = weld[index.getX(t + 1)]
        const c = weld[index.getX(t + 2)]
        neighbors[a].add(b).add(c)
        neighbors[b].add(a).add(c)
        neighbors[c].add(a).add(b)
    }

    // Concavity: how far the neighbor average sits above the surface, relative to edge length
    const p = new THREE.Vector3()
    const n = new THREE.Vector3()
    const q = new THREE.Vector3()
    const avg = new THREE.Vector3()
    let cavity = new Float32Array(count)
    for (let i = 0; i < count; i++) {
        if (weld[i] !== i || neighbors[i].size === 0) continue
        p.fromBufferAttribute(pos, i)
        n.fromBufferAttribute(nor, i)
        avg.set(0, 0, 0)
        let edge = 0
        neighbors[i].forEach((j) => {
            q.fromBufferAttribute(pos, j)
            avg.add(q)
            edge += q.distanceTo(p)
        })
        avg.divideScalar(neighbors[i].size).sub(p)
        edge /= neighbors[i].size
        cavity[i] = avg.dot(n) / Math.max(edge, 1e-6)
    }
    for (let pass = 0; pass < 2; pass++) {
        const next = new Float32Array(count)
        for (let i = 0; i < count; i++) {
            if (weld[i] !== i) continue
            let sum = cavity[i] * 2
            neighbors[i].forEach((j) => (sum += cavity[j]))
            next[i] = sum / (neighbors[i].size + 2)
        }
        cavity = next
    }

    // Bind-space joints
    const { bones, boneInverses } = mesh.skeleton
    const bindOf = (name: string) => {
        const i = bones.findIndex((b) => b.name === name)
        return i < 0 ? null : boneInverses[i].clone().invert()
    }
    const joints: THREE.Vector3[] = []
    const tips: { inv: THREE.Matrix4; pos: THREE.Vector3; length: number }[] = []
    FINGERS.forEach((f) => {
        for (let k = 1; k <= 3; k++) {
            const m = bindOf(`${f}_0${k}`)
            if (!m) continue
            if (f !== 'thumb' || k > 1) joints.push(new THREE.Vector3().setFromMatrixPosition(m))
            if (k === 3) {
                const inv = m.clone().invert()
                // Real fingertip length: furthest vertex along the distal bone
                let length = 0
                for (let i = 0; i < count; i++) {
                    q.fromBufferAttribute(pos, i).applyMatrix4(inv)
                    if (Math.hypot(q.x, q.z) < 0.05 && q.y < 0.16) length = Math.max(length, q.y)
                }
                tips.push({ inv, pos: new THREE.Vector3(0, length, 0).applyMatrix4(m), length })
            }
        }
    })

    const colors = new Float32Array(count * 3)
    const local = new THREE.Vector3()
    const localN = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
        p.fromBufferAttribute(pos, i)
        n.fromBufferAttribute(nor, i)

        let flush = 0
        let nail = 0
        tips.forEach((tip) => {
            flush = Math.max(flush, gauss(p.distanceTo(tip.pos), 0.085) * 0.95)
            local.copy(p).applyMatrix4(tip.inv)
            if (local.y > 0 && local.y < tip.length && Math.hypot(local.x, local.z) < 0.05) {
                localN.copy(n).transformDirection(tip.inv)
                const along = local.y / tip.length
                nail = Math.max(
                    nail,
                    THREE.MathUtils.smoothstep(-localN.z, 0.62, 0.8) *
                        THREE.MathUtils.smoothstep(along, 0.36, 0.48)
                )
            }
        })
        joints.forEach((j) => {
            flush = Math.max(flush, gauss(p.distanceTo(j), 0.05) * (n.z < 0 ? 0.6 : 0.42))
        })
        // Palm side is pinker than the back of the hand; the forearm stays neutral
        const onHand = THREE.MathUtils.smoothstep(p.y, 0.78, 0.95)
        flush = Math.min(1, flush + onHand * Math.max(0, n.z) * 0.28)

        const crease = THREE.MathUtils.clamp(cavity[weld[i]] * 5, 0, 1)
        const ridge = THREE.MathUtils.clamp(-cavity[weld[i]] * 1.2, 0, 0.12)
        const shade = 1 - crease * 0.42 + ridge

        const red = flush * (1 - nail) + crease * 0.5
        colors[i * 3] = shade * (1 + nail * 0.08)
        colors[i * 3 + 1] = shade * (1 - red * 0.3 + nail * 0.04)
        colors[i * 3 + 2] = shade * (1 - red * 0.3 + nail * 0.16)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

/** Physical skin with a cheap subsurface look: light wraps past the terminator, red the furthest. */
export function createSkinMaterial(microTexture: THREE.Texture) {
    const material = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#cb9274'),
        vertexColors: true,
        roughness: 0.74,
        metalness: 0,
        roughnessMap: microTexture,
        bumpMap: microTexture,
        bumpScale: 0.35,
        sheen: 0.35,
        sheenRoughness: 0.55,
        sheenColor: new THREE.Color('#ff9a78'),
        ior: 1.4,
    })
    material.onBeforeCompile = (shader) => {
        const lambert = 'vec3 irradiance = dotNL * directLight.color;'
        const chunk = THREE.ShaderChunk.lights_physical_pars_fragment
        if (!chunk.includes(lambert)) return // three changed its chunk: keep standard shading
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <lights_physical_pars_fragment>',
            chunk.replace(
                lambert,
                `${lambert}
                vec3 skinWrap = vec3( 0.34, 0.13, 0.08 );
                vec3 skinIrradiance = saturate( ( dot( geometryNormal, directLight.direction ) + skinWrap ) / ( 1.0 + skinWrap ) ) * directLight.color;`
            ).replace(
                /reflectedLight\.directDiffuse \+= irradiance \*/,
                'reflectedLight.directDiffuse += skinIrradiance *'
            )
        )
    }
    return material
}
