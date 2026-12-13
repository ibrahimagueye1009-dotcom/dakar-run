// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { makeModelRunner } from './dakar-runner'
import type { ArtKit } from './dakar-scenery'

const file = readFileSync(resolve(__dirname, '../../public/models/runner.glb'))
const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer

// Node ne sait pas décoder les images : on garde la géométrie et le squelette, avec des textures vides.
const load = (): Promise<GLTF> => {
  const loader = new GLTFLoader()
  loader.register(() => ({ name: 'test_sans_textures', loadTexture: async () => new THREE.Texture() }))
  return loader.parseAsync(buffer, '')
}

// Faux kit : seule l'ombre est utilisée par le coureur 3D.
const kit = { shadow: () => new THREE.Mesh() } as unknown as ArtKit

async function setup() {
  const gltf = await load()
  const scene = new THREE.Scene()
  const rig = makeModelRunner(scene, kit, gltf)
  const bounds = () => {
    rig.group.updateMatrixWorld(true)
    const box = new THREE.Box3()
    gltf.scene.traverse((object) => {
      if (object instanceof THREE.SkinnedMesh) {
        object.skeleton.update()
        box.union(new THREE.Box3().setFromObject(object, true))
      }
    })
    return box
  }
  const bone = (name: string) => gltf.scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
  const run = (steps: number, y = 0, sliding = false, speed = 20) => {
    for (let step = 0; step < steps; step++) rig.pose(0, y, step * .35, sliding, 0, 1 / 60, speed)
  }
  return { rig, bounds, bone, run }
}

describe('coureur 3D (garçon graffeur)', () => {
  it('contient un seul maillage skinné et les os attendus', async () => {
    const gltf = await load()
    let skinned = 0
    gltf.scene.traverse((object) => { if (object instanceof THREE.SkinnedMesh) skinned++ })
    expect(skinned).toBe(1)
    for (const name of ['mixamorigHips', 'mixamorigSpine1', 'mixamorigHead', 'mixamorigLeftUpLeg', 'mixamorigRightFoot', 'mixamorigLeftHand', 'mixamorigRightForeArm']) {
      expect(gltf.scene.getObjectByName(name)).toBeTruthy()
    }
  })

  it('court vers -Z, au sol et à la bonne taille', async () => {
    const { rig, bounds, bone, run } = await setup()
    run(40)
    const box = bounds()
    expect(box.min.y).toBeGreaterThan(-.15)
    expect(box.min.y).toBeLessThan(.2)
    expect(box.max.y).toBeGreaterThan(1.9)
    expect(box.max.y).toBeLessThan(2.3)
    expect(bone('mixamorigHead').z).toBeLessThan(bone('mixamorigHips').z)   // la tête est devant les hanches
    rig.dispose()
  })

  it('garde un pied au sol pendant tout le cycle de course', async () => {
    const { rig, bounds, run } = await setup()
    let lowest = Infinity
    let highest = -Infinity
    for (let step = 0; step < 90; step++) {
      rig.pose(0, 0, step * .25, false, 0, 1 / 60, 20)
      const box = bounds()
      lowest = Math.min(lowest, box.min.y)
      highest = Math.max(highest, box.min.y)
    }
    expect(lowest).toBeGreaterThan(-.2)
    expect(highest).toBeLessThan(.25)
    run(1)
    rig.dispose()
  })

  it('en tacle, reste au-dessus du sol et sous la banderole (bas à 1,36 m)', async () => {
    const { rig, bounds, run } = await setup()
    run(60, 0, true)
    const box = bounds()
    expect(box.max.y).toBeLessThan(1.3)
    expect(box.min.y).toBeGreaterThan(-.1)
    rig.dispose()
  })

  it('en saut, les pieds décollent du sol', async () => {
    const { rig, bone, run } = await setup()
    run(30)
    run(40, 1.2)
    expect(Math.min(bone('mixamorigLeftFoot').y, bone('mixamorigRightFoot').y)).toBeGreaterThan(1.2 + .1)
    rig.dispose()
  })
})
