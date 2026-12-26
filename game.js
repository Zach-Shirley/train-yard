// Train Yard: game screen. Rules and solver live in solver.js; levels in levels.js.
(function () {
  const { legal, apply, solve } = window.TrainYard;
  const LEVELS = window.TRAIN_YARD_LEVELS;
  const KEY = 'train-yard:v1';
  const COLORS = { R: ['#e0584a', '●'], B: ['#4f8fe0', '■'], G: ['#56b870', '▲'], Y: ['#f0c34a', '◆'], P: ['#a56ad8', '★'], O: ['#ef8a3a', '✚'] };
  const NAMES = { R: 'red', B: 'blue', G: 'green', Y: 'yellow', P: 'purple', O: 'orange' };
  const $ = (id) => document.getElementById(id);

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const store = Object.assign({ level: 0, best: {}, muted: false, plays: {} }, load());
  // Older saves kept one level in progress, in `play`; now each level keeps its own.
  if (store.play) store.plays[store.play.level] = { state: store.play.state, history: store.play.history };
  delete store.play;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private mode: progress won't persist */ } };

  let lv, state, history, sel = null, won = false, winTimer = 0;

  // Sound: tiny synthesized effects, nothing to download.
  let ac = null;
  function blip(freqs, dur, type, gain) {
    if (store.muted) return;
    try {
      ac = ac || new AudioContext();
      freqs.forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * dur;
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.6);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur * 2);
      });
    } catch { /* no audio */ }
  }
  const sfxMove = () => blip([140, 95], 0.05, 'square', 0.04);
  const sfxWin = () => blip([523, 659, 784, 1046], 0.11, 'triangle', 0.06);
  const sfxNo = () => blip([110], 0.08, 'sawtooth', 0.03);

  const starsFor = (moves, par) => (moves <= par ? 3 : moves <= par + 2 ? 2 : 1);
  const starText = (n) => '★'.repeat(n) + `<span class="off">${'★'.repeat(3 - n)}</span>`;
  const place = (i) => (i === 0 ? 'Departure' : 'Siding ' + i);

  function carEl(c, extra) {
    const [col, sym] = COLORS[c];
    const b = document.createElement('button');
    b.className = 'car ' + (extra || '');
    b.style.setProperty('--c', col);
    b.textContent = sym;
    b.setAttribute('aria-label', NAMES[c] + ' car');
    return b;
  }

  function start(i, resume) {
    clearTimeout(winTimer); $('winModal').hidden = true;
    store.level = i;
    lv = LEVELS[i];
    const saved = resume ? store.plays[i] : null;
    state = saved ? saved.state.slice() : lv.start.slice();
    history = saved ? saved.history.map((s) => s.slice()) : [];
    sel = null; won = false;
    $('levelName').textContent = `Level ${i + 1} of ${LEVELS.length}`;
    $('par').textContent = lv.par;
    $('haul').textContent = lv.haul;
    tip();
    render();
    persist();
  }
  function persist() {
    if (history.length) store.plays[store.level] = { state, history };
    else delete store.plays[store.level];
    save();
  }

  function tip(text, warn) {
    const t = $('tip');
    t.className = 'tip' + (warn ? ' warn' : '');
    t.textContent = text || (sel
      ? `Coupled ${sel.k} car${sel.k > 1 ? 's' : ''}. Tap a green siding to shunt them, or tap them again to let go.`
      : store.level === 0 && !history.length
        ? 'Tap a car to couple it and everything between it and the open end, then tap another siding to shunt them there.'
        : 'Make the departure track match the requested train.');
  }

  function render(arrive) {
    // Requested train, ticking off cars already in place from the buffer stop.
    const tgt = $('target'); tgt.innerHTML = '';
    let okRun = true;
    [...lv.target].forEach((c, i) => {
      okRun = okRun && state[0][i] === c;
      const b = carEl(c, okRun ? 'ok' : '');
      b.tabIndex = -1;
      tgt.appendChild(b);
    });
    $('moves').textContent = history.length;
    $('liveStars').innerHTML = starText(starsFor(Math.max(history.length, lv.par), lv.par));
    const yard = $('yard'); yard.innerHTML = '';
    state.forEach((cars, si) => {
      const row = document.createElement('div');
      const canDest = sel && sel.from !== si && legal(state, lv, [sel.from, si, sel.k]);
      row.className = 'siding' + (si === 0 ? ' departure' : '') + (sel && sel.from === si ? ' source' : '') + (canDest ? ' dest' : '') + (sel && !canDest && sel.from !== si ? ' full' : '');
      row.innerHTML = `<span class="stop"></span><span class="name">${place(si)}</span><span class="lamp"></span>`;
      [...cars].forEach((c, ci) => {
        const inSel = sel && sel.from === si && ci >= cars.length - sel.k;
        const fresh = arrive && arrive.to === si && ci >= cars.length - arrive.k;
        const b = carEl(c, (inSel ? 'sel' : '') + (fresh ? ' arrive' : ''));
        b.addEventListener('click', (e) => { e.stopPropagation(); tapCar(si, ci); });
        row.appendChild(b);
      });
      for (let k = cars.length; k < lv.cap[si]; k++) { const s = document.createElement('span'); s.className = 'slot'; row.appendChild(s); }
      row.addEventListener('click', () => tapSiding(si));
      yard.appendChild(row);
    });
    $('undoBtn').disabled = !history.length;
    $('resetBtn').disabled = !history.length;
  }

  function tapCar(si, ci) {
    if (won) return;
    if (sel && sel.from !== si) return tapSiding(si);
    const len = state[si].length;
    let k = len - ci;
    if (sel && sel.from === si && sel.k === Math.min(k, lv.haul)) { sel = null; tip(); return render(); }
    let warned = false;
    if (k > lv.haul) { k = lv.haul; warned = true; }
    sel = { from: si, k };
    if (warned) tip(`The engine hauls ${lv.haul} at most, so it coupled the ${lv.haul} nearest the open end.`, true);
    else tip();
    render();
  }

  function tapSiding(si) {
    if (won) return;
    // Tapping a siding with nothing selected couples its open-end car.
    if (!sel) { if (state[si].length) tapCar(si, state[si].length - 1); return; }
    if (sel.from === si) { sel = null; tip(); return render(); }
    const m = [sel.from, si, sel.k];
    if (!legal(state, lv, m)) {
      sfxNo();
      const row = $('yard').children[si];
      row.classList.add('shake');
      setTimeout(() => row.classList.remove('shake'), 300);
      return tip(`No room there: ${place(si)} holds ${lv.cap[si]} cars.`, true);
    }
    history.push(state.slice());
    state = apply(state, m);
    sel = null;
    sfxMove();
    tip();
    render({ to: si, k: m[2] });
    persist();
    if (state[0] === lv.target) win();
  }

  function win() {
    won = true;
    const n = history.length, stars = starsFor(n, lv.par);
    const prev = store.best[store.level];
    if (prev === undefined || n < prev) store.best[store.level] = n;
    delete store.plays[store.level]; save();
    winTimer = setTimeout(() => {
      sfxWin();
      $('winStars').innerHTML = starText(stars);
      $('winTitle').textContent = stars === 3 ? 'Perfect shunting!' : 'Train made up!';
      $('winText').textContent = n <= lv.par
        ? `${n} moves: exactly par. Nobody can do it in fewer.`
        : `${n} moves. Par is ${lv.par}${stars === 2 ? ', so close.' : '. There is a shorter way.'}`;
      const last = store.level >= LEVELS.length - 1;
      $('nextBtn').textContent = last ? 'All levels' : 'Next level';
      $('winModal').hidden = false;
      $('nextBtn').focus();
    }, 350);
  }

  function undo() { if (!history.length || won) return; state = history.pop(); sel = null; tip(); render(); persist(); }
  function reset() { if (!history.length || won) return; start(store.level, false); }
  function hint() {
    if (won) return;
    const r = solve({ ...lv, start: state }, 300000);
    if (!r) return tip('No quick hint from here: try undoing a few moves.', true);
    const [a, b, k] = r.path[0];
    sel = { from: a, k };
    render();
    tip(`Hint: move ${k} car${k > 1 ? 's' : ''} from ${place(a)} to ${place(b)}. ${r.par} move${r.par > 1 ? 's' : ''} left from here at best.`);
  }

  function menu() {
    const g = $('levelGrid'); g.innerHTML = '';
    LEVELS.forEach((l, i) => {
      const b = document.createElement('button');
      const best = store.best[i];
      // Levels unlock one at a time; solved levels stay open for replays.
      const open = i === 0 || store.best[i - 1] !== undefined || best !== undefined;
      b.className = 'cell' + (i === store.level ? ' current' : '');
      b.disabled = !open;
      b.innerHTML = `<b>${i + 1}</b><span>${best === undefined ? (open ? 'par ' + l.par : '🔒') : starText(starsFor(best, l.par))}</span>`;
      b.addEventListener('click', () => { $('menuModal').hidden = true; start(i, true); });
      g.appendChild(b);
    });
    $('menuModal').hidden = false;
  }

  $('undoBtn').onclick = undo;
  $('resetBtn').onclick = reset;
  $('hintBtn').onclick = hint;
  $('menuBtn').onclick = menu;
  $('closeMenu').onclick = () => ($('menuModal').hidden = true);
  $('replayBtn').onclick = () => { $('winModal').hidden = true; start(store.level, false); };
  $('nextBtn').onclick = () => {
    $('winModal').hidden = true;
    if (store.level >= LEVELS.length - 1) menu();
    else start(store.level + 1, true);
  };
  const muteLabel = () => { $('muteBtn').textContent = store.muted ? '🔇' : '🔊'; $('muteBtn').setAttribute('aria-label', store.muted ? 'Unmute' : 'Mute'); };
  $('muteBtn').onclick = () => { store.muted = !store.muted; save(); muteLabel(); };
  document.addEventListener('keydown', (e) => {
    if (!$('winModal').hidden || !$('menuModal').hidden) { if (e.key === 'Escape') $('menuModal').hidden = true; return; }
    const k = e.key.toLowerCase();
    // Leave browser shortcuts such as Ctrl+R alone; Ctrl+Z still undoes.
    if (e.altKey || ((e.ctrlKey || e.metaKey) && k !== 'z')) return;
    if (k === 'z') undo(); else if (k === 'r') reset(); else if (k === 'h') hint(); else if (k === 'escape') { sel = null; tip(); render(); }
  });
  muteLabel();
  start(Math.min(store.level || 0, LEVELS.length - 1), true);
})();
