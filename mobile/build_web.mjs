// Construit la page unique du jeu (JS + modèle 3D embarqués) dans flutter_app/assets/www/index.html.
// Usage : cd mobile && npm install && node build_web.mjs
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = await build({
  entryPoints: [path.join(here, 'web/main.ts')],
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', legalComments: 'none',
  nodePaths: [path.join(here, 'node_modules')],   // trouve three même si le projet principal n'est pas installé
})
const bundle = out.outputFiles[0].text.replaceAll('</script', '<\\/script')
const model = fs.readFileSync(path.join(here, '../public/models/runner.glb')).toString('base64')
const html = fs.readFileSync(path.join(here, 'web/index.template.html'), 'utf8')
  .replace('__MODEL__', () => 'data:model/gltf-binary;base64,' + model)
  .replace('__BUNDLE__', () => bundle)
const target = path.join(here, 'flutter_app/assets/www/index.html')
fs.mkdirSync(path.dirname(target), { recursive: true })
fs.writeFileSync(target, html)
console.log('ok', (html.length / 1e6).toFixed(2), 'Mo ->', target)
