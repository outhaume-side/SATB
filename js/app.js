/* Contrôleur principal : états, interface, boucle de jeu, statistiques. */
(function () {
  'use strict';

  const T = window.SatbTheory;
  const A = window.SatbAudio;
  const R = window.SatbRender;
  const K = window.SatbKeyboard;
  const E = window.SatbExercises;

  const DECODE_QUESTIONS = 10;

  const state = {
    mode: 'score',
    level: 'moyen',
    voicePref: 'random',
    keyPref: 'auto',
    custom: null,
    othersAudible: true,
    bpm: 80,
    ex: null,
    idx: 0,
    firstTry: true,
    qIndex: 0,
    qFirstTry: true,
    session: { attempts: 0, correct: 0, done: 0 },
    playback: null,
    locked: false,
  };

  let streak = 0;
  let stats = loadStats();

  function loadStats() {
    try {
      const raw = localStorage.getItem('satb-trainer-stats');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          best: parsed.best || 0,
          decode: parsed.decode || { attempts: 0, correct: 0 },
          score: parsed.score || { attempts: 0, correct: 0 },
          ear: parsed.ear || { attempts: 0, correct: 0 },
        };
      }
    } catch (e) { /* stockage indisponible : on continue sans persistance */ }
    return {
      best: 0,
      decode: { attempts: 0, correct: 0 },
      score: { attempts: 0, correct: 0 },
      ear: { attempts: 0, correct: 0 },
    };
  }

  function saveStats() {
    try { localStorage.setItem('satb-trainer-stats', JSON.stringify(stats)); } catch (e) { /* ignore */ }
  }

  /* ---------- DOM ---------- */

  const $ = (id) => document.getElementById(id);
  const el = {
    mode: $('mode'), level: $('level'), voice: $('voice'), keySel: $('key-sel'),
    voiceGroup: $('voice-group'), btnReveal: $('btn-reveal'),
    playAll: $('btn-play'), others: $('btn-others'), newEx: $('btn-new'),
    bpmDown: $('bpm-down'), bpmUp: $('bpm-up'), bpmSlider: $('bpm-slider'), bpmLabel: $('bpm-label'),
    feedback: $('feedback'), score: $('score'), title: $('exercise-title'),
    kb: $('keyboard'), kbLabel: $('kb-octave-label'),
    kbDown: $('kb-oct-down'), kbUp: $('kb-oct-up'),
    statStreak: $('stat-streak'), statBest: $('stat-best'),
    statSession: $('stat-session'), statGlobal: $('stat-global'),
  };

  function setFeedback(text, kind) {
    el.feedback.textContent = text;
    el.feedback.className = 'feedback' + (kind ? ' ' + kind : '');
  }

  function pct(c, a) { return a === 0 ? '—' : Math.round((100 * c) / a) + '%'; }

  function updateStats() {
    el.statStreak.textContent = streak;
    el.statBest.textContent = stats.best;
    if (state.mode === 'decode') {
      el.statSession.textContent = state.session.correct + '/' + DECODE_QUESTIONS;
    } else {
      el.statSession.textContent = state.session.done + ' exo · ' + pct(state.session.correct, state.session.attempts);
    }
    const totalA = stats.decode.attempts + stats.score.attempts + stats.ear.attempts;
    const totalC = stats.decode.correct + stats.score.correct + stats.ear.correct;
    el.statGlobal.textContent = pct(totalC, totalA);
  }

  function registerAttempt(modeKey, firstTryCorrect) {
    stats[modeKey].attempts += 1;
    if (firstTryCorrect) {
      stats[modeKey].correct += 1;
      state.session.correct += 1;
      streak += 1;
      if (streak > stats.best) { stats.best = streak; }
    } else {
      streak = 0;
    }
    state.session.attempts += 1;
    saveStats();
    updateStats();
  }

  function cancelPlayback() {
    if (state.playback) { state.playback.stop(); state.playback = null; }
    state.locked = false;
  }

  /* ---------- Nouveaux exercices ---------- */

  function newExercise() {
    cancelPlayback();
    state.firstTry = true;
    state.idx = 0;
    state.qFirstTry = true;

    if (state.mode === 'decode') {
      if (state.qIndex >= DECODE_QUESTIONS) { state.qIndex = 0; state.session = { attempts: 0, correct: 0, done: 0 }; }
      state.ex = E.newDecode(state.level, state.keyPref);
      R.renderDecode(el.score, state.ex.sp, state.ex.key, state.ex.voice);
      el.title.textContent = 'Question ' + (state.qIndex + 1) + '/' + DECODE_QUESTIONS +
        ' — Voix : ' + T.VOICE_LABELS[state.ex.voice] +
        ' (' + (state.ex.voice === 'S' || state.ex.voice === 'A' ? 'clé de sol' : 'clé de fa') + ')' +
        ' — ' + T.KEY_LABELS[state.ex.key];
      setFeedback('Lis la note et joue-la sur le clavier.', 'info');
    } else if (state.mode === 'score') {
      if (state.custom) {
        const c = state.custom;
        const midiLines = {};
        T.VOICES.forEach((v) => {
          midiLines[v] = c.lines[v].map((p) => (p.rest ? null : T.pitchMidi(p, c.key)));
        });
        state.ex = {
          type: 'score',
          key: c.key,
          voice: state.voicePref !== 'random' ? state.voicePref : T.choice(T.VOICES),
          lines: c.lines,
          midiLines,
          durs: c.durs,
        };
      } else {
        state.ex = E.newScore(state.level, state.keyPref, state.voicePref);
      }
      renderScoreCurrent();
      el.title.textContent = (state.custom ? 'Partition importée — voix à jouer : ' : 'Partition SATB — voix à jouer : ') +
        T.VOICE_LABELS[state.ex.voice] +
        ' — ' + T.KEY_LABELS[state.ex.key] + ' — ' + state.ex.midiLines[state.ex.voice].length + ' notes';
      setFeedback('Joue la ligne ' + T.VOICE_LABELS[state.ex.voice] + ' (en bleu), note par note. "▶ Écouter" pour l’entendre d’abord (basculez "Autres voix" pour entendre la seule voix).', 'info');
    } else {
      state.ex = E.newEar(state.level, state.keyPref, state.voicePref);
      el.score.innerHTML = '';
      el.title.textContent = 'Dictée — ' + T.VOICE_LABELS[state.ex.voice] + ' — ' + T.KEY_LABELS[state.ex.key] +
        ' — ' + state.ex.midis.length + ' notes';
      setFeedback('Écoute la mélodie puis rejoue-la sur le clavier. "👁 Voir" affiche la partition.', 'info');
      setTimeout(() => playSequenceHighlight(false), 350);
    }
    updateStats();
  }

  /* ---------- Rendu selon l'état ---------- */

  function renderScoreCurrent(playingIndex) {
    if (!state.ex) { return; }
    const opts = {
      highlightVoice: state.ex.voice,
      currentIndex: playingIndex !== undefined ? playingIndex : state.idx,
      playedUpTo: playingIndex !== undefined ? 0 : state.idx,
    };
    R.renderScore(el.score, state.ex.lines, state.ex.key, opts);
  }

  function renderMelodyPractice(playingIndex) {
    if (!state.ex) { return; }
    R.renderMelody(el.score, state.ex.sps, state.ex.key, state.ex.voice, {
      highlightIndex: playingIndex !== undefined ? playingIndex : undefined,
      playedUpTo: playingIndex !== undefined ? 0 : state.idx,
    });
  }

  /* ---------- Lecture audio ---------- */

  function playSequenceHighlight(forPractice) {
    if (!state.ex) { return; }
    cancelPlayback();
    const midis = state.ex.midis;
    const bpm = state.bpm;
    state.locked = true;
    const output = A.createOutput();
    const handle = A.playSequence(midis, bpm, (i) => {
      if (forPractice) { renderMelodyPractice(i); }
      else { R.renderMelody(el.score, state.ex.sps, state.ex.key, state.ex.voice, { highlightIndex: i }); }
    }, () => {
      state.playback = null;
      state.locked = false;
      if (forPractice) { renderMelodyPractice(); }
      else { setFeedback('À toi : rejoue la mélodie sur le clavier.', 'info'); }
    }, output);
    state.playback = { stop() { handle.stop(); A.killOutput(output); } };
    setFeedback('Lecture en cours…', 'info');
  }

  function playScore() {
    if (!state.ex || state.ex.type !== 'score') { return; }
    cancelPlayback();
    const onlyVoice = !state.othersAudible;
    const output = A.createOutput();
    const m = state.ex.midiLines;
    const durs = state.ex.durs;
    const beat = 60 / state.bpm;
    const ac = A.audioContext();
    const base = ac.currentTime + 0.08;
    const uiTimers = [];
    const voices = onlyVoice ? [state.ex.voice] : T.VOICES;
    let maxBeats = 0;

    voices.forEach((v) => {
      let t = 0;
      m[v].forEach((midi, i) => {
        const durBeats = (durs && durs[v] && durs[v][i]) || 1;
        if (midi !== null) {
          const when = base + t * beat;
          A.playTone(midi, when, Math.max(0.25, durBeats * beat * 0.95),
            v === state.ex.voice ? 0.16 : 0.09, output);
        }
        if (v === state.ex.voice && midi !== null) {
          const when = base + t * beat;
          uiTimers.push(setTimeout(() => renderScoreCurrent(i), (when - ac.currentTime) * 1000));
        }
        t += durBeats;
      });
      maxBeats = Math.max(maxBeats, t);
    });
    uiTimers.push(setTimeout(() => {
      state.playback = null;
      state.locked = false;
      renderScoreCurrent();
      setFeedback('À toi : joue la ligne ' + T.VOICE_LABELS[state.ex.voice] + ' (en bleu).', 'info');
    }, (base - ac.currentTime + maxBeats * beat) * 1000));

    state.playback = { stop() { uiTimers.forEach(clearTimeout); A.killOutput(output); } };
    state.locked = true;
    setFeedback('Lecture en cours…', 'info');
  }

  /* ---------- Entrées joueur ---------- */

  function successFeedback(noteName) {
    setFeedback('✔ Juste ! (' + noteName + ')', 'good');
  }

  function handleInput(midi) {
    if (!state.ex || state.locked || state.playback) { return; }
    K.setPressed(midi, true);
    setTimeout(() => K.setPressed(midi, false), 150);

    if (state.mode === 'decode') {
      const ex = state.ex;
      if (midi === ex.midi) {
        K.flash(midi, 'target');
        successFeedback(K.noteName(midi));
        registerAttempt('decode', state.qFirstTry);
        state.qIndex += 1;
        state.qFirstTry = true;
        if (state.qIndex >= DECODE_QUESTIONS) {
          setFeedback('🎉 Session terminée : ' + state.session.correct + '/' + DECODE_QUESTIONS +
            '. Lance "⏭ Nouvel exercice" pour une nouvelle série.', 'good');
          state.locked = true;
        } else {
          state.locked = true;
          setTimeout(() => { state.locked = false; nextDecodeQuestion(); }, 850);
        }
      } else {
        K.flash(ex.midi, 'target');
        setFeedback('✘ Ce n’est pas la bonne note — la réponse est surlignée sur le clavier. Essaie encore !', 'bad');
        if (state.qFirstTry) { registerAttempt('decode', false); }
        state.qFirstTry = false;
      }
      return;
    }

    const isScore = state.mode === 'score';
    const seq = isScore ? state.ex.midiLines[state.ex.voice] : state.ex.midis;
    /* Les silences ne se jouent pas : on avance automatiquement jusqu'à la prochaine note. */
    while (isScore && seq[state.idx] === null && state.idx < seq.length) {
      state.idx += 1;
      if (isScore) { renderScoreCurrent(); }
    }
    if (isScore && state.idx >= seq.length) {
      registerAttempt(isScore ? 'score' : 'ear', true);
      state.session.done += 1;
      setFeedback('🎉 Exercice réussi ! "⏭ Nouvel exercice" pour continuer.', 'good');
      state.locked = true;
      updateStats();
      return;
    }
    const targetMidi = isScore ? seq[state.idx] : state.ex.midis[state.idx];
    if (midi === targetMidi) {
      successFeedback(K.noteName(midi));
      state.idx += 1;
      state.firstTry = true;
      if (isScore) { renderScoreCurrent(); } else { renderMelodyPractice(); }
      if (state.idx >= state.ex.midiLines[state.ex.voice].length) {
        registerAttempt(isScore ? 'score' : 'ear', true);
        state.session.done += 1;
        setFeedback('🎉 Exercice réussi ! "⏭ Nouvel exercice" pour continuer.', 'good');
        state.locked = true;
        updateStats();
      }
    } else {
      K.flash(targetMidi, 'target');
      setFeedback('✘ La bonne note est surlignée sur le clavier — rejoue-la.', 'bad');
      if (state.firstTry) { registerAttempt(isScore ? 'score' : 'ear', false); }
      state.firstTry = false;
    }
  }

  function nextDecodeQuestion() {
    if (!state.ex || state.mode !== 'decode') { return; }
    state.ex = E.newDecode(state.level, state.keyPref);
    R.renderDecode(el.score, state.ex.sp, state.ex.key, state.ex.voice);
    el.title.textContent = 'Question ' + (state.qIndex + 1) + '/' + DECODE_QUESTIONS +
      ' — Voix : ' + T.VOICE_LABELS[state.ex.voice] +
      ' (' + (state.ex.voice === 'S' || state.ex.voice === 'A' ? 'clé de sol' : 'clé de fa') + ')' +
      ' — ' + T.KEY_LABELS[state.ex.key];
    setFeedback('Lis la note et joue-la sur le clavier.', 'info');
    updateStats();
  }

  /* ---------- Écouteurs ---------- */

  el.mode.addEventListener('change', () => {
    state.mode = el.mode.value;
    state.session = { attempts: 0, correct: 0, done: 0 };
    state.qIndex = 0;
    el.voiceGroup.style.visibility = state.mode === 'decode' ? 'hidden' : 'visible';
    el.btnReveal.style.display = state.mode === 'ear' ? '' : 'none';
    newExercise();
  });

  el.level.addEventListener('change', () => { state.level = el.level.value; setBpm(T.LEVELS[state.level].bpm); newExercise(); });

  /* ---------- Tempo (valeur de la noire) ---------- */

  function setBpm(value) {
    state.bpm = Math.min(168, Math.max(40, Math.round(value / 4) * 4));
    el.bpmSlider.value = state.bpm;
    el.bpmLabel.textContent = '♩ = ' + state.bpm;
    try { localStorage.setItem('satb-trainer-bpm', String(state.bpm)); } catch (e) { /* ignore */ }
  }
  el.bpmDown.addEventListener('click', () => setBpm(state.bpm - 4));
  el.bpmUp.addEventListener('click', () => setBpm(state.bpm + 4));
  el.bpmSlider.addEventListener('input', () => setBpm(parseInt(el.bpmSlider.value, 10)));
  try {
    const savedBpm = parseInt(localStorage.getItem('satb-trainer-bpm'), 10);
    if (savedBpm >= 40 && savedBpm <= 168) { state.bpm = savedBpm; }
  } catch (e) { /* ignore */ }
  el.voice.addEventListener('change', () => { state.voicePref = el.voice.value; newExercise(); });
  el.keySel.addEventListener('change', () => { state.keyPref = el.keySel.value; newExercise(); });

  el.newEx.addEventListener('click', () => {
    state.custom = null;
    if (state.mode === 'decode' && state.qIndex >= DECODE_QUESTIONS) { state.qIndex = 0; state.session = { attempts: 0, correct: 0, done: 0 }; }
    newExercise();
  });

  function startCustom(score) {
    state.custom = score;
    state.mode = 'score';
    el.mode.value = 'score';
    el.voiceGroup.style.visibility = 'visible';
    el.btnReveal.style.display = 'none';
    document.getElementById('editor-panel').classList.add('hidden');
    state.session = { attempts: 0, correct: 0, done: 0 };
    newExercise();
  }
  window.SatbEditor.setStartHandler(startCustom);
  el.playAll.addEventListener('click', () => {
    if (state.mode === 'score') { playScore(); }
    else if (state.mode === 'ear') { playSequenceHighlight(true); }
    else { A.playTone(state.ex.midi, undefined, 1.2, 0.2); }
  });
  el.others.addEventListener('click', () => {
    state.othersAudible = !state.othersAudible;
    el.others.classList.toggle('active', state.othersAudible);
    el.others.textContent = state.othersAudible ? '🔊 Autres voix' : '🔇 Autres voix';
    setFeedback(state.othersAudible
      ? 'Lecture avec les 4 voix — touchez « Autres voix » pour les taire.'
      : 'Lecture de la voix choisie seule — touchez « Autres voix » pour les réentendre.', 'info');
  });
  el.btnReveal.addEventListener('click', () => {
    if (state.mode === 'ear' && state.ex) {
      R.renderMelody(el.score, state.ex.sps, state.ex.key, state.ex.voice, { revealAll: true });
    }
  });

  el.kbDown.addEventListener('click', () => K.shiftOctave(-1));
  el.kbUp.addEventListener('click', () => K.shiftOctave(1));

  document.addEventListener('keydown', K.handleComputerKey);

  /* ---------- Démarrage ---------- */

  let audioWarned = false;

  function playKeyPress(midi) {
    A.unlock();
    A.playTone(midi, undefined, 0.7, 0.18);
    if (!A.isRunning() && !audioWarned) {
      audioWarned = true;
      setFeedback('🔊 Son bloqué : touchez l’écran à nouveau. Sur iPhone, désactivez aussi le mode silencieux (interrupteur côté gauche).', 'info');
    }
  }

  const unlockAudio = () => A.unlock();
  document.addEventListener('pointerdown', unlockAudio);
  document.addEventListener('keydown', unlockAudio);
  document.addEventListener('touchstart', unlockAudio, { passive: true });

  K.setLabelEl(el.kbLabel);
  K.build(el.kb);
  K.setPressHandler((midi) => {
    playKeyPress(midi);
    if (window.SatbEditor.pianoCaptureActive()) {
      window.SatbEditor.addPianoNote(midi);
      return;
    }
    handleInput(midi);
  });
  window.SatbEditor.init();
  el.voiceGroup.style.visibility = 'visible';
  el.btnReveal.style.display = 'none';
  newExercise();
})();
