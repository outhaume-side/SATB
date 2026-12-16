# Plan d'intégration OMR → lecteur SATB

Cible : automatiser le flux « partition imprimée (PDF/photo) → MusicXML → bibliothèque du lecteur »,
en remplaçant progressivement la recopie manuelle Dkod-part → `library/`.

## Étape 0 — État actuel

- Conversions produites hors app (Dkod-part), recopiées dans `library/` avec `manifest.json`.
- Parseur MusicXML : `js/editor.js` (4 voix max, reprises simples + finales, pas de Da Capo/Dal Segno).
- Exclusions connues : XML sans `<measure>`, rapports OMR avec avertissements (`output/*.report.json`).

## Étape 1 — Mettre homr en service (moteur cible)

1. Installer uv, puis tester sur une partition choral connue :
   `uvx --from 'homr[cpu]' homr page1.png` (backend CPU suffit pour des tests ponctuels).
2. Vérifier la sortie : un MusicXML par image, positions dans les commentaires `<!-- imgpos -->`.
3. Contrôler la validité contre les invariants du parseur : 4 voix max, armures, reprises simples.
4. Référence d'usage complète : [homr-readme.md](homr-readme.md).

## Étape 2 — Script de production et d'exclusion

Créer `tools/omr-import/` (nouveau répertoire) avec :

- `import.sh` : boucle sur les images/PDF → homr → `library/` ;
- contrôle de sanity : refuser tout XML sans `<measure>` (même règle que Dkod-part) ;
- comptage des voix : si > 4, signaler (le lecteur ignore les voix au-delà de 4) ;
- mise à jour de `library/manifest.json` et incrément de `SCORE_CACHE_NAME` si contenus changés à nom égal.

## Étape 3 — Évaluation qualitative

- Constituer un corpus de test : partitions choral réelles (IMSLP) + les madrigaux Il Lauro Secco
  à 5 voix (voir [outils-omr.md](outils-omr.md), section Données).
- Comparer homr vs Audiveris sur le même corpus ; mesurer : voix détectées, mesures, reprises reconnues.
- Représentant du cas difficile : SATB combiné (2 portées, 2 voix par portée). Piste de recherche :
  Sheet Music Transformer (SMT) et la logique de séparation des voix du PR « SATB OMR » (QuanDMusic).

## Étape 4 — Intégration éditoriale (plus tard)

- Utiliser les commentaires `imgpos` de homr pour surligner la partition de référence PDF
  (PDF.js déjà présent) sur la mesure jouée : ancrage visuel pendant le déchiffrage.
- Le fork scorelens de homr exporte ids de notes + barres de mesure + géométrie JSON :
  à évaluer si l'ancrage pixel devient nécessaire.

## Contraintes et licences

| Ressource | Licence | Impact |
| --- | --- | --- |
| homr (code homr/) | AGPL-3.0 + dérogation closed source | Utilisable comme outil de production, même si l'app reste closed source |
| homr (poids) | CC BY-SA 4.0 | Attribution requise ; voir LICENSE_FAQ.md pour l'usage commercial |
| Audiveris | AGPL-3.0 | Outil externe uniquement, ne pas embarquer |
| Score-Reader | Apache-2.0 | Alternative permissive si besoin d'embarquer |

## Décision à prendre après l'étape 3

Choisir le moteur de production (homr par défaut, Audiveris si robustesse supérieure constatée),
puis industrialiser `tools/omr-import/` et documenter la procédure dans le README principal.
