# Coureur 3D (garçon graffeur)

- `public/models/runner.glb` : modèle riggé (squelette Mixamo, 65 os), 1,4 Mo, textures 1024 px.
- `tools/fbx_to_glb.mjs` puis `tools/finish_runner.py` : régénèrent ce .glb depuis l'export FBX de Tripo.
    node tools/fbx_to_glb.mjs <dossier_du_fbx> squelette.glb
    python3 tools/finish_runner.py squelette.glb <dossier_du_fbx>/<nom>.fbm public/models/runner.glb
- `src/lib/dakar-runner.ts` : chargement + animation procédurale (course, saut, tacle).
  Le FBX ne contient pas de clips : si tu ajoutes des clips Mixamo (run / jump / slide), il faudra
  remplacer cette animation par un AnimationMixer.
- `src/lib/dakar-game.ts` : le coureur procédural sert de secours tant que le .glb charge.
- L'environnement (`dakar-scenery.ts`) n'est pas modifié, hormis une clé de cache `id` -> `uuid` (erreur de typecheck).
