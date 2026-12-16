/* Rendu de partitions avec VexFlow : portée simple, portée double SA/TB. */
(function () {
  'use strict';

  const T = window.SatbTheory;

  function assertVex() {
    if (!window.Vex || !window.Vex.Flow) {
      const el = document.getElementById('vex-error');
      if (el) { el.classList.remove('hidden'); }
      throw new Error('VexFlow non chargé');
    }
    return window.Vex.Flow;
  }

  function makeNote(Flow, p, key, clef, duration, style) {
    const base = duration || 'q';
    if (p && p.rest) {
      const rest = new Flow.StaveNote({ keys: ['b/4'], duration: base + 'r' });
      if (style) { rest.setStyle(style); }
      return rest;
    }
    const sp = typeof p === 'number' ? p : p.sp;
    const acc = T.pitchAccidental(p, key);
    const note = new Flow.StaveNote({
      keys: [T.spToVexKey(sp, key)],
      duration: base,
      clef,
      autoStem: false,
    });
    if (acc) { note.addModifier(new Flow.Accidental(acc), 0); }
    if (style) { note.setStyle(style); }
    return note;
  }

  const STYLES = {
    played:   { fillStyle: '#8a8f9c', strokeStyle: '#8a8f9c' },
    current:  { fillStyle: '#1a56db', strokeStyle: '#1a56db' },
    target:   { fillStyle: '#1a56db', strokeStyle: '#1a56db' },
    default_: { fillStyle: '#111111', strokeStyle: '#111111' },
  };

  function prepare(container, width, height) {
    container.innerHTML = '';
    const renderer = new window.Vex.Flow.Renderer(container, window.Vex.Flow.Renderer.Backends.SVG);
    renderer.resize(width, height);
    return renderer.getContext();
  }

  const CLEF_OF = { S: 'treble', A: 'treble', T: 'bass', B: 'bass' };

  /* Une note seule (mode décodage). */
  function renderDecode(container, sp, key, voice) {
    const Flow = assertVex();
    const clef = CLEF_OF[voice];
    const ctx = prepare(container, 320, 170);
    const stave = new Flow.Stave(10, 20, 300);
    stave.addClef(clef).addKeySignature(key);
    stave.setContext(ctx).draw();
    const note = makeNote(Flow, sp, key, clef, 'w', STYLES.target);
    const voiceObj = new Flow.Voice({ numBeats: 4, beatValue: 4 })
      .setMode(Flow.Voice.Mode.SOFT)
      .addTickables([note]);
    new Flow.Formatter().joinVoices([voiceObj]).format([voiceObj], 240);
    voiceObj.draw(ctx, stave);
  }

  /* Une mélodie sur une portée simple, avec surlignage de progression. */
  function renderMelody(container, sps, key, voice, opts) {
    const Flow = assertVex();
    opts = opts || {};
    const clef = CLEF_OF[voice];
    const beatsPerMeasure = 4;
    const measures = [];
    for (let i = 0; i < sps.length; i += beatsPerMeasure) {
      measures.push(sps.slice(i, i + beatsPerMeasure));
    }
    const measureWidth = 380;
    const width = 20 + measures.length * measureWidth;
    const ctx = prepare(container, width, 180);

    let noteIndex = 0;
    measures.forEach((spsPart, m) => {
      const x = 10 + m * measureWidth;
      const stave = new Flow.Stave(x, 20, measureWidth);
      if (m === 0) { stave.addClef(clef).addKeySignature(key); }
      else { stave.addKeySignature(key); }
      stave.setContext(ctx).draw();

      const notes = spsPart.map((sp) => {
        let style = STYLES.default_;
        if (opts.revealAll || (opts.highlightIndex !== undefined && noteIndex === opts.highlightIndex)) {
          style = STYLES.current;
        } else if (opts.playedUpTo !== undefined && noteIndex < opts.playedUpTo) {
          style = STYLES.played;
        }
        const n = makeNote(Flow, sp, key, clef, 'q', style);
        if (voice === 'S' || voice === 'T') { n.setStemDirection(1); } else { n.setStemDirection(-1); }
        noteIndex += 1;
        return n;
      });

      const voiceObj = new Flow.Voice({ numBeats: 4, beatValue: 4 })
        .setMode(Flow.Voice.Mode.SOFT)
        .addTickables(notes);
      new Flow.Formatter().joinVoices([voiceObj]).format([voiceObj], measureWidth - 60);
      voiceObj.draw(ctx, stave);
    });
  }

  /* Partition SATB complète : portée en clé de sol (S+A), portée en clé de fa (T+B).
     Notes simples (sp) ou riches ({sp, alt}) ; durées optionnelles en temps (opts.durs).
     Retourne la géométrie des portées { treble, bass } : { topY, spacing }. */
  function renderScore(container, lines, key, opts) {
    const Flow = assertVex();
    opts = opts || {};

    const DUR_VEX = { 4: 'w', 3: 'hd', 2: 'h', 1.5: 'qd', 1: 'q', 0.75: '8d', 0.5: '8', 0.25: '16' };

    function chunkByMeasure(arr, durs, starts) {
      const measures = [[]];
      let t = 0;
      for (let i = 0; i < arr.length; i++) {
        const d = (durs && durs[i]) || 1;
        let m;
        if (starts && starts.length) {
          m = 0;
          while (m + 1 < starts.length && t >= starts[m + 1]) { m += 1; }
        } else {
          m = Math.floor(t / 4);
        }
        while (measures.length <= m) { measures.push([]); }
        measures[m].push({ p: arr[i], dur: d });
        t += d;
      }
      return measures;
    }

    const chunks = {};
    T.VOICES.forEach((v) => { chunks[v] = chunkByMeasure(lines[v], opts.durs && opts.durs[v], opts.measureStarts); });
    const measureCount = Math.max(1, ...T.VOICES.map((v) => chunks[v].length));
    const measureWidth = 400;
    const windowFrom = opts.measureWindow ? Math.max(0, Math.min(opts.measureWindow.from, measureCount - 1)) : 0;
    const windowTo = opts.measureWindow ? Math.min(measureCount, Math.max(windowFrom + 1, opts.measureWindow.to)) : measureCount;
    const width = 20 + (windowTo - windowFrom) * measureWidth;
    const height = 300;
    const ctx = prepare(container, width, height);
    let geometry = null;

    for (let m = windowFrom; m < windowTo; m++) {
      const x = 10 + (m - windowFrom) * measureWidth;
      const treble = new Flow.Stave(x, 15, measureWidth);
      const bass = new Flow.Stave(x, 145, measureWidth);
      if (m === windowFrom) {
        treble.addClef('treble').addKeySignature(key);
        bass.addClef('bass').addKeySignature(key);
        new Flow.StaveConnector(treble, bass).setType(Flow.StaveConnector.type.BRACKET).setContext(ctx).draw();
        new Flow.StaveConnector(treble, bass).setType(Flow.StaveConnector.type.SINGLE_LEFT).setContext(ctx).draw();
      } else {
        treble.addKeySignature(key);
        bass.addKeySignature(key);
      }
      treble.setContext(ctx).draw();
      bass.setContext(ctx).draw();
      if (m === windowFrom) {
        geometry = {
          treble: { topY: treble.getYForLine(0), spacing: treble.getSpacingBetweenLines() },
          bass: { topY: bass.getYForLine(0), spacing: bass.getSpacingBetweenLines() },
        };
      }

      const pairs = [
        ['S', 'A', treble],
        ['T', 'B', bass],
      ];

      pairs.forEach(([upper, lower, stave]) => {
        const clef = stave === treble ? 'treble' : 'bass';
        [[upper, 1], [lower, -1]].forEach(([v, stemDir]) => {
          const isCurrentVoice = opts.highlightVoice === v;
          const items = chunks[v][m] || [];
          if (!items.length) { return; }
          const offset = chunks[v].slice(0, m).reduce((sum, chunk) => sum + chunk.length, 0);
          const notes = items.map((it, local) => {
            const i = offset + local;
            let style = STYLES.default_;
            if (isCurrentVoice && opts.playedUpTo !== undefined && i < opts.playedUpTo) {
              style = STYLES.played;
            }
            if (isCurrentVoice && opts.currentIndex === i) {
              style = STYLES.current;
            }
            const n = makeNote(Flow, it.p, key, clef, DUR_VEX[it.dur] || (it.dur >= 4 ? 'w' : 'q'), style);
            if (!it.p.rest) { n.setStemDirection(stemDir); }
            return n;
          });
          const voiceObj = new Flow.Voice({ numBeats: 4, beatValue: 4 })
            .setMode(Flow.Voice.Mode.SOFT)
            .addTickables(notes);
          new Flow.Formatter().joinVoices([voiceObj]).format([voiceObj], measureWidth - 70);
          voiceObj.draw(ctx, stave);
        });
      });
    }
    return geometry;
  }

  window.SatbRender = { renderDecode, renderMelody, renderScore };
})();
