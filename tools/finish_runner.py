#!/usr/bin/env python3
"""Ajoute les textures (réduites à 1024 px) au .glb produit par fbx_to_glb.mjs.

Usage : python3 tools/finish_runner.py squelette.glb dossier_textures public/models/runner.glb
Le dossier contient *_basecolor.jpg, *_rm.jpg et *_normal.jpg (dossier .fbm de l'export Tripo).
"""
import glob, io, json, struct, sys
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

def jpeg(path, size, quality):
    out = io.BytesIO()
    Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS).save(out, 'JPEG', quality=quality, optimize=True)
    return out.getvalue()

def main(src, tex_dir, dst):
    f = open(src, 'rb').read()
    jl = struct.unpack('<I', f[12:16])[0]
    gltf = json.loads(f[20:20 + jl])
    blob = bytearray(f[20 + jl + 8:])
    pick = lambda key: glob.glob(f'{tex_dir}/*_{key}.jpg')[0]
    images = [jpeg(pick('basecolor'), 1024, 86), jpeg(pick('rm'), 512, 85), jpeg(pick('normal'), 1024, 82)]
    views = gltf['bufferViews']
    gltf['images'] = []
    for data in images:
        while len(blob) % 4: blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)})
        blob.extend(data)
        gltf['images'].append({'bufferView': len(views) - 1, 'mimeType': 'image/jpeg'})
    gltf['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}]
    gltf['textures'] = [{'source': i, 'sampler': 0} for i in range(3)]
    gltf['materials'] = [{'name': 'runner', 'doubleSided': True,
                          'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 1}},
                          'normalTexture': {'index': 2}}]
    for mesh in gltf['meshes']:
        for prim in mesh['primitives']: prim['material'] = 0
    gltf['buffers'][0]['byteLength'] = len(blob)
    js = json.dumps(gltf, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    body = bytes(blob) + b'\0' * (-len(blob) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(body))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(body), 0x004E4942) + body
    open(dst, 'wb').write(out)
    print('ok', len(out), 'octets,', len(gltf['skins'][0]['joints']), 'os')

if __name__ == '__main__':
    main(*sys.argv[1:4])
