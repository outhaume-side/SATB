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

  function makeNote(Flow, sp, key, clef, duration, style) {
    const note = new Flow.StaveNote({
      keys: [T.spToVexKey(sp, key)],
      duration: duration || 'q',
      clef,
      autoStem: false,
    });
    const acc = T.spAccidental(sp, key);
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

  /* Partition SATB complète : portée en clé de sol (S+A), portée en clé de fa (T+B). */
  function renderScore(container, lines, key, opts) {
    const Flow = assertVex();
    opts = opts || {};
    const beatsPerMeasure = 4;
    const beats = lines.S.length;
    const measureCount = Math.ceil(beats / beatsPerMeasure);
    const measureWidth = 400;
    const width = 20 + measureCount * measureWidth;
    const height = 300;
    const ctx = prepare(container, width, height);

    for (let m = 0; m < measureCount; m++) {
      const x = 10 + m * measureWidth;
      const treble = new Flow.Stave(x, 15, measureWidth);
      const bass = new Flow.Stave(x, 145, measureWidth);
      if (m === 0) {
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

      const pairs = [
        ['S', 'A', treble],
        ['T', 'B', bass],
      ];

      pairs.forEach(([upper, lower, stave]) => {
        const notes = [];
        for (let i = m * beatsPerMeasure; i < Math.min((m + 1) * beatsPerMeasure, beats); i++) {
          let style = STYLES.default_;
          const isCurrentVoice = opts.highlightVoice === upper || opts.highlightVoice === lower;
          if (isCurrentVoice && opts.playedUpTo !== undefined && i < opts.playedUpTo) {
            style = STYLES.played;
          }
          if (isCurrentVoice && opts.currentIndex === i) {
            style = STYLES.current;
          }
          const n = makeNote(Flow, lines[upper][i], key, stave === treble ? 'treble' : 'bass', 'q', style);
          n.setStemDirection(stave === treble ? (upper === 'S' ? 1 : -1) : (upper === 'T' ? 1 : -1));
          notes.push(n);
        }
        const voiceObj = new Flow.Voice({ numBeats: 4, beatValue: 4 })
          .setMode(Flow.Voice.Mode.SOFT)
          .addTickables(notes);
        new Flow.Formatter().joinVoices([voiceObj]).format([voiceObj], measureWidth - 70);
        voiceObj.draw(ctx, stave);
      });
    }
  }

  window.SatbRender = { renderDecode, renderMelody, renderScore };
})();
