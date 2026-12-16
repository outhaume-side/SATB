# Catalogue des dépôts OMR utiles au lecteur SATB

Curation du 2026-12-16. Chaque entrée : dépôt, rôle, licence, pertinence pour SATB Reader Pro.

## Moteurs OMR (PDF / image → MusicXML)

| Dépôt | Rôle | Licence | Pertinence SATB |
| --- | --- | --- | --- |
| [liebharc/homr](https://github.com/liebharc/homr) | Photos + PDF → MusicXML, pipeline UNet + transformer (Polyphonic-TrOMR), positions des notes en commentaires | AGPL-3.0 + dérogation closed source (code homr/), poids CC BY-SA 4.0 | Cible principale : sans JVM, s'exécute localement, sort un MusicXML directement consommable par `js/editor.js` |
| [Audiveris/audiveris](https://github.com/Audiveris/audiveris) | Moteur Java de référence, éditeur manuel, export MusicXML 4.0, très bon sur scores réels (IMSLP) | AGPL-3.0 | Alternative robuste pour scores multipages ; nécessite une JVM |
| [BreezeWhite/oemer](https://github.com/BreezeWhite/oemer) | OMR end-to-end deep learning, photos prises au téléphone → MusicXML | voir dépôt | Alternative Python si AGPL problématique ; segmentation UNet reprise par homr |
| [Luckolite/Score-Reader](https://github.com/Luckolite/Score-Reader) | Images + PDF → MusicXML, MIDI, JSON, MP3 ; gère reprises et tablatures ; paquet PyPI `score-reader` | Apache-2.0 | Licence permissive ; lecture des reprises directement utile au parseur de reprises du lecteur |
| [pllopis/pdf2music](https://github.com/pllopis/pdf2music) | PDF → MusicXML/MIDI offline via homr (UNet + transformer), CoreML sur Apple Silicon | voir dépôt | Exemple de wrapper CLI autour de homr, utile comme référence d'intégration |
| [flog426369/PartiScan](https://github.com/flog426369/PartiScan) | OMR pour partitions d'orchestre : lecture HOMR + structure conservée portée par portée, correction | AGPL | Logique de partition conducteur (matching de mesures par portée) inspirante pour les scores chorals ouverts |
| [nambuco/pdftomusicxml](https://github.com/nambuco/pdftomusicxml) | PDF (issus de logiciels de notation) → MusicXML, en Rust, avec métrique d'évaluation par mesure | voir dépôt | Utile pour les MusicXML générés par MuseScore/Dorico (source Dkod-part), pas pour les scans |

## Polyphonie et recherche (portée partagée, cas SATB combiné)

| Dépôt | Rôle | Lien |
| --- | --- | --- |
| antoniorv6/SMT | Sheet Music Transformer : premier OMR end-to-end au-delà du monophonique (ICDAR 2024) | https://github.com/antoniorv6/SMT |
| NetEase/Polyphonic-TrOMR | Transformer polyphonique de référence, papier TrOMR | https://github.com/NetEase/Polyphonic-TrOMR |
| QuanDMusic, PR « SATB OMR » | Détection et séparation des mises en page chorales (open score 4 portées vs combined 2 portées), moteur Audiveris, export par voix | https://github.com/JosephQuansah11/QuanDMusic/pull/1 |

## Données d'évaluation et d'entraînement

| Dépôt / page | Contenu |
| --- | --- |
| [apacha/OMR-Datasets](https://github.com/apacha/OMR-Datasets) | Collection de datasets : PrIMuS, DeepScoresV2, HOMUS, etc. |
| [apacha.github.io/OMR-Datasets](https://apacha.github.io/OMR-Datasets/) | Page de référence, dont **Il Lauro Secco** : 30 madrigaux à 5 voix (1582), ground truth idéal pour du choral |

## Conversion inter-formats (sans OMR)

| Dépôt | Rôle |
| --- | --- |
| [jacques-menu/musicformats](https://github.com/jacques-menu/musicformats) | Bibliothèque C++17 : MusicXML, LilyPond, braille, Guido |
| [jperon/scoretk](https://github.com/jperon/scoretk) | Boîte à outils Rust (CLI + wasm) : MuseScore → MusicXML, roadmap LilyPond/ABC/MIDI |
| [DocPoulet/OpenScoreConverter](https://github.com/DocPoulet/OpenScoreConverter) | Conversion MIDI/MusicXML/PDF/MEI avec éditeur intégré (Python/Qt, en construction) |
