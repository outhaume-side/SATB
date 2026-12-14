/* Génération des exercices des trois modes. */
(function () {
  'use strict';

  const T = window.SatbTheory;

  function pickKey(level, keyPref) {
    if (keyPref && keyPref !== 'auto' && T.KEYS[keyPref]) { return keyPref; }
    return T.choice(T.LEVELS[level].keys);
  }

  function pickVoice(voicePref) {
    if (voicePref && voicePref !== 'random') { return voicePref; }
    return T.choice(T.VOICES);
  }

  function newDecode(level, keyPref) {
    const key = pickKey(level, keyPref);
    const voice = T.choice(T.VOICES);
    const melody = T.randomMelody(voice, key, level);
    const sp = melody[T.randomInt(melody.length)];
    return { type: 'decode', key, voice, sp, midi: T.spToMidi(sp, key) };
  }

  function newScore(level, keyPref, voicePref) {
    const key = pickKey(level, keyPref);
    const voice = pickVoice(voicePref);
    const lines = T.generateChorale(key, level);
    const durs = {};
    T.VOICES.forEach((v) => { durs[v] = lines[v].map(() => 1); });
    return { type: 'score', key, voice, lines, midiLines: toMidi(lines, key), durs };
  }

  function newEar(level, keyPref, voicePref) {
    const key = pickKey(level, keyPref);
    const voice = pickVoice(voicePref);
    const sps = T.randomMelody(voice, key, level);
    return { type: 'ear', key, voice, sps, midis: sps.map((sp) => T.spToMidi(sp, key)) };
  }

  function toMidi(lines, key) {
    const out = {};
    T.VOICES.forEach((v) => { out[v] = lines[v].map((sp) => T.spToMidi(sp, key)); });
    return out;
  }

  window.SatbExercises = { newDecode, newScore, newEar, pickKey, pickVoice };
})();
