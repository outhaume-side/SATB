# tools/omr-import — import OMR vers la bibliothèque

Automatise l'étape 2 du [plan d'intégration](../../resources/omr/plan-integration.md) :
conversion par [homr](https://github.com/liebharc/homr), contrôles de sanity, copie dans
`library/` et mise à jour de `library/manifest.json`.

## Prérequis

- [uv](https://docs.astral.sh/uv/) installé (homr est exécuté via `uvx`, rien à installer d'autre)
- `jq` (optionnel : sinon le manifest se met à jour à la main, le script le signale)

## Usage

```bash
cd tools/omr-import
chmod +x import.sh                       # une seule fois

# Essai sans écriture (conversion + contrôles, fichier laissé sur place)
./import.sh --dry-run scan_page1.png

# Import d'une page isolée
./import.sh scan_page1.png

# Import d'un score en plusieurs pages (homr produit un MusicXML fusionné)
TITLE="Bach - Fürchte dich nicht BWV 228" ./import.sh page1.png page2.png

# Backend GPU NVIDIA
BACKEND=cuda ./import.sh page1.png
```

## Contrôles appliqués (mêmes règles que la synchro Dkod-part)

1. **Refus des XML sans `<measure>`** : conversions échouées écartées, jamais importées.
2. **Comptage des voix** : avertissement si plus de 4 voix distinctes (le lecteur ignore les voix au-delà de 4).
3. **Manifest** : ajout de `{title, file}` ; titre = nom de fichier ou variable `TITLE`.

## Après import

- Si un fichier a changé **à nom égal**, incrémenter `SCORE_CACHE_NAME` dans `js/app.js`
  (cache API) et les `?v=N` des liens js/css de `index.html`.
- Lire les avertissements OMR (`output/*.report.json` côté Dkod-part) : « encre seule »,
  nombre de voix détectées.

## Limites connues

- Da Capo / Dal Segno / Coda non interprétés par le lecteur : prévoir une correction via
  l'éditeur intégré après import.
- homr ne lit pas les lignes d'octave, clés d'octave et certains beams (voir
  [homr-readme.md](../../resources/omr/homr-readme.md)).
