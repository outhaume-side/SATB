/* Théorie musicale : notes, tonalités, gammes, conversions MIDI. */
(function () {
  'use strict';

  const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const STEP_SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  const KEYS = {
    C:  {},
    G:  { F: 1 },
    D:  { F: 1, C: 1 },
    A:  { F: 1, C: 1, G: 1 },
    E:  { F: 1, C: 1, G: 1, D: 1 },
    B:  { F: 1, C: 1, G: 1, D: 1, A: 1 },
    'F#': { F: 1, C: 1, G: 1, D: 1, A: 1, E: 1 },
    'C#': { F: 1, C: 1, G: 1, D: 1, A: 1, E: 2, B: 2 },
    F:  { B: -1 },
    Bb: { B: -1, E: -1 },
    Eb: { B: -1, E: -1, A: -1 },
    Ab: { B: -1, E: -1, A: -1, D: -1 },
    Db: { B: -1, E: -1, A: -1, D: -1, G: -1 },
    Gb: { B: -1, E: -1, A: -1, D: -1, G: -1, C: -1 },
    Cb: { B: -1, E: -1, A: -1, D: -1, G: -1, C: -1, F: -1 },
  };

  const KEY_LABELS = {
    C: 'Do majeur', G: 'Sol majeur', D: 'Ré majeur', A: 'La majeur',
    E: 'Mi majeur', B: 'Si majeur', 'F#': 'Fa♯ majeur', 'C#': 'Do♯ majeur',
    F: 'Fa majeur', Bb: 'Si♭ majeur', Eb: 'Mi♭ majeur', Ab: 'La♭ majeur',
    Db: 'Ré♭ majeur', Gb: 'Sol♭ majeur', Cb: 'Do♭ majeur',
  };

  /* Position diatonique continue : octave * 7 + indice de degré (0 = C). */
  function spStepIndex(sp) { return ((sp % 7) + 7) % 7; }
  function spOctave(sp) { return Math.floor(sp / 7); }

  function spToMidi(sp, key) {
    const step = STEPS[spStepIndex(sp)];
    const alter = KEYS[key][step] || 0;
    return (spOctave(sp) + 1) * 12 + STEP_SEMITONES[step] + alter;
  }

  function spToNoteName(sp, key) {
    const step = STEPS[spStepIndex(sp)];
    const alter = KEYS[key][step] || 0;
    const acc = alter > 0 ? '♯' : alter < 0 ? '♭' : '';
    return step + acc + spOctave(sp);
  }

  /* Clé VexFlow : "c/4" — l'altération d'armure n'est pas répétée sur la note. */
  function spToVexKey(sp, key) {
    const step = STEPS[spStepIndex(sp)].toLowerCase();
    return step + '/' + spOctave(sp);
  }

  /* Obsolète : conservé pour compatibilité — une note conforme à l'armure n'affiche rien. */
  function spAccidental() { return null; }

  /*
   * Note riche : { sp, alt } où alt est l'altération absolue (1 = dièse,
   * -1 = bémol, 0 = bécarre) ou null/undefined pour l'armure de la tonalité.
   */
  function pitchAlter(p, key) {
    if (typeof p === 'number') { return null; }
    return (p && p.alt !== undefined && p.alt !== null) ? p.alt : null;
  }

  function pitchMidi(p, key) {
    const sp = typeof p === 'number' ? p : p.sp;
    const step = STEPS[spStepIndex(sp)];
    const keyAlter = KEYS[key][step] || 0;
    const alt = pitchAlter(p, key);
    const alter = alt === null ? keyAlter : alt;
    return (spOctave(sp) + 1) * 12 + STEP_SEMITONES[step] + alter;
  }

  /* Altération à afficher sur la note : null si l'armure suffit. */
  function pitchAccidental(p, key) {
    const sp = typeof p === 'number' ? p : p.sp;
    const alt = pitchAlter(p, key);
    if (alt === null) { return null; }
    const step = STEPS[spStepIndex(sp)];
    const keyAlter = KEYS[key][step] || 0;
    if (alt === keyAlter) { return null; }
    if (alt === 0) { return 'n'; }
    if (alt === keyAlter + 1) { return '#'; }
    if (alt === keyAlter - 1) { return 'b'; }
    if (alt === keyAlter + 2) { return '##'; }
    if (alt === keyAlter - 2) { return 'bb'; }
    return null;
  }

  const VOICES = ['S', 'A', 'T', 'B'];
  const VOICE_LABELS = { S: 'Soprano', A: 'Alto', T: 'Ténor', B: 'Basse' };

  /* Plages confortables (positions diatoniques) : [min, max] puis version resserrée. */
  const VOICE_RANGES = {
    S: { normal: [28, 39], tight: [28, 35] },   /* C4 – G5 / G5→C5.. */
    A: { normal: [25, 36], tight: [25, 31] },   /* G3 – D5 */
    T: { normal: [21, 32], tight: [21, 28] },   /* C3 – A4 */
    B: { normal: [16, 28], tight: [16, 23] },   /* E2 – C4 */
  };

  const LEVELS = {
    facile:    { keys: ['C'],            tight: true,  beats: 4, leap: 2, bpm: 66 },
    moyen:     { keys: ['C', 'G', 'F'],  tight: false, beats: 8, leap: 4, bpm: 80 },
    difficile: { keys: Object.keys(KEYS), tight: false, beats: 8, leap: 5, bpm: 96 },
  };

  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

  function randomInt(n) { return Math.floor(Math.random() * n); }
  function choice(arr) { return arr[randomInt(arr.length)]; }

  /* Écriture aléatoire d'une mélodie diatonique à l'intérieur d'une plage. */
  function randomMelody(voice, key, level) {
    const cfg = LEVELS[level];
    const range = VOICE_RANGES[voice][cfg.tight ? 'tight' : 'normal'];
    const moves = [];
    for (let m = -cfg.leap; m <= cfg.leap; m++) { if (m !== 0) { moves.push(m); moves.push(m); } }
    moves.push(0, 0, 0);
    let sp = choice([range[0] + randomInt(Math.max(1, range[1] - range[0] - 1)), Math.floor((range[0] + range[1]) / 2)]);
    const out = [];
    for (let i = 0; i < cfg.beats; i++) {
      out.push(sp);
      let next = sp;
      for (let tries = 0; tries < 12; tries++) {
        const cand = clamp(sp + choice(moves), range[0], range[1]);
        if (cand !== sp) { next = cand; break; }
      }
      sp = next;
    }
    return out;
  }

  /* Progression d'accords diatoniques (indices de degrés, un accord par temps). */
  const PROGRESSIONS = [
    [0, 3, 4, 0],
    [0, 5, 3, 4],
    [0, 4, 5, 3],
    [0, 3, 5, 4],
    [0, 5, 1, 4],
    [0, 4, 0, 4],
  ];

  function triadClasses(degree) {
    return [degree % 7, (degree + 2) % 7, (degree + 4) % 7];
  }

  /*
   * Génère une harmonisation SATB : un accord par temps, voix assignées par
   * mouvement le plus proche dans la plage de chaque voix, sans croisement.
   */
  function generateChorale(key, level) {
    const cfg = LEVELS[level];
    const rangeOf = (v) => VOICE_RANGES[v][cfg.tight ? 'tight' : 'normal'];
    const beats = cfg.beats;
    const prog = choice(PROGRESSIONS);
    const degrees = [];
    for (let i = 0; i < beats; i++) { degrees.push(prog[i % prog.length]); }

    const lines = { S: [], A: [], T: [], B: [] };
    const prev = { S: null, A: null, T: null, B: null };

    for (let i = 0; i < beats; i++) {
      const triad = triadClasses(degrees[i]);

      /* Ordre S → A → T → B : chaque voix doit rester sous la voix du dessus
         au temps courant, et au plus près de sa propre position précédente. */
      lines.S[i] = pickNote(triad, rangeOf('S'), prev.S, cfg.leap, Infinity, 2);
      lines.A[i] = pickNote(triad, rangeOf('A'), prev.A, cfg.leap, lines.S[i], 2);
      lines.T[i] = pickNote(triad, rangeOf('T'), prev.T, cfg.leap, lines.A[i], 2);
      const bassClasses = [triad[0], triad[2]];
      lines.B[i] = pickNote(bassClasses, rangeOf('B'), prev.B, cfg.leap, lines.T[i], 3);

      prev.B = lines.B[i]; prev.T = lines.T[i]; prev.A = lines.A[i]; prev.S = lines.S[i];
    }
    return lines;

    function pickNote(classes, range, previous, maxLeap, ceiling, tieBreak) {
      const mid = Math.floor((range[0] + range[1]) / 2);
      /* Passe 1 : saut limité. Passe 2 : sans limite de saut (le non-croisement prime). */
      for (const limitLeap of [true, false]) {
        const candidates = [];
        for (let sp = range[0]; sp <= range[1]; sp++) {
          if (!classes.includes(spStepIndex(sp))) continue;
          if (sp >= ceiling) continue;
          if (limitLeap && previous !== null && Math.abs(sp - previous) > maxLeap) continue;
          let score = previous === null ? Math.abs(sp - mid) : Math.abs(sp - previous);
          score += Math.random() * tieBreak;
          candidates.push([score, sp]);
        }
        if (candidates.length) {
          candidates.sort((a, b) => a[0] - b[0]);
          return candidates[0][1];
        }
      }
      /* Dernier recours : note d'accord la plus proche sous le plafond. */
      let best = null;
      let bestScore = Infinity;
      for (let sp = range[0]; sp <= range[1]; sp++) {
        if (!classes.includes(spStepIndex(sp)) || sp >= ceiling) continue;
        const score = previous === null ? 0 : Math.abs(sp - previous);
        if (score < bestScore) { bestScore = score; best = sp; }
      }
      if (best !== null) { return best; }
      return clamp(previous ?? mid, range[0], range[1] - 1);
    }
  }

  window.SatbTheory = {
    STEPS, KEYS, KEY_LABELS, VOICES, VOICE_LABELS, VOICE_RANGES, LEVELS,
    spToMidi, spToNoteName, spToVexKey, spAccidental,
    pitchAlter, pitchMidi, pitchAccidental,
    randomMelody, generateChorale, choice, randomInt,
  };
})();
