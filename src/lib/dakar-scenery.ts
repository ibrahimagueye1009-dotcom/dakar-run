import * as THREE from 'three'

type Surface = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial
type Palette = number | string

export function randomSource(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function paintedTexture(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D unavailable')
  paint(context)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function makeKit() {
  const canvases = new Set<THREE.Texture>()
  const surfaces = new Set<THREE.Material>()
  const models = new Set<THREE.BufferGeometry>()
  const solid = new Map<string, THREE.MeshStandardMaterial>()

  const texture = (width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) => {
    const map = paintedTexture(width, height, paint)
    canvases.add(map)
    return map
  }
  const geometry = <Shape extends THREE.BufferGeometry>(shape: Shape) => {
    models.add(shape)
    return shape
  }
  const material = <Style extends THREE.Material>(style: Style) => {
    surfaces.add(style)
    return style
  }
  const flat = (color: Palette, metalness = 0, roughness = 0.85) => {
    const key = `${color}:${metalness}:${roughness}`
    const cached = solid.get(key)
    if (cached) return cached
    const style = material(new THREE.MeshStandardMaterial({ color, metalness, roughness }))
    solid.set(key, style)
    return style
  }

  const boxGeo = geometry(new THREE.BoxGeometry())
  const ballGeo = geometry(new THREE.SphereGeometry(1, 12, 9))
  const tubeGeo = geometry(new THREE.CylinderGeometry(1, 1, 1, 10))
  const quadGeo = geometry(new THREE.PlaneGeometry())
  const leafGeo = geometry(new THREE.SphereGeometry(1, 6, 4))

  const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, style: Surface, width: number, height: number, depth: number, x: number, y: number, z: number) => {
    const object = new THREE.Mesh(geo, style)
    object.position.set(x, y, z)
    object.scale.set(width, height, depth)
    parent.add(object)
    return object
  }
  const box = (parent: THREE.Object3D, style: Surface, width: number, height: number, depth: number, x: number, y: number, z: number) => part(parent, boxGeo, style, width, height, depth, x, y, z)
  const ball = (parent: THREE.Object3D, style: Surface, width: number, height: number, depth: number, x: number, y: number, z: number) => part(parent, ballGeo, style, width, height, depth, x, y, z)
  const tube = (parent: THREE.Object3D, style: Surface, width: number, height: number, depth: number, x: number, y: number, z: number) => part(parent, tubeGeo, style, width, height, depth, x, y, z)
  const quad = (parent: THREE.Object3D, style: Surface, width: number, height: number, x: number, y: number, z: number) => part(parent, quadGeo, style, width, height, 1, x, y, z)
  const shadowMap = texture(64, 64, (context) => {
    const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32)
    gradient.addColorStop(0, '#28190de8')
    gradient.addColorStop(0.42, '#28190da0')
    gradient.addColorStop(1, '#28190d00')
    context.fillStyle = gradient
    context.fillRect(0, 0, 64, 64)
  })
  const shade = material(new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }))
  const shadow = (parent: THREE.Object3D, width: number, depth: number, x = 0, z = 0) => {
    const ellipse = quad(parent, shade, width, depth, x, 0.022, z)
    ellipse.rotation.x = -Math.PI / 2
    return ellipse
  }

  const dispose = () => {
    canvases.forEach((map) => map.dispose())
    surfaces.forEach((style) => style.dispose())
    models.forEach((shape) => shape.dispose())
  }

  return { texture, geometry, material, flat, boxGeo, tubeGeo, quadGeo, leafGeo, box, ball, tube, quad, shadow, dispose }
}

export type ArtKit = ReturnType<typeof makeKit>

export function buildCity(scene: THREE.Scene, kit: ArtKit) {
  const { boxGeo, tubeGeo, quadGeo, leafGeo, flat, texture, material, quad } = kit
  const random = randomSource(25117)
  const sky = new THREE.Mesh(kit.geometry(new THREE.SphereGeometry(206, 28, 16)), kit.material(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      horizon: { value: new THREE.Color(0xffce9d) },
      zenith: { value: new THREE.Color(0x76afc3) },
    },
    vertexShader: `varying vec3 direction; void main() { direction = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 horizon;
      uniform vec3 zenith;
      void main() {
        vec3 ray = normalize(direction);
        float height = max(ray.y, 0.0);
        float intoSun = clamp(dot(ray, normalize(vec3(-0.37, 0.28, -1.0))), 0.0, 1.0);
        vec3 color = mix(horizon, zenith, smoothstep(0.0, 0.6, height));
        color += vec3(0.24, 0.12, 0.035) * pow(intoSun, 12.0);
        color = mix(color, vec3(1.0, 0.9, 0.65), smoothstep(0.9985, 0.9994, intoSun));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })))
  sky.renderOrder = -10
  scene.add(sky)

  const grain = (base: string, dark: string, light: string, amount: number) => texture(256, 256, (context) => {
    context.fillStyle = base
    context.fillRect(0, 0, 256, 256)
    for (let index = 0; index < amount; index++) {
      context.globalAlpha = 0.08 + 0.28 * random()
      context.fillStyle = index % 2 === 0 ? light : dark
      const size = 1 + random() * 3.5
      context.fillRect(random() * 256, random() * 256, size, size * 0.8)
    }
    context.globalAlpha = 0.15
    for (let index = 0; index < 16; index++) {
      const centerX = random() * 256
      const centerY = random() * 256
      const spread = 10 + random() * 48
      const patch = context.createRadialGradient(centerX, centerY, 1, centerX, centerY, spread)
      patch.addColorStop(0, index % 2 === 0 ? light : dark)
      patch.addColorStop(1, '#00000000')
      context.fillStyle = patch
      context.fillRect(centerX - spread, centerY - spread, spread * 2, spread * 2)
    }
    context.globalAlpha = 1
  })

  const road = grain('#80746a', '#36302b', '#b9aa92', 3900)
  road.wrapS = road.wrapT = THREE.RepeatWrapping
  road.repeat.set(4, 68)
  road.anisotropy = 8
  const roadStyle = material(new THREE.MeshStandardMaterial({ map: road, roughness: 1 }))
  const roadMesh = quad(scene, roadStyle, 13.9, 232, 0, 0, -97)
  roadMesh.rotation.x = -Math.PI / 2
  const sand = quad(scene, flat(0xb28b65), 130, 232, 0, -0.06, -97)
  sand.rotation.x = -Math.PI / 2

  const stucco = grain('#dfc9af', '#6f5138', '#f8efe0', 2100)
  const plaster = material(new THREE.MeshStandardMaterial({ map: stucco, color: 0xffffff, roughness: 0.93 }))
  const darkGlass = flat(0x33403f, 0.13)
  const metal = flat(0x535651, 0.28)
  const cement = flat(0xbea28a)
  const pale = flat(0xe5cfac)
  const traffic = flat(0xbca887)
  const foliage = flat(0xffffff)
  const period = 192
  const batches = new Map<string, { geo: THREE.BufferGeometry; style: Surface; matrices: THREE.Matrix4[]; colors: THREE.Color[] }>()
  const scratch = new THREE.Object3D()

  const add = (geo: THREE.BufferGeometry, style: Surface, width: number, height: number, depth: number, x: number, y: number, z: number, color: Palette = 0xffffff, rx = 0, ry = 0, rz = 0) => {
    const key = `${geo.uuid}:${style.uuid}`
    let batch = batches.get(key)
    if (!batch) {
      batch = { geo, style, matrices: [], colors: [] }
      batches.set(key, batch)
    }
    scratch.position.set(x, y, z)
    scratch.rotation.set(rx, ry, rz)
    scratch.scale.set(width, height, depth)
    scratch.updateMatrix()
    batch.matrices.push(scratch.matrix.clone())
    batch.colors.push(new THREE.Color(color))
  }
  const block = (style: Surface, width: number, height: number, depth: number, x: number, y: number, z: number, color?: Palette) => add(boxGeo, style, width, height, depth, x, y, z, color)
  const labels = ['MARCHÉ', 'BOUTIQUE', 'TERANGA', 'DAKAR', 'CAFÉ TOUBA']
  const signs = labels.map((label, index) => material(new THREE.MeshStandardMaterial({ map: texture(256, 64, (context) => {
    context.fillStyle = ['#206654', '#8e3a2c', '#1f4f6b', '#a86728', '#315767'][index]
    context.fillRect(0, 0, 256, 64)
    context.strokeStyle = '#fff1c1'
    context.lineWidth = 2
    context.strokeRect(5, 5, 246, 54)
    context.font = 'bold 31px sans-serif'
    context.textAlign = 'center'
    context.fillStyle = '#fff1c8'
    context.fillText(label, 128, 43)
  }), roughness: 0.82 })))
  const flag = material(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, map: texture(96, 64, (context) => {
    for (const [index, color] of ['#16954f', '#ffd940', '#dc4140'].entries()) {
      context.fillStyle = color
      context.fillRect(index * 32, 0, 32, 64)
    }
    context.fillStyle = '#16954f'
    context.beginPath()
    for (let point = 0; point < 10; point++) {
      const angle = point * Math.PI / 5 - Math.PI / 2
      const radius = point % 2 === 0 ? 11 : 4.4
      context.lineTo(48 + Math.cos(angle) * radius, 32 + Math.sin(angle) * radius)
    }
    context.fill()
  }) }))
  const shade = material(new THREE.MeshBasicMaterial({ map: texture(128, 128, (context) => {
    const gradient = context.createLinearGradient(1, 0, 127, 0)
    gradient.addColorStop(0, '#3d352700')
    gradient.addColorStop(.14, '#3d352777')
    gradient.addColorStop(.66, '#3d352750')
    gradient.addColorStop(1, '#3d352719')
    context.fillStyle = gradient
    context.beginPath()
    context.moveTo(0, 20)
    context.lineTo(108, 0)
    context.lineTo(128, 24)
    context.lineTo(128, 106)
    context.lineTo(109, 116)
    context.lineTo(94, 122)
    context.lineTo(52, 127)
    context.lineTo(0, 112)
    context.closePath()
    context.fill()
  }), transparent: true, depthWrite: false }))

  const palm = (x: number, z: number, size: number, handed: number) => {
    add(tubeGeo, flat(0x796048), 0.2 * size, 5.5 * size, 0.22 * size, x, 2.9 * size, z, 0xffffff, 0.05, 0, -handed * 0.10)
    const top = x + 0.27 * size * handed
    add(leafGeo, foliage, .43 * size, .52 * size, .43 * size, top, 5.7 * size, z, 0x647137)
    for (let branch = 0; branch < 10; branch++) {
      const angle = (branch / 10) * Math.PI * 2
      const length = (0.95 + random() * 0.48) * size
      const offset = 0.62 + 0.35 * (branch % 2)
      add(leafGeo, foliage, length, 0.15 * size, 0.27 * size, top + Math.cos(angle) * offset * size, (5.61 + random() * 0.5) * size, z - Math.sin(angle) * offset * size, [0x626f3d, 0x45552f, 0x748244][branch % 3], 0, angle, -0.2 + random() * 0.48)
    }
  }

  for (let piece = 0; piece < period / 4; piece++) {
    const z = 8 - piece * 4
    block(traffic, .07, .012, 1.78, -1.72, .01, z)
    block(traffic, .07, .012, 1.78, 1.72, .01, z)
    for (const side of [-1, 1]) {
      block(cement, .25, .19, 3.97, side * 6.83, .062, z, piece % 3 === 0 ? 0xdeccb5 : 0xffffff)
      block(plaster, 4.27, .15, 3.99, side * 9.06, .005, z, piece % 3 === 0 ? 0xc3ae96 : 0xd1b49b)
    }
  }

  for (let index = 0; index < period / 12; index++) {
    const z = -index * 12 + 6
    for (const side of [-1, 1]) {
      const height = 4.5 + random() * 6.2
      const floors = Math.max(1, Math.floor(height / 2.45))
      const depth = 8.4 + random() * 3.1
      const edge = 10.15 + random() * 1.5
      const tone = [0xffecd2, 0xd8b793, 0xffd6a8, 0xd9b49b, 0xe8c4a0, 0xd2c5b0][Math.floor(random() * 6)]
      if (side === -1) add(quadGeo, shade, 7.1 + height * .23, depth * 1.06, 1, -5.95, .016, z + 2.7, 0xffffff, -Math.PI / 2, 0, Math.PI + .12)
      block(plaster, 7.6, height, depth, side * (edge + 3.8), height / 2, z, tone)
      block(plaster, 7.83, .28, depth + .18, side * (edge + 3.8), height + .02, z, tone)
      block(pale, 6.5, .28, .25, side * (edge + 3.8), height + .3, z + depth / 2 - .15)
      if (index % 3 === 0) block(plaster, 2.7, 1.48, 2.9, side * (edge + 4), height + .79, z + 1, tone)

      for (let floor = 0; floor < floors; floor++) {
        const y = 1.48 + floor * 2.2
        for (let column = -1; column <= 1; column++) {
          const axial = z + column * 2.46
          block(pale, .16, floor === 0 ? 1.89 : 1.36, 1.62, side * (edge - .065), y, axial)
          block(darkGlass, .19, floor === 0 ? 1.65 : 1.12, 1.38, side * (edge - .1), y, axial)
          if (floor > 0) {
            block(cement, .25, .08, 1.65, side * (edge - .15), y - .62, axial)
            block(metal, .22, 1.02, .045, side * (edge - .15), y, axial)
            if ((floor + column + index) % 3 === 0) {
              block(pale, 1, .18, 1.95, side * (edge - .46), y - .66, axial)
              block(metal, .08, .06, 1.95, side * (edge - .95), y + .12, axial)
              for (const rail of [-.84, -.42, 0, .42, .84]) block(metal, .055, .72, .052, side * (edge - .95), y - .24, axial + rail)
            } else if ((floor + column + index) % 3 === 1) {
              block(pale, .36, .39, .55, side * (edge - .21), y - .44, axial + .79)
            }
          }
        }
        if (floor > 0) block(cement, .18, .1, depth, side * (edge - .04), y + .8, z)
      }

      const shopColor = [0x36604e, 0x9d5e3f, 0x2b6a65, 0x727c49, 0xaa7c3e][(index + (side > 0 ? 2 : 0)) % 5]
      const shop = flat(shopColor)
      add(quadGeo, signs[(index + (side > 0 ? 1 : 0)) % signs.length], 3.6, .77, 1, side * (edge - .23), 3.2, z, 0xffffff, 0, -side * Math.PI / 2)
      add(boxGeo, shop, 2.45, .11, 4.55, side * (edge - 1.12), 2.52, z, 0xffffff, 0, 0, side * .14)
      for (let stripe = -2; stripe <= 2; stripe += 1) {
        add(boxGeo, pale, 2.45, .027, .11, side * (edge - 1.12), 2.58, z + stripe * .76, 0xd9c2a2, 0, 0, side * .14)
      }
      block(shop, .10, .25, 4.56, side * (edge - 2.34), 2.26, z)
      for (const offset of [-2.16, 2.16]) block(metal, .065, 2.22, .065, side * (edge - 2.31), 1.16, z + offset)
      const crateTone = flat(0x9a7644)
      block(crateTone, .68, .45, .79, side * (edge - 2.05), .28, z - 1.48)
      block(pale, .52, .13, .82, side * (edge - 2.04), .61, z - 1.48)
      block(crateTone, .57, .57, .75, side * (edge - 1.38), .32, z - 2.26)
      if ((index + side) % 3 === 0) palm(side * 8.25, z - 4.5, .86 + random() * .55, side)
      if (index % 2 === 1 && side === 1) {
        block(metal, .1, 6.2, .1, 7.25, 3.1, z + 4.2)
        add(boxGeo, metal, 1.52, .07, .07, 6.62, 6.17, z + 4.2, 0xffffff, 0, 0, -.17)
        block(pale, .49, .105, .24, 5.95, 6.26, z + 4.2)
      }
    }
    if (index % 3 === 1) {
      block(metal, .11, 8.5, .11, -8.2, 4.26, z - 1)
      block(metal, .11, 8.5, .11, 8.2, 4.26, z - 1)
      add(boxGeo, metal, 8.3, .026, .025, -4.12, 8, z - 1, 0xffffff, 0, 0, -.105)
      add(boxGeo, metal, 8.3, .026, .025, 4.12, 8, z - 1, 0xffffff, 0, 0, .105)
      add(quadGeo, flag, 1.67, 1.11, 1, 0, 7.04, z - 1, 0xffffff, .12, -.16, -.045)
    }
  }

  const blocks = [new THREE.Group(), new THREE.Group()]
  for (const batch of batches.values()) {
    const instanced = new THREE.InstancedMesh(batch.geo, batch.style, batch.matrices.length)
    batch.matrices.forEach((matrix, index) => {
      instanced.setMatrixAt(index, matrix)
      instanced.setColorAt(index, batch.colors[index])
    })
    blocks[0].add(instanced)
    blocks[1].add(instanced.clone())
  }
  scene.add(...blocks)

  return {
    move(distance: number) {
      blocks[0].position.z = distance % period
      blocks[1].position.z = blocks[0].position.z - period
      road.offset.y = (distance * 68 / 232) % 1
    },
    dispose() {
      blocks.forEach((group) => group.children.forEach((child) => { if (child instanceof THREE.InstancedMesh) child.dispose() }))
    },
  }
}
