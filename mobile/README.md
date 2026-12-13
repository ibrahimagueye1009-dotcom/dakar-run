# Dakar Run en APK (Flutter)

L'appli Flutter est une simple coquille : elle affiche en plein écran la page `assets/www/index.html`,
qui contient le jeu complet (moteur three.js + modèle 3D du garçon graffeur), sans connexion internet.

## Compiler l'APK sans rien installer (GitHub Actions)
1. Mets le projet sur GitHub (branche `main`).
2. Onglet **Actions** -> **Build APK (Flutter)** -> **Run workflow** (ou simplement un push sur `main`).
3. À la fin (≈5 min), télécharge l'artefact **dakar-run-apk** : il contient `app-release.apk`.

## Compiler en local
    cd mobile && npm install && node build_web.mjs
    flutter create --platforms=android --org com.dakarrun --project-name dakar_run /tmp/dakar_app
    # copier pubspec.yaml, lib/ et assets/www/ de flutter_app/ dans /tmp/dakar_app, puis :
    cd /tmp/dakar_app && flutter pub get && flutter build apk --release

## Installer sur le téléphone
Copie `app-release.apk` sur le Samsung, ouvre-le, et autorise « Installer des applis inconnues »
pour l'application qui l'ouvre (Fichiers / Chrome) quand Android le demande.

## Régénérer la page après un changement du jeu
`node build_web.mjs` (dans `mobile/`) relit `src/lib/dakar-*.ts` et `public/models/runner.glb`.
