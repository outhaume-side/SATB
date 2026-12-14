/*
 * Éditeur de partition : saisie au clic sur les portées, import MusicXML,
 * référence PDF/image affichée à côté, puis export vers le mode entraînement.
 */
(function () {
  'use strict';

  const T = window.SatbTheory;
  const R = window.SatbRender;

  const PDFJS_VERSION = '3.11.174';
  const DURATIONS = [
    { beats: 0.5, label: 'Croche' },
    { beats: 1, label: 'Noire' },
    { beats: 2, label: 'Blanche' },
    { beats: 4, label: 'Ronde' },
  ];
  /* Haut de portée : clé de sol ligne 0 = F5 (sp 38), clé de fa ligne 0 = A3 (sp 26). */
  const TOP_LINE_SP = { treble: 38, bass: 26 };

  const state = {
    key: 'C',
    voice: 'S',
    dur: 1,
    acc: 'auto',
    erase: false,
    zoom: 1,
    pianoInput: false,
    lines: { S: [], A: [], T: [], B: [] },
    durs: { S: [], A: [], T: [], B: [] },
    pdfDoc: null,
    page: 1,
    pages: 0,
    geometry: null,
    started: false,
  };

  let els = {};
  let startHandler = null;

  function init() {
    els = {
      panel: document.getElementById('editor-panel'),
      toggle: document.getElementById('btn-editor'),
      voice: document.getElementById('ed-voice'),
      dur: document.getElementById('ed-dur'),
      acc: document.getElementById('ed-acc'),
      key: document.getElementById('ed-key'),
      zoom: document.getElementById('ed-zoom'),
      erase: document.getElementById('ed-erase'),
      piano: document.getElementById('ed-piano'),
      undo: document.getElementById('ed-undo'),
      clearVoice: document.getElementById('ed-clear-voice'),
      clearAll: document.getElementById('ed-clear-all'),
      practice: document.getElementById('ed-practice'),
      filePdf: document.getElementById('ed-file-pdf'),
      fileXml: document.getElementById('ed-file-xml'),
      url: document.getElementById('ed-url'),
      urlLoad: document.getElementById('ed-url-load'),
      pagePrev: document.getElementById('ed-page-prev'),
      pageNext: document.getElementById('ed-page-next'),
      pageLabel: document.getElementById('ed-page-label'),
      viewer: document.getElementById('reference-viewer'),
      canvas: document.getElementById('pdf-canvas'),
      img: document.getElementById('ref-img'),
      score: document.getElementById('editor-score'),
    };

    DURATIONS.forEach((d) => {
      const opt = document.createElement('option');
      opt.value = d.beats;
      opt.textContent = d.label;
      if (d.beats === 1) { opt.selected = true; }
      els.dur.appendChild(opt);
    });
    Object.entries(T.KEY_LABELS).forEach(([k, label]) => {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = label;
      if (k === 'C') { opt.selected = true; }
      els.key.appendChild(opt);
    });

    els.toggle.addEventListener('click', () => {
      els.panel.classList.toggle('hidden');
      if (!els.panel.classList.contains('hidden')) { render(); }
    });
    els.voice.addEventListener('change', () => { state.voice = els.voice.value; render(); });
    els.dur.addEventListener('change', () => { state.dur = parseFloat(els.dur.value); });
    els.acc.addEventListener('change', () => { state.acc = els.acc.value; });
    els.key.addEventListener('change', () => { state.key = els.key.value; render(); });
    els.zoom.addEventListener('change', () => { state.zoom = parseFloat(els.zoom.value); render(); });
    els.erase.addEventListener('click', () => {
      state.erase = !state.erase;
      els.erase.classList.toggle('active', state.erase);
    });
    els.piano.addEventListener('click', () => {
      state.pianoInput = !state.pianoInput;
      els.piano.classList.toggle('active', state.pianoInput);
    });
    els.undo.addEventListener('click', undo);
    els.clearVoice.addEventListener('click', () => { clearVoice(state.voice); });
    els.clearAll.addEventListener('click', clearAll);
    els.practice.addEventListener('click', startPractice);
    els.filePdf.addEventListener('change', onFilePdf);
    els.fileXml.addEventListener('change', onFileXml);
    els.urlLoad.addEventListener('click', onUrlLoad);
    els.url.addEventListener('keydown', (e) => { if (e.key === 'Enter') { onUrlLoad(); } });
    els.pagePrev.addEventListener('click', () => gotoPage(state.page - 1));
    els.pageNext.addEventListener('click', () => gotoPage(state.page + 1));

    els.score.addEventListener('pointerdown', onStaffClick);
    state.started = true;
    render();
  }

  /* ---------- Saisie au clavier pianoforte ---------- */

  const FLAT_KEYS = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'];
  const STEP_SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  /* Convertit une touche du piano (MIDI) en note {sp, alt} avec l'orthographe
     adaptée à la tonalité (dièses sur les tonalités dièse, bémols sinon). */
  function midiToPitch(midi) {
    const octave = Math.floor(midi / 12) - 1;
    const preferFlat = FLAT_KEYS.includes(state.key);
    let best = null;
    for (let si = 0; si < 7; si++) {
      const step = T.STEPS[si];
      const natural = (octave + 1) * 12 + STEP_SEMI[step];
      const alter = midi - natural;
      if (alter < -2 || alter > 2) { continue; }
      const keyAlter = T.KEYS[state.key][step] || 0;
      let score = alter === keyAlter ? 0 : Math.abs(alter) + 1;
      if (alter !== 0 && ((alter < 0) === preferFlat)) { score -= 0.5; }
      if (!best || score < best.score) {
        best = { score, sp: octave * 7 + si, alt: alter === keyAlter ? null : alter };
      }
    }
    return best;
  }

  function pianoCaptureActive() {
    return state.pianoInput && !els.panel.classList.contains('hidden');
  }

  function addPianoNote(midi) {
    const pitch = midiToPitch(midi);
    if (!pitch) { return; }
    if (state.erase) { eraseNear(pitch.sp); return; }
    state.lines[state.voice].push({ sp: pitch.sp, alt: pitch.alt });
    state.durs[state.voice].push(state.dur);
    render();
  }

  /* ---------- Saisie ---------- */

  function onStaffClick(e) {
    if (!state.geometry) { return; }
    const svg = els.score.querySelector('svg');
    if (!svg || e.target.closest('svg') !== svg) { return; }
    const rect = svg.getBoundingClientRect();
    const viewBox = svg.viewBox && svg.viewBox.baseVal ? svg.viewBox.baseVal.height : 0;
    const scale = viewBox ? viewBox / rect.height : 1;
    const y = (e.clientY - rect.top) * scale;
    const g = state.geometry;
    const staff = y < (g.treble.topY + g.bass.topY) / 2 ? 'treble' : 'bass';
    if ((staff === 'treble') !== (state.voice === 'S' || state.voice === 'A')) {
      setVoice(staff === 'treble' ? 'S' : 'T');
    }
    const ref = g[staff];
    const steps = Math.round((y - ref.topY) / (ref.spacing / 2));
    if (steps < -8 || steps > 14) { return; }
    const sp = TOP_LINE_SP[staff] - steps;

    if (state.erase) { eraseNear(sp); return; }

    let alt = null;
    if (state.acc === 'sharp') { alt = (T.KEYS[state.key][T.STEPS[((sp % 7) + 7) % 7]] || 0) + 1; }
    else if (state.acc === 'flat') { alt = (T.KEYS[state.key][T.STEPS[((sp % 7) + 7) % 7]] || 0) - 1; }
    else if (state.acc === 'natural') { alt = 0; }

    state.lines[state.voice].push({ sp, alt });
    state.durs[state.voice].push(state.dur);
    render();
  }

  /* Supprime, dans la voix choisie, la note la plus proche de la position touchée (±1 degré). */
  function eraseNear(sp) {
    const line = state.lines[state.voice];
    let bestIdx = -1;
    let bestDist = Infinity;
    line.forEach((n, i) => {
      const d = Math.abs(n.sp - sp);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    });
    if (bestIdx >= 0 && bestDist <= 1) {
      line.splice(bestIdx, 1);
      state.durs[state.voice].splice(bestIdx, 1);
    }
    render();
  }

  function setVoice(v) {
    state.voice = v;
    els.voice.value = v;
  }

  function undo() {
    state.lines[state.voice].pop();
    state.durs[state.voice].pop();
    render();
  }

  function clearVoice(v) {
    state.lines[v] = [];
    state.durs[v] = [];
    render();
  }

  function clearAll() {
    T.VOICES.forEach((v) => { state.lines[v] = []; state.durs[v] = []; });
    render();
  }

  function totalBeats(v) {
    return state.durs[v].reduce((s, d) => s + d, 0);
  }

  /* ---------- Export vers l'entraînement ---------- */

  function exportScore() {
    const lines = {};
    const durs = {};
    T.VOICES.forEach((v) => {
      lines[v] = state.lines[v].map((n) => (n.rest ? { rest: true, dur: n.dur } : { sp: n.sp, alt: n.alt }));
      durs[v] = state.durs[v].slice();
    });
    return { key: state.key, lines, durs };
  }

  function startPractice() {
    const filled = T.VOICES.filter((v) => state.lines[v].length > 0);
    if (!filled.length) {
      alert('Saisissez au moins quelques notes avant de lancer l’entraînement.');
      return;
    }
    if (startHandler) { startHandler(exportScore()); }
  }

  /* ---------- Référence PDF / image ---------- */

  async function onFilePdf(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) { return; }
    if (file.type.startsWith('image/')) {
      showImage(file);
      return;
    }
    if (!window.pdfjsLib) {
      alert('Le lecteur PDF (PDF.js) n’a pas pu être chargé — vérifiez la connexion internet.');
      return;
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + PDFJS_VERSION + '/build/pdf.worker.min.js';
    const buf = await file.arrayBuffer();
    state.pdfDoc = await window.pdfjsLib.getDocument({ data: buf }).promise;
    state.page = 1;
    state.pages = state.pdfDoc.numPages;
    els.viewer.classList.remove('hidden');
    els.canvas.classList.remove('hidden');
    els.img.classList.add('hidden');
    updatePageNav();
    renderPdfPage();
  }

  function showImage(file) {
    const reader = new FileReader();
    reader.onload = () => {
      els.viewer.classList.remove('hidden');
      els.img.src = reader.result;
      els.img.classList.remove('hidden');
      els.canvas.classList.add('hidden');
      updatePageNav();
    };
    reader.readAsDataURL(file);
  }

  async function renderPdfPage() {
    if (!state.pdfDoc) { return; }
    const page = await state.pdfDoc.getPage(state.page);
    const viewport = page.getViewport({ scale: 1.6 });
    const canvas = els.canvas;
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    updatePageNav();
  }

  function gotoPage(p) {
    if (!state.pdfDoc) { return; }
    state.page = Math.min(state.pages, Math.max(1, p));
    renderPdfPage();
  }

  function updatePageNav() {
    const hasPdf = !!state.pdfDoc;
    els.pagePrev.style.display = hasPdf ? '' : 'none';
    els.pageNext.style.display = hasPdf ? '' : 'none';
    els.pageLabel.style.display = hasPdf ? '' : 'none';
    if (hasPdf) { els.pageLabel.textContent = 'Page ' + state.page + ' / ' + state.pages; }
  }

  /* ---------- Import MusicXML ---------- */

  async function onFileXml(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) { return; }
    const text = await file.text();
    try {
      importMusicXml(text);
    } catch (err) {
      alert('Impossible de lire ce fichier MusicXML : ' + err.message);
    }
  }

  const KEY_FROM_FIFTHS = {
    0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#',
    '-1': 'F', '-2': 'Bb', '-3': 'Eb', '-4': 'Ab', '-5': 'Db', '-6': 'Gb', '-7': 'Cb',
  };

  function matchVoiceByPartName(name) {
    const n = (name || '').toLowerCase();
    if (/sop|supran/.test(n)) { return 'S'; }
    if (/alt|contral/.test(n)) { return 'A'; }
    if (/ten/.test(n)) { return 'T'; }
    if (/bas|bass/.test(n)) { return 'B'; }
    return null;
  }

  function importMusicXml(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) { throw new Error('XML invalide'); }
    const parts = Array.from(doc.querySelectorAll('part'));
    if (!parts.length) { throw new Error('aucune partie trouvée'); }

    /* Noms des parties depuis le part-list (id → nom). */
    const partNames = {};
    doc.querySelectorAll('score-part').forEach((sp) => {
      partNames[sp.getAttribute('id')] = (sp.querySelector('part-name') || {}).textContent || '';
    });

    /* Un flux par (partie, voix) : notes ET silences, temps propre, accords ignorés. */
    const streams = new Map();
    let fifths = null;

    parts.forEach((part, partIdx) => {
      let divisions = 1;
      Array.from(part.children).forEach((measure) => {
        Array.from(measure.children).forEach((node) => {
          if (node.tagName === 'attributes') {
            const d = node.querySelector('divisions');
            if (d) { divisions = parseInt(d.textContent, 10) || divisions; }
            const f = node.querySelector('key > fifths');
            if (f !== null && fifths === null) { fifths = parseInt(f.textContent, 10) || 0; }
            return;
          }
          if (node.tagName !== 'note') { return; }
          if (node.querySelector('grace')) { return; }
          const isRest = !!node.querySelector('rest');
          const isChord = !!node.querySelector('chord');
          const durEl = node.querySelector('duration');
          const durBeats = durEl ? Math.max(0.25, Math.round((parseInt(durEl.textContent, 10) / divisions) * 8) / 8) : 1;
          const voice = node.querySelector('voice') ? node.querySelector('voice').textContent : '1';
          const id = partIdx + ':' + voice;
          if (!streams.has(id)) { streams.set(id, []); }
          const stream = streams.get(id);

          /* Liaison : une note « tie stop » prolonge la note précédente de même hauteur. */
          const tieStop = node.querySelector('tie[type="stop"], tied[type="stop"]');
          if (tieStop && !isRest && !isChord && stream.length) {
            const last = stream[stream.length - 1];
            const pitch = node.querySelector('pitch');
            if (pitch && !last.rest) {
              const step = ((pitch.querySelector('step') || {}).textContent || '').toUpperCase();
              const octave = parseInt((pitch.querySelector('octave') || {}).textContent || '4', 10);
              if (last.sp === octave * 7 + T.STEPS.indexOf(step)) {
                last.dur = Math.round((last.dur + durBeats) * 8) / 8;
                return;
              }
            }
          }

          if (isChord) { return; }
          if (isRest) {
            stream.push({ rest: true, dur: durBeats });
            return;
          }
          const pitch = node.querySelector('pitch');
          if (!pitch) { return; }
          const step = ((pitch.querySelector('step') || {}).textContent || '').toUpperCase();
          const octave = parseInt((pitch.querySelector('octave') || {}).textContent || '4', 10);
          const alterNode = pitch.querySelector('alter');
          const alter = alterNode ? parseFloat(alterNode.textContent) : 0;
          const stepIdx = T.STEPS.indexOf(step);
          if (stepIdx < 0) { return; }
          const sp = octave * 7 + stepIdx;
          const keyName = fifths !== null ? KEY_FROM_FIFTHS[fifths] : state.key;
          const keyAlter = T.KEYS[keyName] ? (T.KEYS[keyName][step] || 0) : 0;
          const alt = alterNode && alter !== keyAlter ? alter : null;
          stream.push({ sp, alt, dur: durBeats });
        });
      });
    });

    /* Groupement des flux par partie. */
    const byPart = new Map();
    streams.forEach((notes, id) => {
      const partIdx = parseInt(id.split(':')[0], 10);
      if (!byPart.has(partIdx)) { byPart.set(partIdx, []); }
      byPart.get(partIdx).push(notes);
    });
    byPart.forEach((list) => list.sort((a, b) => avgPitch(b) - avgPitch(a)));

    /* S → A → T → B : d'abord par nom de partie, sinon par ordre/hauteur. */
    const assigned = { S: [], A: [], T: [], B: [] };
    const usedParts = new Set();
    parts.forEach((part, idx) => {
      const v = matchVoiceByPartName(partNames[part.getAttribute('id')]);
      if (v && !assigned[v].length) {
        assigned[v] = byPart.get(idx) ? byPart.get(idx)[0] : [];
        usedParts.add(idx);
      }
    });
    const remaining = Array.from(byPart.keys()).filter((i) => !usedParts.has(i)).sort((a, b) => a - b);
    remaining.forEach((idx) => {
      const list = byPart.get(idx);
      ['S', 'A', 'T', 'B'].some((v) => {
        if (!assigned[v].length) { assigned[v] = list[0] || []; return true; }
        return false;
      });
    });

    if (!T.VOICES.some((v) => assigned[v].length)) {
      throw new Error('aucune note de hauteur trouvée');
    }

    clearAll();
    T.VOICES.forEach((v) => {
      state.lines[v] = assigned[v].map((n) => (n.rest ? { rest: true, dur: n.dur } : { sp: n.sp, alt: n.alt }));
      state.durs[v] = assigned[v].map((n) => n.dur);
    });
    const keyFromFifths = fifths !== null ? KEY_FROM_FIFTHS[fifths] : null;
    if (keyFromFifths) {
      state.key = keyFromFifths;
      els.key.value = keyFromFifths;
    }
    els.panel.classList.remove('hidden');
    render();
  }

  async function onUrlLoad() {
    const url = els.url.value.trim();
    if (!url) { return; }
    try {
      const res = await fetch(url);
      if (!res.ok) { throw new Error('HTTP ' + res.status); }
      const text = await res.text();
      importMusicXml(text);
    } catch (err) {
      alert('Chargement impossible : ' + err.message +
        '\n( utilisez l’URL brute : https://raw.githubusercontent.com/… )');
    }
  }

  function avgPitch(notes) {
    if (!notes.length) { return -Infinity; }
    return notes.reduce((s, n) => s + n.sp, 0) / notes.length;
  }

  /* ---------- Rendu ---------- */

  function render() {
    if (!state.started) { return; }
    state.geometry = R.renderScore(els.score, state.lines, state.key, {
      durs: state.durs,
      highlightVoice: state.voice,
      currentIndex: Math.max(0, state.lines[state.voice].length - 1),
      playedUpTo: Math.max(0, state.lines[state.voice].length - 1),
    });
    if (state.zoom !== 1) {
      const svg = els.score.querySelector('svg');
      if (svg) {
        const w = parseFloat(svg.getAttribute('width'));
        const h = parseFloat(svg.getAttribute('height'));
        svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        svg.setAttribute('width', Math.round(w * state.zoom));
        svg.setAttribute('height', Math.round(h * state.zoom));
      }
    }
  }

  window.SatbEditor = {
    init,
    exportScore,
    pianoCaptureActive,
    addPianoNote,
    setStartHandler(fn) { startHandler = fn; },
  };
})();
