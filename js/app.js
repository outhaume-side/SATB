/* SATB Reader Pro — lecture de partitions chorales réelles.
 * Bibliothèque Dkod-part, pratique voix par voix, boucle de mesures,
 * métronome, tempo réglable, référence PDF. */
(function () {
  'use strict';

  const T = window.SatbTheory;
  const A = window.SatbAudio;
  const R = window.SatbRender;
  const K = window.SatbKeyboard;
  const E = window.SatbEditor;

  const LIBRARY_DEFAULT = { repo: 'outhaume-side/Dkod-part', ref: 'main', path: 'output' };
  const WINDOW_MEASURES = window.matchMedia && window.matchMedia('(max-width: 720px)').matches ? 4 : 8;
  const PDFJS_VERSION = '3.11.174';
  const GH_CLIENT_ID = ''; /* Client ID OAuth App (optionnel : remplaçable via la fenêtre 🔐) */

  function libraryConfig() {
    const q = new URLSearchParams(location.search);
    return {
      repo: q.get('lib') || LIBRARY_DEFAULT.repo,
      ref: q.get('ref') || LIBRARY_DEFAULT.ref,
      path: q.get('path') || LIBRARY_DEFAULT.path,
    };
  }

  const state = {
    score: null,           /* { title, key, lines, durs, midiLines, measures } */
    voice: 'S',
    idx: 0,
    firstTry: true,
    othersAudible: true,
    metronome: false,
    metro: null,
    bpm: 80,
    loop: { on: false, start: 1, end: null },
    session: { attempts: 0, correct: 0 },
    playback: null,
    locked: false,
  };

  let streak = 0;
  let stats = loadStats();
  let audioWarned = false;

  function loadStats() {
    try {
      const raw = localStorage.getItem('satb-trainer-stats');
      if (raw) {
        const parsed = JSON.parse(raw);
        return { best: parsed.best || 0, attempts: parsed.attempts || 0, correct: parsed.correct || 0 };
      }
    } catch (e) { /* stockage indisponible */ }
    return { best: 0, attempts: 0, correct: 0 };
  }

  function saveStats() {
    try { localStorage.setItem('satb-trainer-stats', JSON.stringify(stats)); } catch (e) { /* ignore */ }
  }

  /* ---------- DOM ---------- */

  const $ = (id) => document.getElementById(id);
  const el = {
    lib: $('lib-select'), libReload: $('btn-lib-reload'),
    voice: $('voice'),
    bpmDown: $('bpm-down'), bpmUp: $('bpm-up'), bpmSlider: $('bpm-slider'), bpmLabel: $('bpm-label'),
    play: $('btn-play'), others: $('btn-others'), metro: $('btn-metro'),
    loopBtn: $('btn-loop'), restart: $('btn-restart'),
    loopRow: $('loop-row'), loopStart: $('loop-start'), loopEnd: $('loop-end'), loopInfo: $('loop-info'),
    feedback: $('feedback'), score: $('score'), title: $('exercise-title'),
    fileXml: $('file-xml'), url: $('url'), urlLoad: $('url-load'),
    filePdf: $('file-pdf'), pagePrev: $('page-prev'), pageNext: $('page-next'), pageLabel: $('page-label'),
    viewer: $('reference-viewer'), canvas: $('pdf-canvas'), img: $('ref-img'),
    editCurrent: $('btn-edit-current'),
    kb: $('keyboard'), kbLabel: $('kb-octave-label'), kbDown: $('kb-oct-down'), kbUp: $('kb-oct-up'),
    statProgress: $('stat-progress'), statStreak: $('stat-streak'),
    statBest: $('stat-best'), statSession: $('stat-session'),
    ghBtn: $('btn-gh-login'), ghModal: $('gh-modal'), ghClose: $('gh-close'),
    ghStepClient: $('gh-step-client'), ghStepCode: $('gh-step-code'), ghStepDone: $('gh-step-done'),
    ghClientId: $('gh-client-id'), ghStart: $('gh-start'),
    ghUserCode: $('gh-user-code'), ghCopyCode: $('gh-copy-code'), ghPollStatus: $('gh-poll-status'),
    ghLogin: $('gh-login'), ghLogout: $('gh-logout'), ghError: $('gh-error'),
  };

  function setFeedback(text, kind) {
    el.feedback.textContent = text;
    el.feedback.className = 'feedback' + (kind ? ' ' + kind : '');
  }

  function pct(c, a) { return a === 0 ? '—' : Math.round((100 * c) / a) + '%'; }

  function nonRestCount(v, fromIdx, toIdx) {
    let n = 0;
    const seq = state.score.lines[v];
    for (let i = fromIdx; i < toIdx && i < seq.length; i++) { if (!seq[i].rest) { n += 1; } }
    return n;
  }

  function updateStats() {
    if (!state.score) {
      el.statProgress.textContent = '—';
      el.statSession.textContent = '—';
    } else {
      const seq = state.score.lines[state.voice];
      const endIdx = practiceEndIdx();
      const startIdx = practiceStartIdx();
      const total = nonRestCount(state.voice, startIdx, endIdx);
      let played = 0;
      for (let i = startIdx; i < Math.min(state.idx, endIdx); i++) { if (!seq[i].rest) { played += 1; } }
      el.statProgress.textContent = played + '/' + total;
      el.statSession.textContent = pct(state.session.correct, state.session.attempts);
    }
    el.statStreak.textContent = streak;
    el.statBest.textContent = stats.best;
  }

  function registerAttempt(firstTryCorrect) {
    stats.attempts += 1;
    if (firstTryCorrect) {
      stats.correct += 1;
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

  /* ---------- Métronome ---------- */

  function setMetronome(on) {
    state.metronome = on;
    el.metro.classList.toggle('active', on);
    if (on) { startMetro(); } else { stopMetro(); }
  }
  function startMetro() {
    if (state.metro || !state.metronome) { return; }
    state.metro = A.startMetronome(state.bpm);
  }
  function stopMetro() {
    if (state.metro) { state.metro.stop(); state.metro = null; }
  }

  /* ---------- Géométrie de la partition ---------- */

  function beatOf(voice, idx) {
    const d = state.score.durs[voice];
    let t = 0;
    for (let i = 0; i < idx && i < d.length; i++) { t += d[i]; }
    return t;
  }

  /* Début (en temps) de la mesure m (1-based) : frontières réelles quand le
     parseur les fournit (anacrouse, mesures à 3 temps), sinon 4 temps fixes. */
  function measureStartBeat(m) {
    const starts = state.score && state.score.measureStarts;
    if (starts && starts.length) {
      if (m <= 1) { return 0; }
      return m - 1 < starts.length ? starts[m - 1] : (state.score.totalBeats || (m - 1) * 4);
    }
    return (m - 1) * 4;
  }

  /* Mesure (1-based) contenant un temps donné. */
  function measureOfBeat(beat) {
    const beats = state.score && state.score.measureBeats;
    if (beats && beats.length) {
      let t = 0;
      for (let m = 0; m < beats.length; m++) {
        if (beat < t + beats[m]) { return m + 1; }
        t += beats[m];
      }
      return beats.length;
    }
    return Math.floor(beat / 4) + 1;
  }

  function firstIdxInMeasure(voice, m) {
    const target = measureStartBeat(m);
    const d = state.score.durs[voice];
    let t = 0;
    for (let i = 0; i < d.length; i++) {
      if (t >= target) { return i; }
      t += d[i];
    }
    return d.length;
  }

  function practiceStartIdx() {
    return firstIdxInMeasure(state.voice, state.loop.on ? state.loop.start : 1);
  }
  function practiceEndIdx() {
    return firstIdxInMeasure(state.voice, (state.loop.on ? state.loop.end : state.score.measures) + 1);
  }

  /* ---------- Chargement de partitions ---------- */

  function loadScoreData(data, title) {
    cancelPlayback();
    stopMetro();
    const key = data.key && T.KEYS[data.key] ? data.key : 'C';
    const lines = {};
    const durs = {};
    const midiLines = {};
    T.VOICES.forEach((v) => {
      lines[v] = data.lines[v].map((n) => ({ ...n }));
      durs[v] = data.durs[v].slice();
      midiLines[v] = lines[v].map((p) => (p.rest ? null : T.pitchMidi(p, key)));
    });
    const totalBeats = Math.max(...T.VOICES.map((v) => durs[v].reduce((s, d) => s + d, 0)));
    const measures = data.measureStarts && data.measureStarts.length
      ? data.measureStarts.length
      : Math.max(1, ...T.VOICES.map((v) => Math.ceil(durs[v].reduce((s, d) => s + d, 0) / 4)));
    state.score = {
      title, key, lines, durs, midiLines, measures, totalBeats,
      measureStarts: data.measureStarts && data.measureStarts.length ? data.measureStarts : null,
      measureBeats: data.measureBeats && data.measureBeats.length ? data.measureBeats : null,
    };
    state.voice = el.voice.value || 'S';
    state.loop = { on: false, start: 1, end: measures };
    el.loopStart.value = 1;
    el.loopEnd.value = measures;
    el.loopRow.classList.add('hidden');
    el.loopBtn.classList.remove('active');
    state.session = { attempts: 0, correct: 0 };
    state.idx = practiceStartIdx();
    state.firstTry = true;
    renderPractice();
    updateTitle();
    updateStats();
    setFeedback('« ' + title + ' » chargée — ' + measures + ' mesures' +
      (data.repeats ? ' (reprises incluses)' : '') + ', ' + T.KEY_LABELS[key] +
      '. Jouez la voix ' + T.VOICE_LABELS[state.voice] + ' (bleu) note par note, ou ▶ Écouter.', 'info');
  }

  function updateTitle() {
    el.title.textContent = state.score.title + ' — ' + T.KEY_LABELS[state.score.key] +
      ' — ' + state.score.measures + ' mesures — voix : ' + T.VOICE_LABELS[state.voice] +
      (state.loop.on ? ' — boucle m.' + state.loop.start + '→' + state.loop.end : '');
  }

  const scoreCache = new Map();      /* url → texte MusicXML (mémoire) */
  const parsedCache = new Map();     /* url → données analysées (mémoire) */
  const SCORE_CACHE_NAME = 'satb-scores-v3';

  function fetchWithTimeout(url, headers) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    return fetch(url, { headers: headers || {}, signal: ctrl.signal })
      .finally(() => clearTimeout(timer));
  }

  /* Texte d'une partition : mémoire → stockage local (Cache API) → réseau. */
  async function scoreText(url, headers) {
    if (scoreCache.has(url)) { return { text: scoreCache.get(url), from: 'mémoire' }; }
    try {
      if (window.caches) {
        const c = await window.caches.open(SCORE_CACHE_NAME);
        const hit = await c.match(url);
        if (hit) {
          const text = await hit.text();
          scoreCache.set(url, text);
          return { text, from: 'stockage local' };
        }
      }
    } catch (e) { /* stockage indisponible : réseau */ }
    const res = await fetchWithTimeout(url, headers);
    if (!res.ok) { throw new Error('HTTP ' + res.status); }
    const text = await res.text();
    scoreCache.set(url, text);
    try {
      if (window.caches) {
        const c = await window.caches.open(SCORE_CACHE_NAME);
        await c.put(url, new Response(text, { headers: { 'Content-Type': 'text/xml' } }));
      }
    } catch (e) { /* quotas ou navigation privée : on continue sans stocker */ }
    return { text, from: 'réseau' };
  }

  function scoreData(url) {
    if (parsedCache.has(url)) { return parsedCache.get(url); }
    if (!scoreCache.has(url)) { return null; }
    const data = E.parseMusicXml(scoreCache.get(url));
    parsedCache.set(url, data);
    return data;
  }

  /* Préchargement discret des autres partitions de la bibliothèque. */
  function prefetchLibrary() {
    if (navigator.onLine === false) { return; }
    const cfg = libraryConfig();
    const headers = {};
    if (cfg.repo.indexOf('api.github.com') !== -1) { return; }
    Array.from(el.lib.options).forEach((opt) => {
      const url = opt.value;
      if (!url || scoreCache.has(url)) { return; }
      setTimeout(() => {
        scoreText(url, headers).then(() => scoreData(url)).catch(() => { /* silencieux */ });
      }, 400);
    });
  }

  async function loadScoreFromUrl(url, title) {
    const cachedData = scoreData(url);
    if (cachedData) {
      loadScoreData(cachedData, title);
      return;
    }
    setFeedback('Chargement de « ' + title + ' »…', 'info');
    try {
      const headers = {};
      if (url.indexOf('api.github.com') !== -1) {
        headers.Accept = 'application/vnd.github.raw';
        const token = ghToken();
        if (token) { headers.Authorization = 'Bearer ' + token; }
      }
      const { text, from } = await scoreText(url, headers);
      setFeedback('Analyse de « ' + title + ' »… (' + from + ')', 'info');
      const data = E.parseMusicXml(text);
      parsedCache.set(url, data);
      loadScoreData(data, title);
      setTimeout(prefetchLibrary, 2500);
    } catch (e) {
      const msg = e && e.name === 'AbortError' ? 'délai dépassé — réessayez' : e.message;
      setFeedback('✘ Impossible de lire la partition : ' + msg, 'bad');
    }
  }

  /* ---------- Connexion GitHub (device flow OAuth) ---------- */

  function storageGet(k) {
    try { return localStorage.getItem(k) || ''; } catch (e) { return ''; }
  }
  function ghToken() { return storageGet('satb-gh-token'); }
  function ghSetToken(t) {
    try {
      if (t) { localStorage.setItem('satb-gh-token', t); }
      else { localStorage.removeItem('satb-gh-token'); }
    } catch (e) { /* ignore */ }
    updateGhButton();
  }
  function ghClientId() {
    return (storageGet('satb-gh-client-id') || GH_CLIENT_ID).trim();
  }

  function updateGhButton() {
    el.ghBtn.textContent = ghToken() ? '🔐 Connecté' : '🔐 Connexion';
  }

  let ghPoll = null;

  function ghShow(step) {
    el.ghStepClient.classList.toggle('hidden', step !== 'client');
    el.ghStepCode.classList.toggle('hidden', step !== 'code');
    el.ghStepDone.classList.toggle('hidden', step !== 'done');
  }
  function ghShowError(text) {
    el.ghError.textContent = text;
    el.ghError.classList.toggle('hidden', !text);
  }

  function openGhModal() {
    el.ghModal.style.display = 'flex';
    el.ghModal.classList.remove('hidden');
    ghShowError('');
    el.ghClientId.value = ghClientId();
    if (ghToken()) {
      ghShow('done');
      showGhLogin();
    } else if (ghClientId()) {
      ghShow('code');
      startDeviceFlow();
    } else {
      ghShow('client');
    }
  }

  function closeGhModal() {
    el.ghModal.style.display = 'none';
    el.ghModal.classList.add('hidden');
    if (ghPoll) { ghPoll.cancelled = true; ghPoll = null; }
  }

  async function showGhLogin() {
    const token = ghToken();
    if (!token) { return; }
    try {
      const res = await fetch('https://api.github.com/user', {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
      });
      if (res.ok) {
        const u = await res.json();
        el.ghLogin.textContent = u.login || 'compte GitHub';
      } else if (res.status === 401) {
        ghSetToken('');
        ghShow('client');
        ghShowError('Jeton expiré — reconnectez-vous.');
      }
    } catch (e) { /* hors ligne : on garde l'état connecté */ }
  }

  async function startDeviceFlow() {
    const clientId = ghClientId();
    if (!clientId) { ghShow('client'); return; }
    ghShowError('');
    el.ghUserCode.textContent = '····-····';
    el.ghPollStatus.textContent = 'Contact de GitHub…';
    ghPoll = { cancelled: false };
    const poll = ghPoll;
    try {
      const res = await fetch('https://github.com/login/device/code', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new URLSearchParams({ client_id: clientId, scope: 'repo' }),
      });
      const data = await res.json();
      if (!data.device_code) {
        throw new Error(data.error_description || data.error ||
          'GitHub a refusé la demande — vérifiez le Client ID.');
      }
      el.ghUserCode.textContent = data.user_code;
      let interval = (data.interval || 5) * 1000;
      const deadline = Date.now() + (data.expires_in || 900) * 1000;
      while (!poll.cancelled && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, interval));
        if (poll.cancelled) { return; }
        const pr = await fetch('https://github.com/login/oauth/access_token', {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: new URLSearchParams({
            client_id: clientId,
            device_code: data.device_code,
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          }),
        });
        const pd = await pr.json();
        if (pd.access_token) {
          ghPoll = null;
          ghSetToken(pd.access_token);
          ghShow('done');
          await showGhLogin();
          loadLibrary();
          return;
        }
        if (pd.error === 'authorization_pending') {
          el.ghPollStatus.textContent = 'En attente de la connexion…';
          continue;
        }
        if (pd.error === 'slow_down') { interval += 5000; continue; }
        if (pd.error === 'expired_token' || pd.error === 'bad_device_code') {
          throw new Error('Code expiré — réessayez.');
        }
        throw new Error(pd.error_description || pd.error || 'Échec de la connexion.');
      }
      if (!poll.cancelled) { throw new Error('Délai dépassé — réessayez.'); }
    } catch (e) {
      if (poll.cancelled) { return; }
      ghShow('client');
      ghShowError('✘ ' + e.message);
    } finally {
      if (ghPoll === poll) { ghPoll = null; }
    }
  }

  /* ---------- Bibliothèque (catalogue local, repli API GitHub) ---------- */

  async function loadLibrary() {
    try {
      const res = await fetch('library/manifest.json', { cache: 'no-store' });
      if (!res.ok) { throw new Error('HTTP ' + res.status); }
      const list = await res.json();
      if (!Array.isArray(list) || !list.length) { throw new Error('catalogue vide'); }
      el.lib.innerHTML = '<option value="">— Choisir une partition —</option>' +
        list.map((f) => '<option value="library/' + encodeURIComponent(f.file) + '">' +
          f.title + '</option>').join('');
      setFeedback('Bibliothèque locale : ' + list.length + ' partition(s).', 'info');
      return;
    } catch (e) { /* pas de catalogue local : repli GitHub */ }
    await loadLibraryGithub();
  }

  async function loadLibraryGithub() {
    const cfg = libraryConfig();
    const token = ghToken();
    el.lib.innerHTML = '<option value="">Chargement…</option>';
    try {
      const headers = { Accept: 'application/vnd.github+json' };
      if (token) { headers.Authorization = 'Bearer ' + token; }
      const res = await fetch('https://api.github.com/repos/' + cfg.repo +
        '/contents/' + cfg.path + '?ref=' + cfg.ref, { headers });
      if (res.status === 401) {
        ghSetToken('');
        throw new Error('jeton expiré — appuyez sur 🔐 Connexion');
      }
      if (!res.ok) {
        if (res.status === 404) {
          throw new Error('dépôt privé ou introuvable — appuyez sur 🔐 Connexion');
        }
        if (res.status === 403) {
          throw new Error('limite GitHub atteinte — réessayez plus tard ou connectez-vous (🔐)');
        }
        throw new Error('HTTP ' + res.status);
      }
      const files = await res.json();
      const xmls = files.filter((f) => /\.(music)?xml$/i.test(f.name));
      if (!xmls.length) { throw new Error('aucun MusicXML dans ' + cfg.repo + '/' + cfg.path); }
      el.lib.innerHTML = '<option value="">— Choisir une partition —</option>' +
        xmls.map((f) => '<option value="' + f.url + '">' +
          f.name.replace(/\.(music)?xml$/i, '') + '</option>').join('');
      setFeedback('Bibliothèque : ' + xmls.length + ' partition(s) chargée(s)' +
        (token ? ' (accès privé).' : '.'), 'info');
    } catch (e) {
      el.lib.innerHTML = '<option value="">Bibliothèque indisponible — ' + e.message + '</option>';
    }
  }

  /* ---------- Rendu (fenêtre de mesures) ---------- */

  function renderPractice(playingIndex) {
    if (!state.score) { return; }
    const v = state.voice;
    const cur = playingIndex !== undefined ? playingIndex : state.idx;
    const beat = beatOf(v, playingIndex !== undefined ? playingIndex : state.idx);
    const curM = measureOfBeat(beat) - 1;
    let from = Math.floor(curM / WINDOW_MEASURES) * WINDOW_MEASURES;
    if (state.loop.on) {
      const loopStartM = state.loop.start - 1;
      if (curM >= loopStartM && curM < state.loop.end &&
          curM - loopStartM < WINDOW_MEASURES) {
        from = Math.floor(loopStartM / WINDOW_MEASURES) * WINDOW_MEASURES;
      }
    }
    from = Math.max(0, Math.min(from, Math.max(0, state.score.measures - WINDOW_MEASURES)));
    const to = Math.min(state.score.measures, from + WINDOW_MEASURES);
    R.renderScore(el.score, state.score.lines, state.score.key, {
      durs: state.score.durs,
      highlightVoice: v,
      currentIndex: playingIndex !== undefined ? playingIndex : undefined,
      playedUpTo: playingIndex !== undefined ? 0 : state.idx,
      measureWindow: { from, to },
      measureStarts: state.score.measureStarts,
    });
  }

  /* ---------- Lecture audio ---------- */

  function playScore() {
    if (!state.score) { return; }
    cancelPlayback();
    stopMetro();
    const onlyVoice = !state.othersAudible;
    const output = A.createOutput();
    const beat = 60 / state.bpm;
    const ac = A.audioContext();
    const COUNT_IN = 4;
    const base = ac.currentTime + 0.12 + COUNT_IN * beat;
    const uiTimers = [];
    const voices = onlyVoice ? [state.voice] : T.VOICES;
    const startM = state.loop.on ? state.loop.start : 1;
    const endM = state.loop.on ? state.loop.end : state.score.measures;
    let maxBeats = 0;

    voices.forEach((v) => {
      const startIdx = firstIdxInMeasure(v, startM);
      const endIdx = firstIdxInMeasure(v, endM + 1);
      const startBeat = beatOf(v, startIdx);
      const seq = state.score.midiLines[v];
      const d = state.score.durs[v];
      let t = 0;
      for (let i = startIdx; i < endIdx; i++) {
        const durBeats = d[i] || 1;
        if (seq[i] !== null) {
          const when = base + t * beat;
          A.playTone(seq[i], when, Math.max(0.2, durBeats * beat * 0.95),
            v === state.voice ? 0.24 : 0.06, output);
          if (v === state.voice) {
            uiTimers.push(setTimeout(() => { renderPractice(i); updateStats(); }, (when - ac.currentTime) * 1000));
          }
        }
        t += durBeats;
      }
      maxBeats = Math.max(maxBeats, beatOf(v, endIdx) - startBeat);
    });

    uiTimers.push(setTimeout(() => {
      state.playback = null;
      state.locked = false;
      startMetro();
      renderPractice();
      setFeedback('À toi : joue la ligne ' + T.VOICE_LABELS[state.voice] + ' (en bleu).', 'info');
    }, (base - ac.currentTime + maxBeats * beat) * 1000));

    /* Décompte avant le départ : tics sonores + affichage 4-3-2-1. */
    for (let i = 0; i < COUNT_IN; i++) {
      const when = base - (COUNT_IN - i) * beat;
      const n = COUNT_IN - i;
      A.playTone(i === 0 ? 96 : 91, when, 0.1, i === 0 ? 0.22 : 0.13, output);
      uiTimers.push(setTimeout(() => {
        setFeedback('▶ Préparez-vous… départ dans ' + n + (i === 0 ? ' (premier temps !)' : ''), 'info');
        renderPractice();
      }, (when - ac.currentTime) * 1000));
    }
    uiTimers.push(setTimeout(() => {
      setFeedback('▶ Lecture ! (' + startM + '→' + endM + ', ♩ = ' + state.bpm + ')' +
        (onlyVoice ? ' — ' + T.VOICE_LABELS[state.voice] + ' en avant' : ''), 'info');
    }, (base - ac.currentTime) * 1000));

    state.playback = { stop() { uiTimers.forEach(clearTimeout); A.killOutput(output); } };
    state.locked = true;
    setFeedback('▶ Départ dans ' + COUNT_IN + ' temps… (♩ = ' + state.bpm + ')', 'info');
  }

  /* ---------- Entrées joueur ---------- */

  function playKeyPress(midi) {
    A.unlock();
    A.playTone(midi, undefined, 0.7, 0.18);
    if (!A.isRunning() && !audioWarned) {
      audioWarned = true;
      setFeedback('🔊 Son bloqué : touchez l’écran à nouveau. Sur iPhone, désactivez aussi le mode silencieux (interrupteur côté gauche).', 'info');
    }
  }

  function finishOrLoop() {
    registerAttempt(state.firstTry);
    if (state.loop.on) {
      state.idx = firstIdxInMeasure(state.voice, state.loop.start);
      state.firstTry = true;
      renderPractice();
      setFeedback('🔁 Boucle — on reprend à la mesure ' + state.loop.start + '.', 'good');
    } else {
      state.locked = true;
      setFeedback('🎉 Partition terminée ! Précision : ' + pct(state.session.correct, state.session.attempts) + '.', 'good');
    }
    updateStats();
  }

  function handleInput(midi) {
    if (!state.score || state.locked || state.playback) { return; }
    K.setPressed(midi, true);
    setTimeout(() => K.setPressed(midi, false), 150);

    const seq = state.score.midiLines[state.voice];
    const endIdx = practiceEndIdx();

    /* Les silences ne se jouent pas : avance automatique. */
    while (state.idx < seq.length && seq[state.idx] === null && state.idx < endIdx) {
      state.idx += 1;
    }
    if (state.idx >= endIdx || state.idx >= seq.length) {
      finishOrLoop();
      renderPractice();
      return;
    }

    if (midi === seq[state.idx]) {
      successFeedback(K.noteName(midi));
      state.idx += 1;
      state.firstTry = true;
      if (state.idx >= endIdx || state.idx >= seq.length) {
        renderPractice();
        finishOrLoop();
      } else {
        while (state.idx < seq.length && seq[state.idx] === null && state.idx < endIdx) {
          state.idx += 1;
        }
        renderPractice();
        updateStats();
      }
    } else {
      let targetIdx = state.idx;
      K.flash(seq[targetIdx], 'target');
      setFeedback('✘ La bonne note est surlignée sur le clavier — rejouez-la.', 'bad');
      if (state.firstTry) { registerAttempt(false); }
      state.firstTry = false;
    }
  }

  function successFeedback(noteName) {
    setFeedback('✔ Juste ! (' + noteName + ')', 'good');
  }

  /* ---------- Bibliothèque / imports ---------- */

  async function onFileXml(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) { return; }
    try {
      loadScoreData(E.parseMusicXml(await file.text()), file.name.replace(/\.(music)?xml$/i, ''));
    } catch (err) {
      setFeedback('✘ Impossible de lire ce MusicXML : ' + err.message, 'bad');
    }
  }

  async function onUrlLoad() {
    const url = el.url.value.trim();
    if (!url) { return; }
    const title = decodeURIComponent(url.split('/').pop() || 'Partition').replace(/\.(music)?xml$/i, '');
    await loadScoreFromUrl(url, title);
  }

  /* ---------- Référence PDF / image ---------- */

  let pdfDoc = null;
  let pdfPage = 1;
  let pdfPages = 0;

  async function onFilePdf(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) { return; }
    if (file.type.startsWith('image/')) { showImage(file); return; }
    if (!window.pdfjsLib) {
      setFeedback('Le lecteur PDF (PDF.js) n’a pas pu être chargé — vérifiez la connexion.', 'bad');
      return;
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + PDFJS_VERSION + '/build/pdf.worker.min.js';
    const buf = await file.arrayBuffer();
    pdfDoc = await window.pdfjsLib.getDocument({ data: buf }).promise;
    pdfPage = 1;
    pdfPages = pdfDoc.numPages;
    el.viewer.classList.remove('hidden');
    el.canvas.classList.remove('hidden');
    el.img.classList.add('hidden');
    updatePageNav();
    renderPdfPage();
  }

  function showImage(file) {
    const reader = new FileReader();
    reader.onload = () => {
      el.viewer.classList.remove('hidden');
      el.img.src = reader.result;
      el.img.classList.remove('hidden');
      el.canvas.classList.add('hidden');
      updatePageNav();
    };
    reader.readAsDataURL(file);
  }

  async function renderPdfPage() {
    if (!pdfDoc) { return; }
    const page = await pdfDoc.getPage(pdfPage);
    const viewport = page.getViewport({ scale: 1.6 });
    el.canvas.width = viewport.width;
    el.canvas.height = viewport.height;
    await page.render({ canvasContext: el.canvas.getContext('2d'), viewport }).promise;
    updatePageNav();
  }

  function gotoPdfPage(p) {
    if (!pdfDoc) { return; }
    pdfPage = Math.min(pdfPages, Math.max(1, p));
    renderPdfPage();
  }

  function updatePageNav() {
    const has = !!pdfDoc;
    el.pagePrev.style.display = has ? '' : 'none';
    el.pageNext.style.display = has ? '' : 'none';
    el.pageLabel.style.display = has ? '' : 'none';
    if (has) { el.pageLabel.textContent = 'Page ' + pdfPage + ' / ' + pdfPages; }
  }

  /* ---------- Boucle ---------- */

  function applyLoop() {
    if (!state.score) { return; }
    const startM = Math.max(1, parseInt(el.loopStart.value, 10) || 1);
    const endM = Math.min(state.score.measures, parseInt(el.loopEnd.value, 10) || state.score.measures);
    state.loop.start = Math.min(startM, endM);
    state.loop.end = Math.max(startM, endM);
    el.loopStart.value = state.loop.start;
    el.loopEnd.value = state.loop.end;
    el.loopInfo.textContent = 'plage m.' + state.loop.start + '→' + state.loop.end + ' (sur ' + state.score.measures + ')';
    if (state.loop.on) {
      cancelPlayback();
      state.idx = firstIdxInMeasure(state.voice, state.loop.start);
      state.firstTry = true;
      renderPractice();
      updateTitle();
    }
  }

  /* ---------- Tempérment : tempo ---------- */

  function setBpm(value) {
    state.bpm = Math.min(168, Math.max(40, Math.round(value / 4) * 4));
    el.bpmSlider.value = state.bpm;
    el.bpmLabel.textContent = '♩ = ' + state.bpm;
    if (state.metro) { startMetro(); }
    try { localStorage.setItem('satb-trainer-bpm', String(state.bpm)); } catch (e) { /* ignore */ }
  }

  /* ---------- Écouteurs ---------- */

  el.lib.addEventListener('change', () => {
    try {
      const opt = el.lib.selectedOptions[0];
      const url = (opt && opt.value) || el.lib.value;
      if (!url) { return; }
      loadScoreFromUrl(url, opt ? opt.textContent : 'Partition');
    } catch (e) {
      setFeedback('✘ Erreur bibliothèque : ' + e.message, 'bad');
    }
  });
  el.libReload.addEventListener('click', loadLibrary);
  el.ghBtn.addEventListener('click', openGhModal);
  el.ghClose.addEventListener('click', closeGhModal);
  el.ghModal.addEventListener('click', (e) => { if (e.target === el.ghModal) { closeGhModal(); } });
  el.ghStart.addEventListener('click', () => {
    const id = el.ghClientId.value.trim();
    if (!id) { ghShowError('Collez le Client ID de votre OAuth App.'); return; }
    try { localStorage.setItem('satb-gh-client-id', id); } catch (e) { /* ignore */ }
    ghShow('code');
    startDeviceFlow();
  });
  el.ghCopyCode.addEventListener('click', () => {
    const code = el.ghUserCode.textContent.trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(
        () => { el.ghPollStatus.textContent = 'Code copié ✔'; },
        () => { /* sélection manuelle possible */ });
    }
  });
  el.ghLogout.addEventListener('click', () => {
    ghSetToken('');
    ghShow('client');
    loadLibrary();
  });
  el.voice.addEventListener('change', () => {
    if (!state.score) { return; }
    const m = Math.min(state.score.measures, measureOfBeat(beatOf(state.voice, state.idx)));
    state.voice = el.voice.value;
    state.idx = firstIdxInMeasure(state.voice, m);
    state.firstTry = true;
    cancelPlayback();
    renderPractice();
    updateTitle();
    updateStats();
  });
  el.play.addEventListener('click', playScore);
  el.others.addEventListener('click', () => {
    state.othersAudible = !state.othersAudible;
    el.others.classList.toggle('active', state.othersAudible);
    el.others.textContent = state.othersAudible ? '🔊 Autres voix' : '🔇 Autres voix';
  });
  el.metro.addEventListener('click', () => setMetronome(!state.metronome));
  el.loopBtn.addEventListener('click', () => {
    state.loop.on = !state.loop.on;
    el.loopBtn.classList.toggle('active', state.loop.on);
    el.loopRow.classList.toggle('hidden', !state.loop.on);
    if (state.score) {
      applyLoop();
      if (!state.loop.on) { updateTitle(); }
    }
  });
  el.loopStart.addEventListener('change', applyLoop);
  el.loopEnd.addEventListener('change', applyLoop);
  el.restart.addEventListener('click', () => {
    cancelPlayback();
    if (!state.score) { return; }
    state.idx = practiceStartIdx();
    state.firstTry = true;
    renderPractice();
    updateStats();
    setFeedback('Retour au début' + (state.loop.on ? ' de la boucle (m.' + state.loop.start + ')' : '') + '.', 'info');
  });
  el.bpmDown.addEventListener('click', () => setBpm(state.bpm - 4));
  el.bpmUp.addEventListener('click', () => setBpm(state.bpm + 4));
  el.bpmSlider.addEventListener('input', () => setBpm(parseInt(el.bpmSlider.value, 10)));

  el.fileXml.addEventListener('change', onFileXml);
  el.urlLoad.addEventListener('click', onUrlLoad);
  el.url.addEventListener('keydown', (e) => { if (e.key === 'Enter') { onUrlLoad(); } });
  el.filePdf.addEventListener('change', onFilePdf);
  el.pagePrev.addEventListener('click', () => gotoPdfPage(pdfPage - 1));
  el.pageNext.addEventListener('click', () => gotoPdfPage(pdfPage + 1));

  el.editCurrent.addEventListener('click', () => {
    if (!state.score) { setFeedback('Chargez d’abord une partition à corriger.', 'bad'); return; }
    E.setScore({ key: state.score.key, lines: state.score.lines, durs: state.score.durs });
    setFeedback('Partition envoyée dans l’éditeur — corrigez puis « ▶ Lire cette partition ».', 'info');
  });

  document.addEventListener('keydown', K.handleComputerKey);

  /* ---------- Démarrage ---------- */

  const unlockAudio = () => A.unlock();
  document.addEventListener('pointerdown', unlockAudio);
  document.addEventListener('keydown', unlockAudio);
  document.addEventListener('touchstart', unlockAudio, { passive: true });

  K.setLabelEl(el.kbLabel);
  K.build(el.kb);
  K.scrollToShow(60);
  K.setPressHandler((midi) => {
    playKeyPress(midi);
    if (E.pianoCaptureActive()) {
      E.addPianoNote(midi);
      return;
    }
    handleInput(midi);
  });

  try {
    const savedBpm = parseInt(localStorage.getItem('satb-trainer-bpm'), 10);
    if (savedBpm >= 40 && savedBpm <= 168) { state.bpm = savedBpm; }
  } catch (e) { /* ignore */ }
  el.bpmSlider.value = state.bpm;
  el.bpmLabel.textContent = '♩ = ' + state.bpm;

  E.init();
  window.SatbEditor.setStartHandler((scoreData) => {
    loadScoreData(scoreData, 'Partition corrigée');
  });

  updateGhButton();
  loadLibrary();
  updateStats();
})();
