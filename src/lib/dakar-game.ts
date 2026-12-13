import * as THREE from 'three'
import { buildCity, makeKit, randomSource } from './dakar-scenery'
import type { ArtKit } from './dakar-scenery'
import { disposeModel, loadRunnerModel, makeModelRunner } from './dakar-runner'
import type { RunnerRig } from './dakar-runner'

export type Direction = 'left' | 'right' | 'up' | 'down'
export type GameState = { distance: number; score: number; coins: number; speed: number }

type Hooks = {
  onStats: (stats: GameState) => void
  onCrash: (stats: GameState) => void
  onSound: (event: 'start' | 'coin' | 'jump' | 'crash') => void
  onUnavailable: () => void
}

export type RunnerGame = ReturnType<typeof createRunnerGame>
type PropKind = 'bus' | 'hurdle' | 'banner' | 'coin'
type Obstacle = Exclude<PropKind, 'coin'>
type RoadProp = { kind: PropKind; at: number; lane: number; mesh: THREE.Group }

const laneWidth = 3.5
const lanes = [-1, 0, 1]
const forward = new THREE.Vector3(0, 1, 0)

function busFactory(kit: ArtKit) {
  const { box, tube, quad, flat, texture, material, shadow } = kit
  const blue = flat(0x214f8a, .2, .55)
  const gold = flat(0xe5a820, .13, .52)
  const red = flat(0xa7332a)
  const trim = flat(0xe6d4a6)
  const glass = flat(0x203c47, .28, .25)
  const iron = flat(0x2d302d, .18, .65)
  const tire = flat(0x24221c)
  const tail = material(new THREE.MeshStandardMaterial({ color: 0xc93b29, emissive: 0x552218, emissiveIntensity: .58, roughness: .4 }))
  const brake = flat(0xe28c2e)
  const shape = new THREE.Shape()
  shape.moveTo(-1.21, .71)
  shape.lineTo(1.21, .71)
  shape.lineTo(1.24, 2.73)
  shape.quadraticCurveTo(1.22, 3.13, .83, 3.19)
  shape.lineTo(-.83, 3.19)
  shape.quadraticCurveTo(-1.22, 3.13, -1.24, 2.73)
  shape.closePath()
  const coach = kit.geometry(new THREE.ExtrudeGeometry(shape, { depth: 4.48, bevelThickness: .085, bevelSize: .085, bevelSegments: 2, steps: 1, curveSegments: 4 }))
  coach.translate(0, 0, -2.24)
  const painted = material(new THREE.MeshStandardMaterial({ roughness: .76, map: texture(256, 128, (context) => {
    context.fillStyle = '#1e4e84'
    context.fillRect(0, 0, 256, 128)
    context.fillStyle = '#d8a32e'
    context.fillRect(0, 0, 256, 19)
    context.fillRect(0, 108, 256, 9)
    context.fillStyle = '#b13e31'
    context.fillRect(0, 21, 256, 5)
    context.fillRect(0, 101, 256, 5)
    for (let index = 12; index < 256; index += 22) {
      context.fillStyle = index % 3 === 0 ? '#efb442' : '#f4ddb2'
      context.beginPath()
      context.moveTo(index, 30)
      context.lineTo(index + 8, 40)
      context.lineTo(index, 50)
      context.lineTo(index - 8, 40)
      context.fill()
      context.fillRect(index - 1.5, 89, 3, 6)
    }
    context.fillStyle = '#ffe1a0'
    context.textAlign = 'center'
    context.font = 'bold 22px sans-serif'
    context.fillText('CAR RAPIDE', 128, 79)
    context.globalAlpha = .16
    context.fillStyle = '#ede0b9'
    const random = randomSource(82)
    for (let index = 0; index < 280; index++) context.fillRect(random() * 256, random() * 128, random() * 3, 1)
  }) }))
  const sign = material(new THREE.MeshStandardMaterial({ map: texture(160, 44, (context) => {
    context.fillStyle = '#d7a532'
    context.fillRect(0, 0, 160, 44)
    context.fillStyle = '#1e3652'
    context.font = 'bold 27px sans-serif'
    context.textAlign = 'center'
    context.fillText('DAKAR', 80, 31)
  }) }))

  return () => {
    const vehicle = new THREE.Group()
    shadow(vehicle, 4.25, 6.4, .34, .22)
    vehicle.add(new THREE.Mesh(coach, gold))
    box(vehicle, iron, 2.38, .24, 4.56, 0, .56, 0)
    box(vehicle, blue, 2.5, .77, 4.51, 0, .96, 0)
    box(vehicle, iron, 2.6, .15, .24, 0, .57, 2.37)
    box(vehicle, trim, 2.64, .125, .2, 0, .72, -2.35)
    box(vehicle, red, 2.44, .10, .15, 0, 1.5, 2.33)
    quad(vehicle, painted, 2.42, .76, 0, 1.13, 2.331)
    quad(vehicle, sign, 1.02, .28, 0, 2.93, 2.33)
    box(vehicle, glass, 2.16, .8, .1, 0, 2.3, -2.30)
    box(vehicle, iron, .07, .82, .035, 0, 2.3, -2.365)

    for (const side of [-1, 1]) {
      const face = quad(vehicle, painted, 4.45, .82, side * 1.327, 1.25, 0)
      face.rotation.y = side * Math.PI / 2
      box(vehicle, trim, .045, .04, 4.45, side * 1.345, 1.67, 0)
      box(vehicle, blue, .89, 1.01, .09, side * .56, 2.29, 2.309)
      box(vehicle, glass, .75, .79, .13, side * .56, 2.34, 2.314)
      box(vehicle, tail, .22, .21, .105, side * 1.02, 1.00, 2.36)
      box(vehicle, brake, .21, .095, .10, side * 1.02, 1.16, 2.354)
      box(vehicle, trim, .36, .2, .10, side * .86, 1.05, -2.36)
      box(vehicle, iron, .08, .86, .08, side * 1.0, 3.32, 0)
      box(vehicle, iron, .055, .06, 3.73, side * 1.03, 3.41, 0)
      for (const crossbar of [-1.65, -.8, .05, .85, 1.65]) box(vehicle, iron, 2.06, .045, .055, 0, 3.38, crossbar)
      for (const z of [-1.55, -.52, .54, 1.59]) {
        box(vehicle, blue, .06, .81, .88, side * 1.285, 2.35, z)
        box(vehicle, glass, .07, .66, .76, side * 1.31, 2.37, z)
        box(vehicle, iron, .022, .62, .027, side * 1.35, 2.37, z + .15)
      }
      for (const z of [-1.5, 1.51]) {
        const wheel = tube(vehicle, tire, .48, .31, .48, side * 1.11, .48, z)
        wheel.rotation.z = Math.PI / 2
        const hub = tube(vehicle, trim, .237, .055, .237, side * 1.281, .48, z)
        hub.rotation.z = Math.PI / 2
      }
    }
    box(vehicle, trim, .49, .14, .09, 0, .81, 2.37)
    return vehicle
  }
}

function makeObstacles(kit: ArtKit) {
  const { box, flat, quad, texture, material, shadow, tube } = kit
  const bus = busFactory(kit)
  const painted = material(new THREE.MeshStandardMaterial({ map: texture(128, 48, (context) => {
    context.fillStyle = '#ecd7a7'
    context.fillRect(0, 0, 128, 48)
    context.fillStyle = '#b74930'
    for (let index = -24; index < 152; index += 37) {
      context.beginPath()
      context.moveTo(index, 48)
      context.lineTo(index + 23, 48)
      context.lineTo(index + 48, 0)
      context.lineTo(index + 25, 0)
      context.fill()
    }
  }) }))
  const notice = material(new THREE.MeshStandardMaterial({ map: texture(256, 80, (context) => {
    context.fillStyle = '#bb472b'
    context.fillRect(0, 0, 256, 80)
    context.fillStyle = '#f6d8a7'
    context.fillRect(0, 0, 256, 6)
    context.fillRect(0, 74, 256, 6)
    context.font = 'bold 29px sans-serif'
    context.textAlign = 'center'
    context.fillText('↓   BAISSE-TOI   ↓', 128, 50)
  }) }))
  const iron = flat(0x60564b, .14)
  const clay = flat(0xa85435)
  const bright = material(new THREE.MeshStandardMaterial({ color: 0xffd572, metalness: .5, roughness: .27, emissive: 0xa55e12, emissiveIntensity: .68 }))
  const brim = material(new THREE.MeshStandardMaterial({ color: 0xffdc6a, metalness: .22, roughness: .32, emissive: 0xce8617, emissiveIntensity: .76 }))
  const center = material(new THREE.MeshStandardMaterial({ color: 0xc17721, metalness: .34, roughness: .4, emissive: 0x7d460d, emissiveIntensity: .4 }))
  const rim = kit.geometry(new THREE.TorusGeometry(.245, .045, 6, 16))
  const diamond = kit.geometry(new THREE.OctahedronGeometry(.12))

  return {
    bus,
    hurdle: () => {
      const prop = new THREE.Group()
      shadow(prop, 3.65, 1.25, .13, .13)
      for (const side of [-1, 1]) {
        box(prop, iron, .24, .12, .68, side * 1.06, .064, 0)
        box(prop, clay, .14, .74, .16, side * 1.06, .45, 0)
      }
      box(prop, clay, 2.66, .45, .20, 0, .61, 0)
      quad(prop, painted, 2.66, .43, 0, .61, .105)
      return prop
    },
    banner: () => {
      const prop = new THREE.Group()
      shadow(prop, 3.6, .90)
      for (const side of [-1, 1]) {
        box(prop, iron, .27, .13, .63, side * 1.38, .065, 0)
        box(prop, iron, .10, 2.79, .10, side * 1.38, 1.39, 0)
      }
      box(prop, clay, 2.85, .83, .10, 0, 1.77, 0)
      quad(prop, notice, 2.83, .81, 0, 1.77, .054)
      return prop
    },
    coin: () => {
      const prop = new THREE.Group()
      const disc = tube(prop, bright, .258, .075, .258, 0, 0, 0)
      disc.rotation.x = Math.PI / 2
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(rim, brim)
        edge.position.z = side * .041
        prop.add(edge)
        const stamp = new THREE.Mesh(diamond, center)
        stamp.position.z = side * .049
        stamp.scale.set(.77, 1.13, .15)
        prop.add(stamp)
      }
      return prop
    },
  }
}

/** Coureur procédural (cubes et sphères) : sert de secours tant que le modèle 3D n'est pas chargé. */
function makeProceduralRunner(scene: THREE.Scene, kit: ArtKit): RunnerRig {
  const { ball, flat, quad, texture, material, shadow } = kit
  const group = new THREE.Group()
  const shade = shadow(scene, 1.52, 1.78)
  const skin = flat(0x69412b, 0, .82)
  const darkSkin = flat(0x57321f, 0, .8)
  const shirt = flat(0xe9ac1f, 0, .68)
  const trim = flat(0x275340)
  const shorts = flat(0x28634f)
  const hair = flat(0x211d19)
  const shoe = flat(0xe9e7d3)
  const sole = flat(0x92978b)
  const jersey = material(new THREE.MeshStandardMaterial({ map: texture(96, 104, (context) => {
    context.clearRect(0, 0, 96, 104)
    context.textAlign = 'center'
    context.fillStyle = '#244839'
    context.font = 'bold 17px sans-serif'
    context.fillText('DAKAR', 48, 23)
    context.font = 'bold 60px sans-serif'
    context.fillText('17', 48, 82)
  }), transparent: true, alphaTest: .1, roughness: 1 }))

  const hips = ball(group, shorts, .315, .26, .226, 0, 1.1, 0)
  const torso = new THREE.Group()
  group.add(torso)
  ball(torso, shirt, .34, .385, .2, 0, .22, 0)
  ball(torso, trim, .127, .084, .132, 0, .557, -.015)
  ball(torso, darkSkin, .105, .117, .098, 0, .606, -.034)
  ball(torso, skin, .182, .224, .177, 0, .796, -.056)
  for (const side of [-1, 1]) ball(torso, darkSkin, .037, .064, .045, side * .176, .793, -.045)
  ball(torso, hair, .185, .138, .178, 0, .912, -.023)
  quad(torso, jersey, .39, .41, 0, .232, .192)

  const limbs = [-1, 1].map((side) => {
    const foot = new THREE.Group()
    ball(foot, shoe, .106, .092, .216, 0, .031, -.073)
    ball(foot, sole, .11, .037, .221, 0, -.036, -.078)
    group.add(foot)
    return {
      side, foot,
      thigh: ball(group, shorts, .164, .2, .15, 0, 0, 0),
      calf: ball(group, skin, .105, .2, .105, 0, 0, 0),
      sleeve: ball(group, shirt, .153, .2, .137, 0, 0, 0),
      forearm: ball(group, skin, .092, .2, .087, 0, 0, 0),
      hand: ball(group, darkSkin, .085, .108, .076, 0, 0, 0),
    }
  })

  const vector = new THREE.Vector3()
  const shoulder = new THREE.Vector3()
  const elbow = new THREE.Vector3()
  const wrist = new THREE.Vector3()
  const waist = new THREE.Vector3()
  const knee = new THREE.Vector3()
  const foot = new THREE.Vector3()

  const pointBetween = (mesh: THREE.Object3D, start: THREE.Vector3, end: THREE.Vector3, overlap: number) => {
    vector.subVectors(end, start)
    mesh.scale.y = vector.length() / 2 + overlap
    mesh.position.copy(start).lerp(end, .5)
    mesh.quaternion.setFromUnitVectors(forward, vector.normalize())
  }

  scene.add(group)
  return {
    group, shade,
    dispose() { scene.remove(group, shade) },
    pose(x: number, y: number, cycle: number, sliding: boolean, lean: number) {
      shade.position.x = x + .16
      shade.scale.x = sliding ? 1.75 : 1.46 - y * .15
      shade.scale.y = sliding ? 2.5 : 1.8 - y * .17
      group.position.set(x, y, .12)
      group.rotation.z = -lean * .10
      group.rotation.y = -lean * .10
      const bounce = y > .05 || sliding ? 0 : Math.sin(cycle * 2) * .055
      const hipHeight = (sliding ? .42 : 1.1) + bounce
      hips.position.y = hipHeight
      torso.position.set(0, hipHeight + (sliding ? .08 : .18), 0)
      torso.rotation.x = sliding ? .91 : .17
      torso.rotation.y = sliding ? 0 : Math.sin(cycle) * .09
      for (const limb of limbs) {
        const wave = Math.sin(cycle + (limb.side > 0 ? Math.PI : 0))
        const swing = y > .05 ? limb.side * .55 : wave
        const side = limb.side
        waist.set(side * .19, hipHeight, 0)
        knee.set(side * .21, sliding ? .30 : .59 + Math.max(0, swing) * .17, sliding ? -.54 : -.34 * swing)
        foot.set(side * .22, sliding ? .135 : .125 + Math.max(0, -swing) * .38 + (y > .05 ? .17 : 0), sliding ? -.98 : -.57 * swing + .10)
        pointBetween(limb.thigh, waist, knee, .075)
        pointBetween(limb.calf, knee, foot, .058)
        limb.foot.position.copy(foot)
        limb.foot.rotation.x = sliding ? -.08 : -.38 * swing
        const counter = -swing
        shoulder.set(side * .32, sliding ? .82 : 1.71 + bounce, sliding ? .25 : .035)
        elbow.set(side * .415, sliding ? .55 : 1.39 + bounce, sliding ? .02 : .19 - .25 * counter)
        wrist.set(side * .40, sliding ? .44 : 1.44 + bounce + .18 * counter, sliding ? -.27 : -.13 - .29 * counter)
        pointBetween(limb.sleeve, shoulder, elbow, .057)
        pointBetween(limb.forearm, elbow, wrist, .058)
        limb.hand.position.copy(wrist)
      }
    },
  }
}

export function createRunnerGame(host: HTMLDivElement, hooks: Hooks) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.16
  host.append(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xedc69f)
  scene.fog = new THREE.FogExp2(0xedc69f, .0128)
  const camera = new THREE.PerspectiveCamera(51, 1, .1, 240)
  const sun = new THREE.DirectionalLight(0xffe0b0, 2.65)
  sun.position.set(-15, 14, -18)
  const fill = new THREE.HemisphereLight(0xffefd5, 0x7e7063, 1.65)
  scene.add(sun, fill)

  const kit = makeKit()
  const city = buildCity(scene, kit)
  let runner: RunnerRig = makeProceduralRunner(scene, kit)
  const factories = makeObstacles(kit)
  const pool: Record<PropKind, THREE.Group[]> = { bus: [], hurdle: [], banner: [], coin: [] }
  const props: RoadProp[] = []
  let travel = 0
  let coins = 0
  let speed = 14
  let x = 0
  let lane = 0
  let height = 0
  let verticalSpeed = 0
  let slide = 0
  let rhythm = .4
  let nextRow = 27
  let row = 0
  let random = randomSource(1)
  let playing = false
  let destroyed = false
  let raf = 0
  let lastFrame = 0
  let lastReport = 0

  // Remplace le coureur procédural par le personnage 3D dès que le .glb est chargé.
  // Si le chargement échoue, le coureur procédural reste en place.
  const ready = loadRunnerModel().then((gltf) => {
    if (destroyed) { disposeModel(gltf.scene); return }
    const rig = makeModelRunner(scene, kit, gltf)
    runner.dispose()
    runner = rig
    draw()
  }).catch(() => {})

  const getStats = (): GameState => ({
    distance: Math.floor(travel), score: Math.floor(travel * 2) + coins * 25,
    coins, speed: Math.round(speed),
  })

  const addProp = (kind: PropKind, at: number, track: number) => {
    const mesh = pool[kind].pop() ?? factories[kind]()
    mesh.position.set(track * laneWidth, kind === 'coin' ? 1.06 : 0, travel - at)
    mesh.rotation.set(0, 0, 0)
    scene.add(mesh)
    props.push({ mesh, kind, at, lane: track })
  }

  const release = (index: number) => {
    const prop = props[index]
    scene.remove(prop.mesh)
    pool[prop.kind].push(prop.mesh)
    props.splice(index, 1)
  }

  const populate = () => {
    while (nextRow < travel + 123) {
      let blocks: Array<[number, Obstacle]>
      let safe: number
      if (row === 0) { blocks = [[1, 'bus']]; safe = 0 }
      else if (row === 1) { blocks = [[-1, 'bus'], [0, 'hurdle']]; safe = 1 }
      else if (row === 2) { blocks = [[0, 'banner'], [1, 'bus']]; safe = -1 }
      else if (row === 3) { blocks = [[-1, 'bus'], [0, 'bus']]; safe = 1 }
      else {
        safe = lanes[Math.floor(random() * lanes.length)]
        const nonSafe = lanes.filter((track) => track !== safe)
        if (random() < .55) nonSafe.reverse()
        const kinds: Obstacle[] = ['hurdle', 'bus', 'banner', 'bus']
        blocks = [[nonSafe[0], kinds[Math.floor(random() * kinds.length)]]]
        if (random() < Math.min(.86, .48 + travel / 2000)) blocks.push([nonSafe[1], kinds[Math.floor(random() * kinds.length)]])
      }
      blocks.forEach(([track, kind]) => addProp(kind, nextRow, track))
      for (let coin = 0; coin < 6; coin++) addProp('coin', nextRow - 9 + coin * 2.45, safe)
      nextRow += Math.max(20, 29 - travel * .012) + random() * 3
      row++
    }
  }

  function draw(delta = 0) {
    const lean = (lane * laneWidth - x) / laneWidth
    runner.pose(x, height, rhythm, slide > 0, lean, delta, speed)
    camera.position.set(x * .22, 5.06 + height * .11, 9.28)
    camera.lookAt(x * .15, 1.45, -20)
    city.move(travel)
    renderer.render(scene, camera)
  }

  function frame(now: number) {
    raf = 0
    if (destroyed || !playing) return
    const delta = Math.min(.044, Math.max(.001, (now - lastFrame) / 1000))
    lastFrame = now
    speed = Math.min(34, 14 + travel * .0205)
    travel += speed * delta
    rhythm += delta * (10.7 + speed * .27)
    x = THREE.MathUtils.damp(x, lane * laneWidth, 16, delta)
    slide = Math.max(0, slide - delta)
    if (height > 0 || verticalSpeed > 0) {
      height += verticalSpeed * delta
      verticalSpeed -= 23 * delta
      if (height <= 0) { height = 0; verticalSpeed = 0 }
    }
    populate()

    let impact = false
    for (let index = props.length - 1; index >= 0; index--) {
      const prop = props[index]
      const z = travel - prop.at
      prop.mesh.position.z = z
      if (z > 12) { release(index); continue }
      const offset = Math.abs(prop.lane * laneWidth - x)
      if (prop.kind === 'coin') {
        prop.mesh.rotation.y = now * .0048 + prop.at * .14
        prop.mesh.position.y = 1.03 + Math.sin(now * .006 + prop.at * .35) * .10
        if (offset < .88 && Math.abs(z - .12) < 1.25 && height < 1.17) {
          coins++
          hooks.onSound('coin')
          release(index)
        }
      } else if (offset < (prop.kind === 'bus' ? 1.49 : 1.4)) {
        if (prop.kind === 'bus' && Math.abs(z - .12) < 2.64) impact = true
        if (prop.kind === 'hurdle' && Math.abs(z - .12) < .57 && height < .71) impact = true
        if (prop.kind === 'banner' && Math.abs(z - .12) < .60 && (slide <= 0 || height > .25)) impact = true
      }
    }

    draw(delta)
    if (impact) {
      playing = false
      hooks.onSound('crash')
      hooks.onCrash(getStats())
    } else {
      if (now - lastReport > 110) {
        lastReport = now
        hooks.onStats(getStats())
      }
      raf = requestAnimationFrame(frame)
    }
  }

  const resize = () => {
    const parent = host.parentElement
    if (destroyed || !parent) return
    const width = Math.max(1, parent.clientWidth)
    const pixelHeight = Math.max(1, parent.clientHeight)
    const aspect = width / pixelHeight
    camera.aspect = aspect
    camera.fov = aspect >= 1.46 ? 50 : Math.min(75, 50 + (1.46 - aspect) * 26)
    camera.updateProjectionMatrix()
    renderer.setSize(width, pixelHeight, false)
    draw()
  }
  const observer = new ResizeObserver(resize)
  if (host.parentElement) observer.observe(host.parentElement)
  const loseContext = (event: Event) => {
    event.preventDefault()
    hooks.onUnavailable()
  }
  renderer.domElement.addEventListener('webglcontextlost', loseContext)

  const pause = () => {
    playing = false
    cancelAnimationFrame(raf)
    raf = 0
  }
  const resume = () => {
    if (playing || destroyed) return
    playing = true
    lastFrame = performance.now()
    raf = requestAnimationFrame(frame)
  }

  return {
    start() {
      pause()
      while (props.length > 0) release(props.length - 1)
      travel = 0
      coins = 0
      speed = 14
      x = 0
      lane = 0
      height = 0
      verticalSpeed = 0
      slide = 0
      rhythm = .4
      nextRow = 27
      row = 0
      lastReport = 0
      random = randomSource(Math.floor(Math.random() * 4294967296))
      populate()
      resize()
      hooks.onStats(getStats())
      hooks.onSound('start')
      resume()
    },
    ready,
    getStats,
    pause,
    resume,
    input(direction: Direction) {
      if (!playing) return
      if (direction === 'left') lane = Math.max(-1, lane - 1)
      if (direction === 'right') lane = Math.min(1, lane + 1)
      if (direction === 'up' && height === 0 && slide === 0) {
        verticalSpeed = 9.15
        hooks.onSound('jump')
      }
      if (direction === 'down') {
        if (height > 0) verticalSpeed = Math.min(verticalSpeed, -9)
        slide = .68
      }
    },
    destroy() {
      if (destroyed) return
      pause()
      destroyed = true
      observer.disconnect()
      renderer.domElement.removeEventListener('webglcontextlost', loseContext)
      renderer.domElement.remove()
      runner.dispose()
      city.dispose()
      kit.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
