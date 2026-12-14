/* Lecture audio via Web Audio API : timbre doux type chœur, séquences programmées. */
(function () {
  'use strict';

  let ctx = null;
  let unlocked = false;

  function audioContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') { ctx.resume(); }
    return ctx;
  }

  /* Déverrouillage mobile (iOS/Android) : le contexte audio doit être créé,
     repris et « réveillé » par un buffer silencieux à l'intérieur d'un geste
     utilisateur (toucher). */
  function unlock() {
    const ac = audioContext();
    if (unlocked && ac.state === 'running') { return; }
    try {
      const buf = ac.createBuffer(1, 1, 22050);
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.connect(ac.destination);
      src.start(0);
      unlocked = true;
    } catch (e) { /* ignore */ }
  }

  function isRunning() { return !!ctx && ctx.state === 'running'; }

  function midiToFreq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  function playTone(midi, when, duration, gainValue, output) {
    const ac = audioContext();
    const t0 = when !== undefined ? when : ac.currentTime + 0.01;
    const dur = duration || 0.8;
    const gain = gainValue || 0.16;

    const master = ac.createGain();
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.linearRampToValueAtTime(gain, t0 + 0.03);
    master.gain.setValueAtTime(gain, t0 + Math.max(0.05, dur - 0.15));
    master.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    master.connect(output || ac.destination);

    const osc1 = ac.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.value = midiToFreq(midi);

    const osc2 = ac.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = midiToFreq(midi) * 2;
    const g2 = ac.createGain();
    g2.gain.value = 0.25;
    osc2.connect(g2); g2.connect(master);

    const osc3 = ac.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.value = midiToFreq(midi - 12);
    const g3 = ac.createGain();
    g3.gain.value = 0.35;
    osc3.connect(g3); g3.connect(master);

    osc1.connect(master);
    osc1.start(t0); osc2.start(t0); osc3.start(t0);
    const stop = t0 + dur + 0.05;
    osc1.stop(stop); osc2.stop(stop); osc3.stop(stop);
  }

  /*
   * Joue une séquence de notes MIDI. Retourne un objet { stop } ; chaque note
   * déclenche onNote(index) via setTimeout pour synchroniser l'interface.
   * Les notes sont routées vers `output` si fourni (pour pouvoir les couper).
   */
  function playSequence(midis, bpm, onNote, onEnd, output) {
    const beat = 60 / (bpm || 80);
    const ac = audioContext();
    const start = ac.currentTime + 0.06;
    const timers = [];
    let stopped = false;

    midis.forEach((midi, i) => {
      if (midi === null) { return; }
      playTone(midi, start + i * beat, beat * 0.95, undefined, output);
      const timeout = setTimeout(() => {
        if (!stopped && onNote) { onNote(i); }
      }, (start - ac.currentTime + i * beat) * 1000);
      timers.push(timeout);
    });

    const endTimeout = setTimeout(() => {
      if (!stopped && onEnd) { onEnd(); }
    }, (start - ac.currentTime + midis.length * beat) * 1000);
    timers.push(endTimeout);

    return {
      stop() {
        stopped = true;
        timers.forEach(clearTimeout);
      },
    };
  }

  function playChord(midis, duration, output) {
    const ac = audioContext();
    const t0 = ac.currentTime + 0.02;
    midis.forEach((m) => playTone(m, t0, duration || 1.1, 0.1, output));
  }

  /* Bus audio par session de lecture : killOutput coupe tout ce qui y est routé. */
  function createOutput() {
    const ac = audioContext();
    const g = ac.createGain();
    g.connect(ac.destination);
    return g;
  }

  function killOutput(node) {
    if (!node) { return; }
    try {
      const ac = node.context;
      node.gain.cancelScheduledValues(ac.currentTime);
      node.gain.setValueAtTime(Math.max(0.0001, node.gain.value), ac.currentTime);
      node.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.06);
      setTimeout(() => { try { node.disconnect(); } catch (e) { /* déjà déconnecté */ } }, 150);
    } catch (e) { /* ignore */ }
  }

  /* Métronome : battement programmé à l'avance (lookahead), route propre pour stop net. */
  let metroTimer = null;

  function startMetronome(bpm) {
    stopMetronome();
    const ac = audioContext();
    const output = createOutput();
    let nextTime = ac.currentTime + 0.08;
    let beatIdx = 0;
    const tick = () => {
      while (nextTime < ac.currentTime + 0.15) {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.frequency.value = beatIdx % 4 === 0 ? 1600 : 1000;
        g.gain.setValueAtTime(0.0001, nextTime);
        g.gain.linearRampToValueAtTime(0.12, nextTime + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, nextTime + 0.05);
        osc.connect(g);
        g.connect(output);
        osc.start(nextTime);
        osc.stop(nextTime + 0.06);
        beatIdx += 1;
        nextTime += 60 / bpm;
      }
      metroTimer = setTimeout(tick, 50);
    };
    tick();
    return { output, stop() { stopMetronome(); killOutput(output); } };
  }

  function stopMetronome() {
    if (metroTimer) { clearTimeout(metroTimer); metroTimer = null; }
  }

  window.SatbAudio = {
    playTone, playSequence, playChord, createOutput, killOutput,
    startMetronome, stopMetronome, audioContext, unlock, isRunning,
  };
})();
