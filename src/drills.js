import { CubeView } from './view3d.js';
import { Cube, SOLVED, invertAlg, formatMove } from './cube.js';
import { randomScramble, ScrambleTracker, simplify } from './scramble.js';
import { scrambleTo } from './solver.js';
import { TRIGGERS } from './algs.js';
import { METHODS, allSets, casesOf } from './methods.js';
import { caseSvg } from './net.js';
import { caseHelp } from './caseHelp.js';
import { casePicture, sheetHtml, choiceHtml } from './caseSheet.js';
import { timesKeyOf, baseOf } from './choice.js';
import { fmt } from './stats.js';
import { drills, learned } from './store.js';
import { movesHtml, glow, clockLoop, held, cubeNames, restView, restText, fixesOf } from './ui.js';
import { now } from './gan.js';
import { AlgGuide } from './guide.js';
import { caseTarget, stepDone, recognise, GOAL_DONE } from './algCase.js';
import { game } from './game.js';

const tsOf = (e) => e.localTimestamp ?? now();
const count = (alg) => alg.split(' ').filter(Boolean).length;

/**
 * Shared frame for the practice drills: a title, clock, live cube and a move
 * bar, plus a side panel the drill fills in. `getCube` returns the live cube
 * model, which main.js keeps up to date before calling onMove.
 */
export class DrillView {
  /** `timed: false` leaves the clock out: the practice ladder of Learn is built on this frame too. */
  constructor(el, { getCube, isConnected, title, subtitle, timed = true }) {
    this.el = el;
    this.getCube = getCube;
    this.isConnected = isConnected;
    this.active = false;
    el.innerHTML = `
      <div class="drill-layout">
        <section class="center">
          <div class="view-title">${title}<span>${subtitle}</span></div>
          <div class="clock">${timed ? '<div class="time" data-id="time">0.00</div>' : ''}<div class="status" data-id="status"></div></div>
          <div class="cube-stage" data-id="stage"></div>
          <div class="scramble-bar">
            <div class="scramble-label" data-id="label"></div>
            <div class="moves" data-id="moves"></div>
            <div class="fixes" data-id="fixes"></div>
            <div class="scramble-actions" data-id="actions"></div>
          </div>
        </section>
        <aside class="panel right"><div class="panel" data-id="side"></div></aside>
      </div>`;
    this.$ = (id) => el.querySelector(`[data-id="${id}"]`);
    this.view = new CubeView(this.$('stage'));
    this.view.say = held;
    this.$('actions').addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act) this.action(act);
    });
    this.$('side').addEventListener('click', (e) => this.sideClick(e));
    this.pokeClock = clockLoop(() => { if (this.active) this.tick(); }, () => this.active && this.running());
  }

  show() {
    this.active = true;
    this.view.setState(this.getCube().toString());
    this.view.orient(restView());
    if (!this.started) { this.started = true; this.reset(); }
    this.render();
    this.pokeClock();
  }

  hide() { this.active = false; }

  /** The cube state changed outside this view (sync, other views): start over. */
  resync() {
    this.view.setState(this.getCube().toString());
    if (this.started) this.reset();
  }

  onMove(e) {
    const face = e.move[0], amount = e.direction ? 3 : 1;
    this.view.turn(face, amount, this.getCube().toString(), { flash: this.flashMoves() });
    const t = this.guided, before = t?.mistakes ?? 0;
    this.handle(face, amount, e);
    if (t && t.mistakes > before) this.view.wrong();
    this.render();
    this.pokeClock();
  }

  /** Whether the 3D cube flashes the name of each turn made. */
  flashMoves() { return true; }

  /** Move chips, undo hints, arrows and the wrong-turn glow for one tracker. */
  guide(tracker, alg, { hints = true } = {}) {
    this.guided = tracker;
    this.$('moves').innerHTML = tracker ? movesHtml(tracker, alg) : '';
    const fixes = tracker ? tracker.fixes() : [];
    this.$('fixes').textContent = hints && fixes.length ? `Undo first: ${fixesOf(tracker).join(' ')}` : '';
    // An AlgGuide names turns as the cube is held; its hint() is in the cube's own faces.
    this.view.setHint(tracker && hints ? (tracker.hint ? tracker.hint() : fixes[0] || tracker.remaining()) || null : null);
    if (this.active) glow.update(tracker, fixes.length > 0);
  }

  /** The row under the moves. `[act, label]` is a quiet button on the left; `[act, label, 'main']` is the one main action, on the right. */
  buttons(list) {
    const html = (items) => items.map(([act, label, main]) => `<button class="btn ${main ? 'main' : 'quiet'}" data-act="${act}">${label}</button>`).join('');
    this.$('actions').innerHTML = `<div>${html(list.filter((b) => !b[2]))}</div><div>${html(list.filter((b) => b[2]))}</div>`;
  }

  setClock(text, cls = '') {
    const t = this.$('time');
    if (t.textContent !== text) t.textContent = text;
    if (t.className !== 'time ' + cls) t.className = 'time ' + cls;
  }

  setStatus(text) {
    const s = this.$('status');
    if (s.textContent !== text) s.textContent = text;
  }

  sideClick() {}
}

/**
 * Reverse moves: do a few moves, then undo them from memory. Each success
 * adds a move. Builds notation fluency and the "trace back" skill.
 */
export class ReverseDrill extends DrillView {
  constructor(el, opts) {
    super(el, { ...opts, title: 'Reverse moves', subtitle: 'Do the moves, then undo them from memory' });
  }

  reset() {
    const st = drills.get('reverse', { level: 1, best: 0 });
    this.level = st.level;
    this.best = st.best;
    this.newRound();
  }

  newRound() {
    this.anchor = this.getCube().toString();
    this.seq = randomScramble(2 + this.level);
    this.target = new Cube(this.anchor).apply(this.seq).toString();
    this.tracker = new ScrambleTracker(this.seq);
    this.phase = 'show';
    this.assisted = false;
    this.startT = null;
  }

  action(act) {
    if (act === 'hint') this.assisted = true;
    if (act === 'new') this.newRound();
    if (act === 'easier') { this.level = Math.max(1, this.level - 1); this.save(); this.newRound(); }
    this.render();
  }

  save() { drills.set('reverse', { level: this.level, best: this.best }); }

  handle(face, amount, e) {
    const cube = this.getCube().toString();
    if (this.phase === 'show') {
      this.tracker.push(face, amount);
      if (cube === this.target) {
        this.phase = 'undo';
        this.undo = invertAlg(this.seq);
        this.undoTracker = new ScrambleTracker(this.undo);
      }
      return;
    }
    if (this.phase === 'undo') {
      this.startT ??= tsOf(e);
      this.undoTracker.push(face, amount);
      if (cube === this.anchor) {
        this.result = { time: tsOf(e) - this.startT, moves: count(this.seq), assisted: this.assisted };
        if (!this.assisted) {
          this.best = Math.max(this.best, count(this.seq));
          this.level++;
          this.save();
        }
        game.reverse(this.result.moves, this.assisted);
        this.newRound();
      }
    }
  }

  running() { return this.phase === 'undo' && !!this.startT; }

  tick() {
    if (this.phase === 'undo' && this.startT) this.setClock(fmt(now() - this.startT));
    else this.setClock(this.result ? fmt(this.result.time) : '0.00', this.result && !this.result.assisted ? 'ready' : '');
  }

  render() {
    if (!this.started) return;
    const n = count(this.seq);
    if (this.phase === 'show') {
      this.$('label').textContent = `Level ${this.level} · do these ${n} moves`;
      this.guide(this.tracker, this.seq);
      this.setStatus(this.result
        ? (this.result.assisted ? 'Done with help. Same length again.' : `Undone in ${fmt(this.result.time)}. Next: ${n} moves.`)
        : 'Do the moves, then undo them without looking.');
    } else {
      this.$('label').textContent = this.assisted ? 'Undo · showing the way back' : `Undo all ${n} moves from memory`;
      if (this.assisted) this.guide(this.undoTracker, this.undo);
      else {
        this.guide(this.undoTracker, '', { hints: false });
        const t = this.undoTracker;
        this.$('moves').innerHTML = Array.from({ length: n }, (_, i) => `<span class="${i < t.index ? 'done' : ''}">${i < t.index ? '✓' : '?'}</span>`).join('');
      }
      this.setStatus(this.undoTracker.stack.length && !this.assisted
        ? 'That turn was not the way back. Think about which move came last.' : 'Undo the moves in reverse order: last move first.');
    }
    this.buttons(this.phase === 'undo' && !this.assisted
      ? [['new', 'New moves'], ['hint', 'Show me', 'main']]
      : [['easier', 'Fewer moves'], ['new', 'New moves', 'main']]);
    this.$('side').innerHTML = `
      <div class="card"><div class="stats">
        <div class="stat"><div class="k">Level</div><div class="v">${this.level}</div></div>
        <div class="stat"><div class="k">Moves</div><div class="v">${n}</div></div>
        <div class="stat"><div class="k">Best</div><div class="v">${this.best || '–'}</div></div>
        <div class="stat"><div class="k">Last undo</div><div class="v">${this.result ? fmt(this.result.time) : '–'}</div></div>
      </div></div>
      <div class="card tip"><h3>How it works</h3><p>Follow the moves with the arrows. Then the moves hide: turn the cube back to where it started,
        last move first, so R U F becomes F' U' R'. Each success adds one move. "Show me" reveals the way back but doesn't level up.</p></div>`;
  }
}

/**
 * Muscle training: finger-trick triggers repeated until the cube is back where
 * it started (6 reps each). Times the set and shows turns per second.
 */
export class MuscleDrill extends DrillView {
  constructor(el, opts) {
    super(el, { ...opts, title: 'Muscle training', subtitle: 'Finger-trick drills, 6 reps per set' });
  }

  reset() {
    this.trigger = TRIGGERS.find((t) => t.id === drills.get('muscle-pick', 'sexy')) || TRIGGERS[0];
    this.newSet();
  }

  newSet() {
    this.anchor = this.getCube().toString();
    // Triggers are written for the hold; the tracker follows the cube's own face names.
    this.seq = cubeNames(`${this.trigger.alg} `.repeat(this.trigger.reps).trim());
    this.tracker = new ScrambleTracker(this.seq);
    this.startT = null;
  }

  action(act) {
    if (act === 'restart') this.newSet();
    this.render();
  }

  sideClick(e) {
    const id = e.target.closest('[data-trigger]')?.dataset.trigger;
    if (!id || this.startT) return;
    this.trigger = TRIGGERS.find((t) => t.id === id);
    drills.set('muscle-pick', id);
    this.newSet();
    this.render();
  }

  handle(face, amount, e) {
    this.startT ??= tsOf(e);
    this.tracker.push(face, amount);
    if (this.tracker.done() && this.getCube().toString() === this.anchor) {
      const time = tsOf(e) - this.startT, moves = count(this.seq);
      const stats = drills.get('muscle', {});
      const prev = stats[this.trigger.id] || {};
      stats[this.trigger.id] = { best: Math.min(prev.best ?? Infinity, time), last: time, sets: (prev.sets || 0) + 1 };
      drills.set('muscle', stats);
      this.result = { time, tps: moves / (time / 1000), best: time <= (prev.best ?? Infinity) };
      game.muscleSet(this.trigger.name, this.result.best && prev.best != null);
      this.newSet();
    }
  }

  running() { return !!this.startT; }

  tick() {
    if (this.startT) this.setClock(fmt(now() - this.startT));
    else this.setClock(this.result ? fmt(this.result.time) : '0.00', this.result?.best ? 'ready' : '');
  }

  render() {
    if (!this.started) return;
    const per = count(this.trigger.alg), rep = Math.min(this.trigger.reps, Math.floor(this.tracker.index / per) + 1);
    this.$('label').textContent = `${this.trigger.name} · rep ${this.startT ? rep : 1} of ${this.trigger.reps}`;
    this.guide(this.tracker, this.seq);
    this.setStatus(this.startT ? 'Keep a steady rhythm. Smooth beats fast.'
      : this.result ? `${this.result.tps.toFixed(1)} turns/s${this.result.best ? ', a new best' : ''}. Go again: the timer starts on your first turn.`
        : `Hold the cube ${restText()}. The timer starts on your first turn.`);
    this.buttons([['restart', 'Restart set']]);
    const stats = drills.get('muscle', {});
    this.$('side').innerHTML = `
      <div class="card"><h3>Drills</h3><div class="pick-list">${TRIGGERS.map((t) => {
        const st = stats[t.id];
        return `<button class="pick ${t.id === this.trigger.id ? 'on' : ''}" data-trigger="${t.id}" ${this.startT ? 'disabled' : ''}>
          <b>${t.name}</b><code>${t.alg}</code><span>${st ? `best ${fmt(st.best)} · ${st.sets} sets` : 'not done yet'}</span></button>`;
      }).join('')}</div></div>
      ${this.trigger.note ? `<div class="card tip"><h3>Finger trick</h3><p>${this.trigger.note}</p></div>` : ''}`;
  }
}

/**
 * Case training: the solver sets up a random OLL / PLL case (with a
 * random U turn), then times the algorithm. Times are kept per case. Each
 * case is one step only: its algorithm finishes that step, not the cube.
 *
 * With the guide on (the default for cases not yet marked learned) the
 * algorithm is taught instead: arrows walk through it move by move, untimed,
 * and afterwards a new scramble sets the same case up again if you want.
 */
const SETS = allSets();
const BEGINNER_SETS = SETS.filter((s) => s.level === 'beginner').map((s) => s.id);

export class AlgDrill extends DrillView {
  constructor(el, opts) {
    super(el, { ...opts, title: 'Case training', subtitle: 'Timed recall of the cases you know' });
    // Bottom right of the cube: guide whatever case the cube shows right now.
    const btn = document.createElement('button');
    btn.className = 'btn small stage-btn';
    btn.textContent = 'Recognise case';
    btn.title = 'Find the case on your cube and guide its algorithm';
    btn.onclick = () => { this.recognise(); this.render(); this.pokeClock(); };
    this.$('stage').appendChild(btn);
  }

  /** Take the cube as it is: find its last-layer case and walk through the algorithm. */
  recognise() {
    if (this.phase === 'running') return;
    const cube = this.getCube(), found = recognise(cube.toString(), this.pool(true));
    if (found.error) {
      this.notice = {
        solved: 'The cube is solved: nothing to recognise. New scramble sets up a case.',
        f2l: 'Solve the first two layers first (white on the bottom), then try again.',
        turn: 'Only a turn of the top layer is left.',
        unknown: 'This is not a case from the sets you picked.',
      }[found.error];
      return;
    }
    this.req = (this.req || 0) + 1; // drop a setup still being worked out
    this.case = found.alg;
    this.found = found;
    this.target = cube.toString();
    this.result = null;
    this.toReady();
  }

  /**
   * Coming back to the page: if another algorithm was picked for the case at
   * hand meanwhile (on the Learn page), carry on with that one, set up afresh.
   */
  show() {
    const now = this.started && this.phase !== 'running' && this.case
      && this.pool(true).find((a) => baseOf(a) === baseOf(this.case) && a.set === this.case.set);
    if (now && now.alg !== this.case.alg) {
      this.case = now;
      this.result = null;
      this.nextCase(true);
    }
    super.show();
  }

  reset() {
    this.opts = drills.get('alg-opts', { sets: BEGINNER_SETS, learnedOnly: false, showAlg: true });
    if (!this.opts.sets?.some((id) => SETS.some((s) => s.id === id))) { // older choice, by 2-look step
      const old = this.opts.sections || [0, 1, 2, 3];
      this.opts.sets = [old.some((i) => i < 2) && 'oll-2look', old.some((i) => i > 1) && 'pll-2look'].filter(Boolean);
      delete this.opts.sections;
    }
    this.nextCase();
  }

  /** One chosen case (from the Learn page) instead of a random one: walked through, or with `timed` set up for timing. */
  practise(id, setId, { timed = false } = {}) {
    if (this.phase === 'running') return;
    const from = SETS.find((s) => (setId ? s.id === setId : true) && casesOf(s).some((a) => a.id === id));
    if (!from) return;
    this.case = casesOf(from).find((a) => a.id === id);
    if (!this.opts.sets.includes(from.id)) { this.opts.sets = [...this.opts.sets, from.id]; drills.set('alg-opts', this.opts); }
    this.auf = timed ? Math.floor(Math.random() * 4) : 0;
    this.teach = !timed; // walk through it, as the Learn page promised
    this.result = null;
    this.notice = null;
    this.nextCase(true);
    this.render();
  }

  /** The cases of the picked sets; a case two sets share counts once, as the fuller set has it. */
  pool(everything = false) {
    const done = learned.all(), byId = new Map();
    for (const s of SETS) if (this.opts.sets.includes(s.id)) for (const a of casesOf(s)) byId.set(a.id, a);
    const all = [...byId.values()];
    const picked = this.opts.learnedOnly && !everything ? all.filter((a) => done.has(a.id)) : all;
    return picked.length ? picked : all;
  }

  /**
   * Training is recall: no guide unless asked for. It is on for a case opened
   * from the Learn page or recognised on the cube, until "Time it" is pressed.
   */
  guideOn() { return !!this.found || !!this.teach; }

  /** The Help card: what the case at hand is, how to spot and hold it, when it comes up, and tips. */
  openHelp() {
    const c = this.case, h = caseHelp(c);
    const dlg = this.helpDialog ??= document.body.appendChild(Object.assign(document.createElement('dialog'), { className: 'help-dialog' }));
    const part = (title, body) => (body ? `<section><h4>${title}</h4>${body}</section>` : '');
    dlg.innerHTML = `<form method="dialog">
      <header>${casePicture(c, h)}
        <div><small>${c.set}${c.group ? ` · ${c.group}` : ''}</small><h2>${c.name}</h2>
          <code>${c.alg}</code><span class="muted">${h.turns} turns</span></div></header>
      ${sheetHtml(h)}
      ${choiceHtml(c, { fixed: true })}
      ${part('When it comes up', `<p>${h.when}</p>`)}
      ${part('Tips', h.tips.length ? `<ul>${h.tips.map((t) => `<li>${t}</li>`).join('')}</ul>` : '')}
      ${part('Finger tricks inside', !h.own && h.tricks.length ? `<ul>${h.tricks.map((t) => `<li><b>${t.name}</b> <code>${t.alg}</code>${t.wide ? ' <span class="muted">with a two-layer turn</span>' : ''}</li>`).join('')}</ul>` : '')}
      <div class="row end gap">
        ${this.phase === 'guided' ? '' : '<button class="btn" value="walk">Walk me through it</button>'}
        <button class="btn primary" value="ok" autofocus>Got it</button>
      </div></form>`;
    dlg.onclose = () => { if (dlg.returnValue === 'walk') this.action('toggle-guide'); };
    dlg.returnValue = '';
    dlg.showModal();
  }

  /** The moves to walk through: the algorithm, plus any U turns a recognised case needs around it. */
  moves() { return this.found?.moves ?? this.case.alg; }

  // The cube's own face names would only confuse while an algorithm is taught.
  flashMoves() { return this.phase !== 'guided'; }

  nextCase(same = false) {
    const pool = this.pool();
    this.found = null;
    if (!same) {
      this.teach = false;
      const others = pool.filter((a) => a.id !== this.case?.id);
      this.case = (others.length ? others : pool)[Math.floor(Math.random() * (others.length || pool.length))];
      this.auf = Math.floor(Math.random() * 4);
    }
    if (this.guideOn()) this.auf = 0; // taught exactly as in the diagram, no U turn first
    // A new scramble each time: same case, different leftovers for the later steps.
    this.target = caseTarget(this.case.goal, this.case.alg, this.auf);
    this.phase = 'preparing';
    this.startOver = false;
    this.trace = [];
    this.startT = null;
    const from = this.getCube().toString(), req = (this.req = (this.req || 0) + 1);
    if (from === this.target) return this.toReady();
    scrambleTo(from, this.target).then((setup) => {
      if (req !== this.req) return;
      if (this.getCube().toString() !== from) return this.nextCase(true); // turned meanwhile
      this.setup = setup;
      this.tracker = new ScrambleTracker(setup);
      this.phase = 'setup';
      this.render();
    });
  }

  toReady() {
    this.trace = []; // turns made since the case was set up, for Start over
    this.startOver = false;
    if (this.guideOn()) {
      this.phase = 'guided';
      this.algGuide = new AlgGuide(this.moves());
    } else this.phase = 'ready';
    this.render();
  }

  /** Undo every turn made on this case, newest first, to try the same scramble again. */
  restart() {
    const back = simplify(this.trace.slice().reverse().map((m) => ({ base: m.base, amount: 4 - m.amount })));
    if (!back.length) return this.toReady();
    this.setup = back.map(formatMove).join(' ');
    this.tracker = new ScrambleTracker(this.setup);
    this.phase = 'setup';
    this.startOver = true;
    this.startT = null;
  }

  action(act) {
    this.notice = null;
    if (act === 'restart') this.restart();
    if (act === 'skip') this.nextCase();
    if (act === 'retry') this.nextCase(true);
    if (act === 'toggle-alg') { this.opts.showAlg = !this.opts.showAlg; drills.set('alg-opts', this.opts); }
    if (act === 'help') return this.openHelp();
    if (act === 'toggle-guide') {
      this.teach = !this.guideOn();
      if (this.phase !== 'running') this.nextCase(true);
    }
    this.render();
  }

  sideClick(e) {
    const open = e.target.closest('[data-open-step]')?.dataset.openStep;
    if (open) return this.el.dispatchEvent(new CustomEvent('open-step', { detail: open, bubbles: true }));
    const sec = e.target.closest('[data-set]')?.dataset.set;
    const picked = e.target.closest('[data-case]')?.dataset.case;
    if (picked) { // practise this case next
      if (this.phase === 'running' || picked === this.case.id) return;
      this.case = this.pool().find((a) => a.id === picked);
      this.auf = Math.floor(Math.random() * 4);
      this.result = null;
      this.nextCase(true);
      return this.render();
    }
    if (sec != null) {
      const s = new Set(this.opts.sets);
      s.has(sec) ? s.size > 1 && s.delete(sec) : s.add(sec);
      this.opts.sets = SETS.map((x) => x.id).filter((id) => s.has(id));
    } else if (e.target.closest('[data-learned]')) this.opts.learnedOnly = !this.opts.learnedOnly;
    else return;
    drills.set('alg-opts', this.opts);
    if (this.phase !== 'running') this.nextCase();
    this.render();
  }

  handle(face, amount, e) {
    const cube = this.getCube();
    this.notice = null;
    if (this.phase === 'setup') {
      this.tracker.push(face, amount);
      if (cube.toString() === this.target) this.toReady();
      return;
    }
    this.trace.push({ base: face, amount });
    if (this.phase === 'guided') {
      const g = this.algGuide;
      g.push(face, amount);
      if (g.done() || stepDone(cube, this.case.goal)) {
        this.result = { name: this.case.name, guided: true, mistakes: g.mistakes };
        this.phase = 'done'; // stop here: the step is finished, the rest of the cube is not its job
      }
      return;
    }
    if (this.phase === 'done') return; // free turns until a new scramble is asked for
    if (this.phase === 'ready') {
      this.phase = 'running';
      this.startT = tsOf(e);
      this.turnCount = 0;
    }
    if (this.phase === 'running') {
      this.turnCount++;
      if (stepDone(cube, this.case.goal)) {
        const time = tsOf(e) - this.startT;
        // Kept per algorithm: two algorithms for one case never share their times.
        const times = drills.get('alg-times', {}), key = timesKeyOf(this.case);
        times[key] = [...(times[key] || []), time].slice(-20);
        drills.set('alg-times', times);
        this.result = { name: this.case.name, time, moves: this.turnCount };
        game.algCase(this.case.name);
        this.view.orient(restView());
        this.nextCase();
      }
    }
  }

  running() { return this.phase === 'running'; }

  tick() {
    if (this.phase === 'running') this.setClock(fmt(now() - this.startT));
    else this.setClock(this.phase === 'ready' || !this.result?.time ? '0.00' : fmt(this.result.time), this.phase === 'ready' ? 'ready' : '');
  }

  render() {
    if (!this.started) return;
    const c = this.case, r = this.result, solving = this.phase === 'ready' || this.phase === 'running';
    this.view.orient(this.phase === 'guided' || this.phase === 'done' ? this.algGuide.basis() : solving ? 'yellow-top' : restView());
    const guidedResult = r?.guided
      && `${r.name} done${r.mistakes ? ` with ${r.mistakes} wrong turn${r.mistakes > 1 ? 's' : ''}` : ' without a wrong turn'}.`;
    if (this.phase === 'preparing') {
      this.$('label').textContent = 'Setting up the next case…';
      this.guide(null, '');
      this.setStatus(guidedResult || (r ? `${r.name} in ${fmt(r.time)}` : 'Working out the setup moves…'));
    } else if (this.phase === 'setup') {
      this.$('label').textContent = this.startOver ? `Undo your turns · ${restText()}` : `Set up the case · ${restText()}`;
      this.guide(this.tracker, this.setup);
      this.setStatus(this.startOver ? 'Back to the same scramble, then try it again.' : guidedResult ? `${guidedResult} Set it up and do it again${r.mistakes ? '' : ', or press Time it'}.`
        : r ? `${r.name} in ${fmt(r.time)} · ${r.moves} moves. Next case:` : 'Follow the setup moves.');
    } else if (this.phase === 'done') {
      this.$('label').textContent = `${c.name} · ${GOAL_DONE[c.goal]}`;
      this.guide(null, '');
      this.$('moves').innerHTML = this.moves().split(' ').map((m) => `<span class="done">${m}</span>`).join('');
      this.setStatus(this.found?.more ? `${guidedResult} This one takes the algorithm twice: press Recognise case again.`
        : `${guidedResult} New scramble sets up the same case from a different position.`);
    } else if (this.phase === 'guided') {
      const g = this.algGuide, turn = g.wholeCube();
      // Nothing turned yet (leading rotations don't count): say how to hold the case.
      const start = g.steps.slice(0, g.index).every((st) => st.kind === 'rotation'), h = caseHelp(c), note = h.own && this.moves() === c.alg ? `${h.hold} ` : ''; // the hold is for the algorithm with no U turn before it
      this.$('label').textContent = `${c.name} · yellow on top, green in front · follow the arrows`;
      this.guide(g, this.moves());
      this.setStatus(g.stack.length ? 'That was a different turn: undo it, then carry on.'
        : turn ? `${start ? note : ''}Turn the whole cube like the picture (${turn}), then follow the arrow.`
          : start ? `${note}Turn yellow to the top, then follow the arrows.`
            : 'Say each move as you make it. Slow is fine.');
    } else {
      this.$('label').textContent = `${c.name} · turn yellow to the top, green in front`;
      this.guide(null, '');
      this.$('moves').innerHTML = this.opts.showAlg ? c.alg.split(' ').map((m) => `<span>${m}</span>`).join('') : '<span class="done">Algorithm hidden</span>';
      this.setStatus(this.phase === 'ready' ? 'Recognise the case, then go. The timer starts on your first turn. You may need a U turn first.' : 'Go!');
    }
    if (this.notice) this.setStatus(this.notice);
    const guided = this.guideOn();
    // Start over: once the case is set up and at least one turn has been made on it.
    const over = ['guided', 'ready', 'running', 'done'].includes(this.phase) && this.trace.length ? [['restart', 'Start over']] : [];
    // While a case is being taught there is no skipping to another one: do it, do it again, or time it.
    // The guided walk belongs to Learn ("Try it on my cube") and to Recognise case; in training, the Help card offers it for the case at hand.
    this.buttons(this.phase === 'done'
      ? [...over, ...(guided ? [['toggle-guide', 'Time it']] : []), ['skip', 'Next case'], ['retry', 'Same case again', 'main']]
      : guided ? [['help', 'Help'], ...over, ['retry', 'New scramble'], ['toggle-guide', 'Time it', 'main']]
        : [['help', 'Help'], ['toggle-alg', this.opts.showAlg ? 'Hide algorithm' : 'Show algorithm'],
          ...over, ['retry', 'New scramble'], ['skip', 'Next case', 'main']]);

    const times = drills.get('alg-times', {}), done = learned.all();
    const row = (a) => {
      const t = times[timesKeyOf(a)] || [];
      const avg = t.length ? t.reduce((x, y) => x + y, 0) / t.length : null;
      return `<li class="${a.id === c.id ? 'on' : ''}" data-case="${a.id}" title="Practise this case">${caseSvg(new Cube().apply(invertAlg(a.alg)).toString(), a.kind)}
        <b>${a.name}</b><span>${[avg != null ? `avg ${fmt(avg)} · ${t.length}×` : '', done.has(a.id) ? 'learned' : ''].filter(Boolean).join(' · ')}</span></li>`;
    };
    this.$('side').innerHTML = `
      <div class="card set-card"><h3>What to train</h3>
        ${METHODS[0].steps.map((st) => `<div class="set-pick"><h4>${st.name}</h4>${st.sets.length
          ? st.sets.map((x) => `<label class="set-row"><span>${st.sets.length > 1 ? x.title.replace(` ${st.name}`, '') : 'All cases'} <i>${casesOf(x).length}</i></span><input type="checkbox" class="switch" data-set="${x.id}" ${this.opts.sets.includes(x.id) ? 'checked' : ''}/></label>`).join('')
          : `<div class="set-row"><span>Timed ${st.name.toLowerCase()}</span><button type="button" class="btn small" data-open-step="${st.train}">Open</button></div>`}</div>`).join('')}
        <label class="set-row"><span>Only cases I marked learned</span><input type="checkbox" class="switch" data-learned ${this.opts.learnedOnly ? 'checked' : ''}/></label>
      </div>
      <div class="card recent-card"><h3>Cases</h3><ul class="case-list">${this.pool().map(row).join('')}</ul></div>`;
  }
}
