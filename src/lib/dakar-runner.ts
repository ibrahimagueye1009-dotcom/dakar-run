import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import type { ArtKit } from './dakar-scenery'

/**
 * Coureur 3D : le garçon graffeur modélisé (public/models/runner.glb, voir tools/fbx_to_glb.mjs et tools/finish_runner.py).
 * Le modèle (squelette Mixamo, sans clips d'animation) a une pose de course figée : on l'anime
 * en tournant les os autour de l'axe X du modèle (+ = vers l'arrière du personnage), par-dessus cette pose.
 */
export type RunnerRig = {
  group: THREE.Object3D
  shade: THREE.Object3D
  pose: (x: number, y: number, cycle: number, sliding: boolean, lean: number, delta?: number, speed?: number) => void
  dispose: () => void
}

// Dans l'appli mobile, le modèle est embarqué dans la page (data: URL) : voir mobile/build_web.mjs.
export const runnerModelUrl = (globalThis as { DAKAR_MODEL_URL?: string }).DAKAR_MODEL_URL ?? '/models/runner.glb'

// Os Mixamo pilotés (les clés servent aux tables d'angles ci-dessous).
const rigBones: Record<string, string> = {
  Hips: 'mixamorigHips', Spine: 'mixamorigSpine1', Head: 'mixamorigHead',
  LegL_U: 'mixamorigLeftUpLeg', LegL_L: 'mixamorigLeftLeg', LegR_U: 'mixamorigRightUpLeg', LegR_L: 'mixamorigRightLeg',
  ArmL_U: 'mixamorigLeftArm', ArmL_L: 'mixamorigLeftForeArm', ArmR_U: 'mixamorigRightArm', ArmR_L: 'mixamorigRightForeArm',
}
const footBones = ['mixamorigLeftFoot', 'mixamorigRightFoot', 'mixamorigLeftToeBase', 'mixamorigRightToeBase']

const modelScale = 2.15   // le modèle fait 1 de haut (béret compris)
const strideRate = .8     // foulées par unité de `cycle` (1 = cadence du coureur procédural)

export function loadRunnerModel(url = runnerModelUrl): Promise<GLTF> {
  return new GLTFLoader().loadAsync(url)
}

/** Libère la géométrie, les matériaux et les textures du modèle. */
export function disposeModel(root: THREE.Object3D) {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    for (const style of Array.isArray(object.material) ? object.material : [object.material]) {
      for (const value of Object.values(style)) if (value instanceof THREE.Texture) value.dispose()
      style.dispose()
    }
  })
}

type Angles = Record<string, number>

/** Angles (rad) ajoutés à la pose d'origine. Le cycle est calé pour que phase 0 = pose d'origine. */
function leg(psi: number) {
  const c = (1 - Math.cos(psi)) / 2
  const swing = Math.max(0, Math.sin(psi))
  return { hip: c, knee: -.65 * c + .75 * swing * swing }
}

export function runAngles(phase: number): Angles {
  const l = leg(phase)
  const r = leg(phase + Math.PI)
  const arm = (1 - Math.cos(phase)) / 2
  return {
    LegL_U: -l.hip, LegL_L: l.knee,
    LegR_U: .75 - r.hip, LegR_L: .65 + r.knee,
    ArmL_U: .8 * arm, ArmR_U: -.8 * arm,
    ArmL_L: 0, ArmR_L: 0,
  }
}

// Saut : une jambe en avant et repliée, l'autre tendue derrière, bras en opposition.
const airAngles: Angles = {
  LegL_U: -.15, LegL_L: .55, LegR_U: -.35, LegR_L: .95,
  ArmL_U: .25, ArmR_U: -.35, ArmL_L: .1, ArmR_L: -.1,
}

// Tacle : allongé sur le dos, jambes tendues devant, tête relevée.
const slideTilt = -1.5   // inclinaison du corps vers l'arrière (rad)
const slideDrop = .3    // descente du bassin (unités du modèle)
const slideAngles: Angles = {
  LegL_U: -.62, LegL_L: -.55, LegR_U: .05, LegR_L: .2,
  ArmL_U: -.5, ArmR_U: -.35, ArmL_L: -.1, ArmR_L: -.1,
  Spine: .2, Head: .3,
}

export function makeModelRunner(scene: THREE.Scene, kit: ArtKit, gltf: GLTF): RunnerRig {
  const model = gltf.scene
  const group = new THREE.Group()
  const holder = new THREE.Group()   // échelle + demi-tour : le modèle regarde vers +Z, la piste va vers -Z
  holder.scale.setScalar(modelScale)
  holder.rotation.y = Math.PI
  holder.add(model)
  group.add(holder)
  scene.add(group)
  const shade = kit.shadow(scene, 1.52, 1.78)

  const mesh = model.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh
  mesh.frustumCulled = false   // la boîte englobante d'origine ne suit pas l'animation
  model.updateMatrixWorld(true)

  // Os pilotés. Leurs orientations au repos sont quelconques (export Mixamo) : on mémorise pour chacun
  // les axes X (avant/arrière du modèle) et Y (vertical) exprimés dans son propre repère.
  const modelInverse = model.getWorldQuaternion(new THREE.Quaternion()).invert()
  const bones = new Map<string, { object: THREE.Object3D; rest: THREE.Quaternion; axisX: THREE.Vector3; axisY: THREE.Vector3 }>()
  for (const [key, name] of Object.entries(rigBones)) {
    const object = model.getObjectByName(name)
    if (!object) throw new Error(`os introuvable : ${name}`)
    const inverse = object.getWorldQuaternion(new THREE.Quaternion()).premultiply(modelInverse).invert()
    bones.set(key, {
      object, rest: object.quaternion.clone(),
      axisX: new THREE.Vector3(1, 0, 0).applyQuaternion(inverse),
      axisY: new THREE.Vector3(0, 1, 0).applyQuaternion(inverse),
    })
  }
  const spin = new THREE.Quaternion()
  const turn = new THREE.Quaternion()
  /** Tourne l'os de `x` autour de l'axe X du modèle (+ = vers l'arrière) puis de `y` autour de la verticale. */
  const rotate = (key: string, x: number, y = 0) => {
    const bone = bones.get(key)!
    bone.object.quaternion.copy(bone.rest).multiply(spin.setFromAxisAngle(bone.axisX, x))
    if (y) bone.object.quaternion.multiply(turn.setFromAxisAngle(bone.axisY, y))
  }

  const hips = bones.get('Hips')!.object
  const restHip = hips.position.clone()
  // Direction « haut » du modèle dans le repère du parent des hanches (pour monter/descendre le bassin).
  const hipUp = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent!.getWorldQuaternion(new THREE.Quaternion()).premultiply(modelInverse).invert())
  // Sommets des pieds (un sur quatre suffit) : on les suit pour que la semelle touche toujours le sol.
  const feet = (() => {
    const slots = new Set(mesh.skeleton.bones.map((item, index) => footBones.includes(item.name) ? index : -1).filter((index) => index >= 0))
    const indices = mesh.geometry.getAttribute('skinIndex')
    const weights = mesh.geometry.getAttribute('skinWeight')
    const list: number[] = []
    for (let vertex = 0; vertex < indices.count; vertex += 4) {
      let best = 0
      for (let k = 1; k < 4; k++) if (weights.getComponent(vertex, k) > weights.getComponent(vertex, best)) best = k
      if (slots.has(indices.getComponent(vertex, best)) && weights.getComponent(vertex, best) > .6) list.push(vertex)
    }
    return list
  })()
  const driven = ['LegL_U', 'LegL_L', 'LegR_U', 'LegR_L', 'ArmL_U', 'ArmR_U', 'ArmL_L', 'ArmR_L']

  let lying = 0
  let air = 0
  const point = new THREE.Vector3()

  const pose: RunnerRig['pose'] = (x, y, cycle, sliding, lean, delta = 0, speed = 14) => {
    lying = THREE.MathUtils.damp(lying, sliding ? 1 : 0, 22, delta)
    air = THREE.MathUtils.damp(air, !sliding && y > .05 ? 1 : 0, 18, delta)
    if (delta === 0) { lying = sliding ? 1 : 0; air = !sliding && y > .05 ? 1 : 0 }

    shade.position.x = x + .16
    shade.scale.x = sliding ? 1.75 : 1.46 - y * .15
    shade.scale.y = sliding ? 2.5 : 1.8 - y * .17
    group.position.set(x, y, .12)
    group.rotation.z = -lean * .10
    group.rotation.y = -lean * .10

    const phase = cycle * strideRate
    const run = runAngles(phase)
    for (const name of driven) {
      const flight = THREE.MathUtils.lerp(run[name], airAngles[name], air)
      rotate(name, THREE.MathUtils.lerp(flight, slideAngles[name], lying))
    }
    const stride = 1 - Math.max(air, lying)
    // Vitesse : le buste se penche un peu plus en avant.
    const forwardLean = THREE.MathUtils.clamp((speed - 14) / 20, 0, 1) * .08 * stride
    rotate('Spine', THREE.MathUtils.lerp(.04 * stride - forwardLean, slideAngles.Spine, lying), Math.sin(phase) * .12 * stride)
    rotate('Head', THREE.MathUtils.lerp(-.04 * stride - air * .12, slideAngles.Head, lying), -Math.sin(phase) * .06 * stride)
    rotate('Hips', slideTilt * lying - air * .08, -Math.sin(phase) * .07 * stride)
    hips.position.copy(restHip).addScaledVector(hipUp, -slideDrop * lying)

    // Course : un pied reste toujours posé, le corps monte et descend avec la foulée.
    if (stride > .001) {
      model.updateMatrixWorld(true)
      mesh.skeleton.update()
      let lowest = Infinity
      for (const vertex of feet) lowest = Math.min(lowest, mesh.getVertexPosition(vertex, point).applyMatrix4(mesh.matrixWorld).y)
      const shift = (y - lowest) / modelScale
      hips.position.addScaledVector(hipUp, THREE.MathUtils.clamp(shift, -.08, .04) * stride)
    }
  }

  return {
    group, shade, pose,
    dispose() {
      scene.remove(group, shade)
      disposeModel(model)
    },
  }
}
