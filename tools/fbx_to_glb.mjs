// Convertit le FBX riggé (Mixamo / Tripo) en .glb sans textures.
// Usage : node tools/fbx_to_glb.mjs dossier_du_fbx squelette.glb   (puis tools/finish_runner.py)
import fs from 'node:fs'
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then(r => { this.result = r; this.onloadend?.() }) } readAsDataURL(b) { b.arrayBuffer().then(r => { this.result = 'data:application/octet-stream;base64,' + Buffer.from(r).toString('base64'); this.onloadend?.() }) } }
const f = fs.readdirSync(process.argv[2]).find(n => n.endsWith('.fbx'))
const b = fs.readFileSync(process.argv[2] + '/' + f)
THREE.TextureLoader.prototype.load = () => new THREE.Texture()
const obj = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
const mesh = obj.getObjectByProperty('isSkinnedMesh', true)
let g = mesh.geometry
const before = g.attributes.position.count
const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
g = mergeVertices(g, 1e-5)
mesh.geometry = g
mesh.name = 'RunnerMesh'
mesh.material = new THREE.MeshStandardMaterial({ name: 'runner' })
console.log('vertices', before, '->', g.attributes.position.count, 'tris', g.index.count / 3, 'skinIndex', g.attributes.skinIndex.array.constructor.name)
const scene = new THREE.Scene(); scene.add(obj)
const out = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false })
fs.writeFileSync(process.argv[3], Buffer.from(out))
console.log('glb', out.byteLength)
