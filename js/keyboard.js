/* Clavier pianoforte interactif : souris, tactile et touches du clavier d'ordinateur. */
(function () {
  'use strict';

  const MIN_MIDI = 36;  /* C2 */
  const MAX_MIDI = 84;  /* C6 */
  const WHITE_WIDTH = 34;
  const BLACK_PC = [1, 3, 6, 8, 10];
  const PC_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

  /* Touches de l'ordinateur : 17 demi-tons à partir de l'octave de base. */
  const COMPUTER_KEYS = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k', 'o', 'l', 'p', ';'];
  let baseMidi = 60; /* C4 */
  const keyEls = {};
  let onPress = null;
  let labelEl = null;

  function isBlack(midi) { return BLACK_PC.includes(midi % 12); }
  function noteName(midi) { return PC_NAMES[midi % 12] + (Math.floor(midi / 12) - 1); }

  function build(container) {
    container.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'kb-inner';
    container.appendChild(inner);

    let whiteIndex = 0;
    const blackKeys = [];
    for (let midi = MIN_MIDI; midi <= MAX_MIDI; midi++) {
      if (!isBlack(midi)) {
        const el = document.createElement('div');
        el.className = 'white-key';
        el.style.left = (whiteIndex * WHITE_WIDTH) + 'px';
        el.style.width = WHITE_WIDTH + 'px';
        el.dataset.midi = midi;
        attachEvents(el, midi);
        const label = document.createElement('span');
        label.className = 'key-label';
        if (midi % 12 === 0) { label.textContent = noteName(midi); }
        el.appendChild(label);
        inner.appendChild(el);
        keyEls[midi] = el;
        whiteIndex += 1;
      } else {
        blackKeys.push([midi, whiteIndex]);
      }
    }
    blackKeys.forEach(([midi, wi]) => {
      const el = document.createElement('div');
      el.className = 'black-key';
      el.style.left = (wi * WHITE_WIDTH - 12) + 'px';
      el.style.width = '22px';
      el.dataset.midi = midi;
      attachEvents(el, midi);
      const label = document.createElement('span');
      label.className = 'key-label';
      label.textContent = '';
      el.appendChild(label);
      inner.appendChild(el);
      keyEls[midi] = el;
    });

    inner.style.width = (whiteIndex * WHITE_WIDTH) + 'px';
    refreshComputerLabels();
  }

  function attachEvents(el, midi) {
    const down = (e) => {
      e.preventDefault();
      press(midi);
    };
    if (window.PointerEvent) {
      el.addEventListener('pointerdown', down);
    } else {
      el.addEventListener('touchstart', down, { passive: false });
      el.addEventListener('mousedown', down);
    }
  }

  function press(midi) {
    if (onPress) { onPress(midi); }
  }

  function refreshComputerLabels() {
    const map = {};
    COMPUTER_KEYS.forEach((k, i) => { map[baseMidi + i] = k.toUpperCase(); });
    Object.entries(keyEls).forEach(([midiStr, el]) => {
      const label = el.querySelector('.key-label');
      const midi = Number(midiStr);
      if (el.classList.contains('white-key')) {
        label.textContent = map[midi] || (midi % 12 === 0 ? noteName(midi) : '');
      } else {
        label.textContent = map[midi] || '';
      }
    });
    if (labelEl) {
      labelEl.textContent = 'Clavier : ' + noteName(baseMidi) + ' → ' + noteName(baseMidi + 16);
    }
  }

  function scrollToShow(midi) {
    const el = keyEls[midi];
    if (el && el.offsetParent) {
      el.offsetParent.scrollLeft = Math.max(0, el.offsetLeft - 20);
    }
  }

  function shiftOctave(delta) {
    const next = baseMidi + delta * 12;
    if (next < MIN_MIDI || next + 16 > MAX_MIDI) { return; }
    baseMidi = next;
    refreshComputerLabels();
    scrollToShow(baseMidi);
  }

  function flash(midi, className) {
    const el = keyEls[midi];
    if (!el) { return; }
    el.classList.add(className);
    setTimeout(() => { el.classList.remove(className); }, 850);
  }

  function setPressed(midi, on) {
    const el = keyEls[midi];
    if (!el) { return; }
    el.classList.toggle('pressed', on);
  }

  function handleComputerKey(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) { return; }
    const k = e.key.toLowerCase();
    const idx = COMPUTER_KEYS.indexOf(k);
    if (idx === -1) { return; }
    const midi = baseMidi + idx;
    if (midi < MIN_MIDI || midi > MAX_MIDI) { return; }
    const el = keyEls[midi];
    if (el) {
      el.classList.add('pressed');
      setTimeout(() => { el.classList.remove('pressed'); }, 140);
    }
    press(midi);
  }

  window.SatbKeyboard = {
    build,
    setPressHandler(fn) { onPress = fn; },
    handleComputerKey,
    flash,
    setPressed,
    shiftOctave,
    scrollToShow,
    noteName,
    setLabelEl(el) { labelEl = el; },
  };
})();
