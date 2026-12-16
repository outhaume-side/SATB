# Instantané : README de homr (liebharc/homr)

Source : https://github.com/liebharc/homr
Instantané pris le 2026-12-16 (520 étoiles, AGPL-3.0, dérogation closed source pour homr/).

## Présentation

homr transforme des photos ou PDF de partitions en MusicXML exploitable (MuseScore, etc.).
Démo en ligne : homr.site. Application Android dérivée : Andromr.

## Prérequis

- Python 3.11 ou 3.12
- Poetry ou UV
- Optionnel : GPU NVIDIA (CUDA 12.1) ou AMD (ROCm 7.0)

## Démarrage rapide (uv)

Choisir un backend d'inférence :

- CPU : `uvx --from 'homr[cpu]' homr <image>`
- NVIDIA CUDA : `uvx --from 'homr[cuda]' homr <image>`
- AMD ROCm : `uvx --python 3.12 --from homr --with <wheel onnxruntime_rocm> homr <image>`

Le MusicXML est écrit dans le répertoire de l'image d'entrée.

## Démarrage (poetry)

- Inférence : `poetry install --only main --extras cpu`
- Développement : `poetry install --extras cpu`
- Exécution : `poetry run homr <image>`
- Plusieurs images : `poetry run homr <image_1> <image_2>` (fusion possible avec relieur)

## Pipeline technique (4 étapes)

1. **Segmentation (UNet, adapté d'oemer)** : lignes de portée, têtes de notes, hampes/silences,
   barres de mesure, clés et armures, avec boîtes englobantes.
2. **Détection et fusion des portées** : ancres (clés, barres), estimation de l'unité
   (distance entre lignes), reconstruction des 5 lignes, fusion des grands staffs (accolades) ;
   gère plusieurs voix sur une même portée.
3. **Reconnaissance sémantique (transformer, base Polyphonic-TrOMR)** : chaque portée est
   redressée (dewarping) puis décodée en séquence : rythmes, hauteurs absolues avec altérations,
   articulations, nuances. La position sur l'image est écrite en commentaire de chaque note :
   `<!-- imgpos: 45, 231 -->` (position approximative).
4. **Sortie MusicXML** sur disque.

## Limitations documentées

Voir la table des symboles dans IDEAS_FOR_CONTRIBUTORS : homr ne lit pas les lignes d'octave,
clés d'octave, certains beams et glissandos. Un prétraitement (suppression du fond des scans)
améliore les résultats.

## Licences

- Code `homr/` : AGPL-3.0 **avec dérogation permettant l'usage dans des apps closed source**.
- Code `training/` et reste : AGPL-3.0.
- Poids des modèles : CC BY-SA 4.0.
- Détails et licences des données d'entraînement : LICENSE_FAQ.md du dépôt.
