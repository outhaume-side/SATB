# SATB Reader Pro 🎼

Lecteur de **partitions chorales SATB réelles** (MusicXML), avec pratique voix par voix au clavier.
Alimenté par la bibliothèque du dépôt [Dkod-part](https://github.com/outhaume-side/Dkod-part)
(conversion PDF → MusicXML).

**En ligne : https://outhaume-side.github.io/SATB/**

## Flux de travail

1. **PDF** déposé dans `Dkod-part/partitions/` → conversion automatique → `.musicxml` + `.report.json` dans `output/`
2. **SATB Reader Pro** liste automatiquement la bibliothèque (`output/`) — un clic ouvre l'œuvre
3. **Lecture voix par voix** : la voix choisie est surlignée en bleu, on la joue au clavier (souris, tactile ou touches d'ordinateur) ; les silences sont sautés automatiquement
4. Le **PDF original** peut être affiché en référence ; « ✏️ Corriger » envoie la partition dans l'éditeur (saisie clavier, gomme, zoom) pour réparer les erreurs d'OMR

## Fonctions

- **Bibliothèque intégrée** : liste les `.musicxml` de `Dkod-part/output/` via l'API GitHub (configurable par paramètres d'URL `?lib=owner/repo&ref=branche&path=dossier`) ; import local ou par URL brute également possible
- **Lecture** : double portée SATB (VexFlow), **fenêtre glissante de 8 mesures** (suit la position — Mozart 142 mesures tient dans l'écran), playback 4 voix ou voix seule, tempo réglable ♩ = 40–168
- **Pratique** : validation note par note, streak/record/precision (localStorage), **boucle sur une plage de mesures**, **métronome** (temps fort sur le 1er temps)
- **Parsing MusicXML robuste** : voix reconnues par nom de partie (Soprano/Alto/Tenor/Bass) ou par ordre/hauteur, silences, notes pointées, liaisons fusionnées, armures de 7 ♭ à 7 ♯

## Lancer localement

```bash
cd satb-trainer   # racine du dépôt
python3 -m http.server 8000   # http://localhost:8000
```

Site statique sans build ; dépendances CDN : VexFlow (rendu) et PDF.js (référence).

## Structure

```
index.html          Interface du lecteur
css/style.css       Styles
js/theory.js        Notes {sp, alt}, tonalités, conversions MIDI
js/render.js        Rendu VexFlow (fenêtre de mesures, silences, durées libres)
js/audio.js         Web Audio : lecture stoppable par bus, métronome
js/keyboard.js      Clavier pianoforte (souris / tactile / touches clavier)
js/exercises.js     (hérité de la v1, conservé pour compatibilité)
js/editor.js        Parseur MusicXML + éditeur de corrections (saisie clavier, gomme)
js/app.js           Lecteur : bibliothèque, pratique, boucle, métronome
```

## Ressources et import OMR

- `resources/omr/` : curation datée des dépôts OMR (moteurs homr / Audiveris / oemer, recherche
  polyphonique, données d'évaluation choral), instantané du README de homr et plan d'intégration.
- `tools/omr-import/` : script `import.sh` — conversion locale via homr (uvx, backend cpu/cuda),
  contrôles de sanity (XML sans `<measure>` exclu, signalement des scores de plus de 4 voix),
  copie dans `library/` et mise à jour de `manifest.json`.

```bash
cd tools/omr-import
./import.sh --dry-run scan_page1.png                 # essai sans écriture
TITLE="Bach BWV 228" ./import.sh page1.png page2.png # import + manifest
```

## Historique

La v1 (exercices générés : décodage, chorales aléatoires, dictée) est archivée sous le tag
[`v1-entrainement`](https://github.com/outhaume-side/SATB/releases/tag/v1-entrainement).
