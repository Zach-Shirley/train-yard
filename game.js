// Train Yard: game screen. Rules and solver live in solver.js; levels in levels.js.
(function () {
  const { legal, play, solve, solved, turn, trainsOf } = window.TrainYard;
  const LEVELS = window.TRAIN_YARD_LEVELS;
  const KEY = 'train-yard:v1';
  const FIRST_TRAINS = LEVELS.findIndex((l) => l.trains), OPENS_AFTER = 6;   // levels with several trains open early, after level 6
  const COLORS = { R: ['#e0584a', '●'], B: ['#4f8fe0', '■'], G: ['#56b870', '▲'], Y: ['#f0c34a', '◆'], P: ['#a56ad8', '★'], O: ['#ef8a3a', '✚'] };
  const NAMES = { R: 'red', B: 'blue', G: 'green', Y: 'yellow', P: 'purple', O: 'orange' };
  const $ = (id) => document.getElementById(id);

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const store = Object.assign({ level: 0, best: {}, muted: false, plays: {} }, load());
  // Older saves kept one level in progress, in `play`; now each level keeps its own.
  if (store.play) store.plays[store.play.level] = { state: store.play.state, history: store.play.history };
  delete store.play;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private mode: progress won't persist */ } };

  // One kind of wagon for each colour, so they differ in shape as well. Drawn on a 100 x 62 box, wheels on the rail at y = 60.
  const BODY = {
    R: '<rect x="5" y="9" width="90" height="39" rx="4"/><path class="hi" d="M3 9h94l-5-6H8z"/><path class="ln" d="M36 9v39M64 9v39M18 9v39M82 9v39"/>',
    B: '<rect x="4" y="10" width="92" height="36" rx="18"/><path class="hi" d="M41 4h18v7H41zM16 17h68v5H16z"/><path class="ln" d="M28 10v36M72 10v36"/>',
    G: '<path d="M4 8h92l-12 40H16z"/><path class="hi" d="M2 5h96v7H2z"/><path class="ln" d="M30 12l5 36M70 12l-5 36"/>',
    Y: '<rect x="4" y="38" width="92" height="10" rx="2"/><rect x="10" y="5" width="80" height="33" rx="3"/><path class="hi" d="M10 5h80v5H10z"/><path class="ln" d="M22 10v28M78 10v28"/>',
  };
  const WHEELS = '<path class="iron" d="M-4 45h108v5H-4z"/>' + [18, 34, 66, 82].map((x) => `<circle class="wheel" cx="${x}" cy="53" r="7.5"/><circle class="hub" cx="${x}" cy="53" r="2.5"/>`).join('');
  const wagon = (c) => `<svg viewBox="0 0 100 62" aria-hidden="true">${WHEELS}<g class="body">${BODY[c] || BODY.R}</g><circle class="badge" cx="50" cy="28" r="13"/></svg><i>${COLORS[c][1]}</i>`;
  const ENGINE = `<svg viewBox="0 0 100 62" aria-hidden="true">${WHEELS}<path class="eng" d="M6 46V24h40V5h36v19h12v22z"/><path class="eng-hi" d="M42 2h44v6H42zM6 24h40v5H6z"/><rect class="glass" x="52" y="12" width="20" height="12" rx="2"/><path class="stripe" d="M6 37h88v5H6z"/><rect class="iron" x="14" y="13" width="9" height="11" rx="2"/><circle class="light" cx="91" cy="30" r="3.5"/></svg>`;

  let engineAt = 0;   // the siding the engine is standing at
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
  const sfxLeave = () => { blip([415, 415], 0.16, 'triangle', 0.05); blip([523, 523], 0.16, 'triangle', 0.04); };
  const sfxNo = () => blip([110], 0.08, 'sawtooth', 0.03);

  const starsFor = (moves, par) => (moves <= par ? 3 : moves <= par + 2 ? 2 : 1);
  const starText = (n) => '★'.repeat(n) + `<span class="off">${'★'.repeat(3 - n)}</span>`;
  const place = (i) => (i === 0 ? 'Departure' : 'Siding ' + i);

  function carEl(c, extra) {
    const [col] = COLORS[c];
    const b = document.createElement('button');
    b.className = 'car ' + (extra || '');
    b.style.setProperty('--c', col);
    b.innerHTML = wagon(c);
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
    sel = null; won = false; engineAt = 0;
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
      ? `Hooked ${sel.k} car${sel.k > 1 ? 's' : ''}. Tap a green track to push ${sel.k > 1 ? 'them' : 'it'} in, or tap again to let go.`
      : store.level === 0 && !history.length
        ? 'Tap a car to hook it to the engine, then tap the track you want it on.'
        : lv.trains && !history.length
          ? 'Each train leaves when it is ready. Park the other cars with the next one in mind.'
          : 'Fill the Departure track to match the train at the top.');
  }

  function render(arrive) {
    // Requested train, ticking off cars already in place from the buffer stop.
    const tgt = $('target'); tgt.innerHTML = '';
    const trains = trainsOf(lv), now = turn(state, lv), target = trains[now];
    $('orderLabel').textContent = trains.length > 1 ? `Train ${now + 1} of ${trains.length}` : 'Make this train';
    const then = $('then'); then.innerHTML = ''; then.hidden = trains.length < 2;
    trains.slice(now + 1).forEach((t) => {
      const g = document.createElement('div'); g.className = 'then-train';
      g.innerHTML = '<span>then</span>';
      [...t].forEach((c) => { const b = carEl(c); b.tabIndex = -1; g.appendChild(b); });
      then.appendChild(g);
    });
    let okRun = true;
    [...target].forEach((c, i) => {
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
      row.className = 'siding' + (si === 0 ? ' departure' : '') + (sel && sel.from === si ? ' source' : '') + (canDest ? ' dest' : '') + (sel && !canDest && sel.from !== si ? ' full' : '') + (canDest && sel.hint === si ? ' go' : '') + (canDest && sel.hint !== undefined && sel.hint !== si ? ' other' : '');
      row.innerHTML = `<span class="stop"></span><span class="name">${place(si)}</span><span class="lamp"></span>`;
      [...cars].forEach((c, ci) => {
        const inSel = sel && sel.from === si && ci >= cars.length - sel.k;
        const fresh = arrive && arrive.to === si && ci >= cars.length - arrive.k;
        const b = carEl(c, (inSel ? 'sel' : '') + (fresh ? ' arrive' : ''));
        b.addEventListener('click', (e) => { e.stopPropagation(); tapCar(si, ci); });
        row.appendChild(b);
      });
      for (let k = cars.length; k < lv.cap[si]; k++) {
        const s = document.createElement('span'); s.className = 'slot';
        // the departure track shows faintly which car belongs in each gap
        if (si === 0 && target[k]) { s.className = 'slot want'; s.style.setProperty('--c', COLORS[target[k]][0]); s.innerHTML = wagon(target[k]); }
        row.appendChild(s);
      }
      if (cars.length === lv.cap[si]) row.className += ' packed';
      row.addEventListener('click', () => tapSiding(si));
      yard.appendChild(row);
    });
    fit();
    standEngine(arrive);
    if (arrive) shunt(arrive);
    if (arrive && arrive.left) leave(arrive);
    $('undoBtn').disabled = !history.length;
    $('resetBtn').disabled = !history.length;
  }

  // The engine waits at the open end of its track, unless it would cover a wagon or a gap that shows what goes there.
  function standEngine(arrive) {
    if (!$('yard').clientWidth) return;
    const rows = $('yard').children, w = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--w')) + 4;
    const room = (i) => rows[i].clientWidth - 34 - w * (1 + (i === 0 ? Math.max(state[0].length, trainsOf(lv)[turn(state, lv)].length) : state[i].length));
    let at = sel ? sel.from : engineAt, passing = false;
    if (!sel && !(arrive && arrive.left) && room(at) < 0) {
      if (arrive) passing = true;   // it pushes the cars in and drives off again
      else at = state.map((_, i) => i).sort((a, b) => room(b) - room(a))[0];
    }
    if (arrive && arrive.left) return;   // it is pulling the finished train
    if (!sel && !passing && room(at) < 0) return;
    const e = document.createElement('span');
    e.className = 'engine' + (sel || passing ? ' hooked' : '') + (passing ? ' passing' : '');
    e.innerHTML = ENGINE; e.style.setProperty('--at', state[at].length);
    rows[at].appendChild(e);
  }

  // Cars are as big as the yard allows: every track fits side to side, and all of them fit top to bottom.
  function fit() {
    const y = $('yard'), long = Math.max(...lv.cap);
    if (!y.clientWidth) return;
    y.style.setProperty('--long', long); $('target').style.setProperty('--long', long);
    // On a narrow phone the engine doesn't get a space of its own, so the cars can be bigger.
    const small = y.clientWidth < 520, wide = small ? (y.clientWidth - 32) / long : (y.clientWidth - 52) / (long + 1.1), tall = (y.clientHeight - 24) / state.length;
    const w = Math.floor(Math.max(30, Math.min(150, wide - 4, (tall - 24) / 0.62)));
    document.documentElement.style.setProperty('--w', w + 'px');
  }

  // The engine pulls the cars out to the right, then pushes them in on the other track. Only a picture: the move is already made.
  function shunt({ from, to, k, cars, left }) {
    const rows = $('yard').children, out = rows[from], into = rows[to];
    if (!out || !out.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const w = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--w')) + 4;
    const ghost = document.createElement('span'); ghost.className = 'leaving';
    [...cars].forEach((c) => ghost.appendChild(carEl(c)));
    const e = document.createElement('span'); e.className = 'engine hooked'; e.innerHTML = ENGINE; ghost.appendChild(e);
    ghost.style.setProperty('--at', state[from].length);
    out.appendChild(ghost);
    const gone = out.clientWidth - state[from].length * w, half = 300;
    ghost.animate([{ transform: 'none' }, { transform: `translateX(${gone}px)` }], { duration: half, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' }).onfinish = () => ghost.remove();
    if (left) return;   // leave() shows these cars instead
    const far = into.clientWidth - (state[to].length - k) * w;
    // only the pictures move: a car can be tapped where it will stand straight away
    const moving = [...into.querySelectorAll('.arrive > *, .engine > *')];
    moving.forEach((m) => m.animate([{ transform: `translateX(${far}px)` }, { transform: 'none' }], { duration: half + 60, delay: half - 40, easing: 'cubic-bezier(.2,.5,.4,1)', fill: 'backwards' }));
    const passing = into.querySelector('.passing');
    if (passing) passing.animate([{ transform: 'none' }, { transform: `translateX(${far}px)` }], { duration: 420, delay: half * 2 + 120, easing: 'ease-in', fill: 'forwards' }).onfinish = () => passing.remove();
  }

  // A finished train rolls away. The next one can be started while it goes.
  function leave({ left, k }) {
    const row = $('yard').children[0];
    if (!row || !row.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const train = document.createElement('span'); train.className = 'leaving train'; train.style.setProperty('--at', 0);
    [...left].forEach((c) => train.appendChild(carEl(c)));
    const e = document.createElement('span'); e.className = 'engine'; e.innerHTML = ENGINE; train.appendChild(e);
    row.appendChild(train);
    const wide = row.clientWidth;
    [...train.children].slice(left.length - k).forEach((c) => c.animate([{ transform: `translateX(${wide}px)` }, { transform: 'none' }], { duration: 360, delay: 260, easing: 'cubic-bezier(.2,.5,.4,1)', fill: 'backwards' }));
    train.animate([{ transform: 'none' }, { transform: `translateX(${wide + 40}px)` }], { duration: 950, delay: 780, easing: 'cubic-bezier(.6,0,.9,.7)', fill: 'forwards' }).onfinish = () => train.remove();
    row.querySelectorAll('.slot, .siding > .car').forEach((s) => s.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1300 }));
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
    if (warned) tip(`The engine can only pull ${lv.haul}, so it hooked the ${lv.haul} at the open end.`, true);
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
    const before = turn(state, lv), pushed = state[m[0]].slice(-m[2]);
    state = play(state, lv, m);
    const left = turn(state, lv) > before ? trainsOf(lv)[before] : '';
    sel = null;
    sfxMove();
    tip();
    engineAt = si;
    render({ from: m[0], to: si, k: m[2], cars: pushed, left });
    if (left) sfxLeave();
    persist();
    if (solved(state, lv)) win();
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
      $('winTitle').textContent = stars === 3 ? 'Perfect shunting!' : lv.trains ? 'All trains away!' : 'Train made up!';
      $('winText').textContent = n <= lv.par
        ? `${n} moves: exactly par. Nobody can do it in fewer.`
        : `${n} moves. Par is ${lv.par}${stars === 2 ? ', so close.' : '. There is a shorter way.'}`;
      if (store.level === OPENS_AFTER - 1 && prev === undefined) $('winText').textContent += ' New in the level list: trains in a row!';
      const last = store.level >= LEVELS.length - 1;
      $('nextBtn').textContent = last ? 'All levels' : 'Next level';
      $('winModal').hidden = false;
      $('nextBtn').focus();
    }, 900);
  }

  function undo() { if (!history.length || won) return; state = history.pop(); sel = null; tip(); render(); persist(); }
  function reset() { if (!history.length || won) return; start(store.level, false); }
  function hint() {
    if (won) return;
    const r = solve(lv, 300000, state);
    if (!r) return tip('No quick hint from here: try undoing a few moves.', true);
    const [a, b, k] = r.path[0];
    sel = { from: a, k, hint: b };   // the track the hint means stands out from the others
    render();
    tip(`Hint: move ${k} car${k > 1 ? 's' : ''} from ${place(a)} to ${place(b)}. ${r.par} move${r.par > 1 ? 's' : ''} left from here at best.`);
  }

  function menu() {
    $('levelGrid').innerHTML = ''; $('trainsGrid').innerHTML = '';
    const opened = (i) => store.best[i] !== undefined, trainsOpen = opened(OPENS_AFTER - 1) || opened(FIRST_TRAINS - 1);
    $('trainsNote').textContent = trainsOpen ? 'Two or three trains leave one after another. Plan ahead.' : `Finish level ${OPENS_AFTER} to open these.`;
    LEVELS.forEach((l, i) => {
      const b = document.createElement('button');
      const best = store.best[i];
      // Levels unlock one at a time; solved levels stay open for replays.
      const open = i === 0 || (i === FIRST_TRAINS && trainsOpen) || store.best[i - 1] !== undefined || best !== undefined;
      b.className = 'cell' + (i === store.level ? ' current' : '');
      b.disabled = !open;
      b.innerHTML = `<b>${i + 1}</b><span>${best === undefined ? (open ? 'par ' + l.par : '🔒') : starText(starsFor(best, l.par))}</span>`;
      b.addEventListener('click', () => { $('menuModal').hidden = true; start(i, true); });
      $(l.trains ? 'trainsGrid' : 'levelGrid').appendChild(b);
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
  if (window.addEventListener) addEventListener('resize', fit);
  muteLabel();
  start(Math.min(store.level || 0, LEVELS.length - 1), true);
})();
