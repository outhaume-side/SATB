# Trainer SATB 🎼

Webapp d'apprentissage du décodage et de la lecture de partitions chorales **SATB** (Soprano, Alto, Ténor, Basse), avec clavier pianoforte interactif.

## Fonctionnalités

- **Trois modes d'entraînement**
  - *Décodage de notes* : une note s'affiche sur une portée (clé de sol ou de fa selon la voix) ; il faut la jouer sur le clavier. Séries de 10 questions.
  - *Lecture de partition SATB* : une vraie partition à deux portées (S+A en clé de sol, T+B en clé de fa) est générée ; la voix à jouer est surlignée en bleu et se joue note par note.
  - *Dictée à l'oreille* : la mélodie est jouée, à la fois de la reproduire au clavier ; la partition peut être révélée.
- **Générateur d'exercices musicaux** : harmonisation diatonique à 4 voix avec mouvement conjoint, sans croisement de voix, sur des enchaînements d'accords (I–IV–V–vi…).
- **Clavier pianoforte** jouable à la souris, au tactile, ou avec les touches `A W S E D F T G Y H U J K O L P ;` (décalage d'octave inclus).
- **Lecture audio** de chaque voix ou de l'harmonie complète (Web Audio API, timbre doux type chœur).
- **3 niveaux** (plages resserrées / tonalités / tempo) et 7 tonalités majeures.
- **Statistiques** : série en cours, record, précision de session et globale (sauvegardées en `localStorage`).

## Lancer l'application

Site 100 % statique, aucune dépendance à installer. La seule ressource externe est la bibliothèque de rendu [VexFlow](https://www.vexflow.com/) chargée depuis un CDN.

```bash
cd satb-trainer
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

(Ouvrir directement `index.html` dans un navigateur fonctionne aussi.)

## Structure

```
index.html          Page unique (interface)
css/style.css       Styles (thème sombre, clavier, surlignages)
js/theory.js        Notes, tonalités, plages SATB, génération (mélodies + chorales)
js/exercises.js     Générateurs d'exercices par mode
js/render.js        Rendu VexFlow (portée simple et double portée SATB)
js/audio.js         Web Audio API (notes, séquences synchronisées à l'UI)
js/keyboard.js      Clavier pianoforte (souris / tactile / touches clavier)
js/app.js           Contrôleur : états, boucle de jeu, statistiques
```
