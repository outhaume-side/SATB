# Ressources OMR — lecteur SATB

Ce répertoire rassemble les ressources de lecture de partition (OMR, *Optical Music Recognition*)
utiles au projet SATB Reader Pro. Objectif : alimenter `library/` avec des MusicXML fiables
produits depuis des PDF ou photos de partitions chorales, et préparer une intégration moteur.

## Contenu

| Fichier | Rôle |
| --- | --- |
| [outils-omr.md](outils-omr.md) | Catalogue comparé des dépôts GitHub OMR (moteurs, données, convertisseurs) |
| [homr-readme.md](homr-readme.md) | Instantané du README de homr, moteur cible d'intégration (sans JVM) |
| [plan-integration.md](plan-integration.md) | Plan d'intégration : pipeline OMR → MusicXML → parseur `js/editor.js` → `library/` |

## Choix retenu en synthèse

1. **homr** (moteur principal cible) : Python, sans JVM, photos + PDF → MusicXML, licence AGPL-3.0
   avec dérogation permettant l'usage dans des apps closed source, poids CC BY-SA 4.0.
2. **Audiveris** : alternative de référence (Java), robuste sur scores réels type IMSLP, export MusicXML 4.0.
3. **oemer** : alternative Python Apache-2.0 si la licence AGPL pose problème.
4. **SMT / Polyphonic-TrOMR** : piste de recherche pour la polyphonie sur portée partagée (cas SATB combined).
5. **apacha/OMR-Datasets** : jeux de données pour évaluer la qualité de conversion (dont Il Lauro Secco, madrigaux à 5 voix).

Date de la curation : 2026-12-16. Vérifier les licences et versions à chaque usage.
