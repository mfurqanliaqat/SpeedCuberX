// The practice ladder of Learn: one case, on the real cube, nothing timed.
//
//   watch    the demo plays part by part
//   follow   the case is set up and walked through with arrows
//   parts    each part three times (do it, take it back, do it again), then all of it
//   names    letters hidden, only the part names; two clean runs
//   picture  only the picture; five clean runs in a row put the case "in the hands"
//
// From `names` on, help comes back only on a wrong turn, a stall or when asked
// for, and that run no longer counts as clean.
//
// This file is the logic only: no screen, no storage. Everything it says about
// the cube is worked out from the cube model, and checked in test/cube.test.js.
import { Cube, parseAlg, formatMove, invertAlg } from './cube.js';
import { AlgGuide } from './guide.js';
import { ScrambleTracker, simplify } from './scramble.js';
import { caseTarget, stepDone } from './algCase.js';
import { partAt } from './caseSheet.js';

export const CLEAN_RUNS = 5; // in a row, from the picture alone
export const NAMES_RUNS = 2;
export const PART_ROUNDS = 3;
export const STALL_MS = 5000; // no turn for this long in the middle of a run: the hint comes back

export const STAGES = [
  { id: 'watch', name: 'Watch', about: 'See it on screen, one part at a time.' },
  { id: 'follow', name: 'Follow', about: 'Do it on your cube, with arrows.' },
  { id: 'parts', name: 'Part by part', about: 'Each part three times, then all of it.' },
  { id: 'names', name: 'Names only', about: `Letters hidden. ${NAMES_RUNS} clean runs.` },
  { id: 'picture', name: 'From the picture', about: `${CLEAN_RUNS} clean runs in a row.` },
];
const NEED = { names: NAMES_RUNS, picture: CLEAN_RUNS };

// The cube names its faces by their centres (white = U). The ladder is done
// yellow on top, green facing you: the cube turned over sideways (z2).
const TOP = 'D'; // the yellow layer, in the cube's own names
const Z2 = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'F', B: 'B' };
/**
 * Moves between the cube's own names and the names as held: the same map both
 * ways. Up and down swap, right and left swap; a middle layer or whole-cube
 * turn that follows one of those turns the other way.
 */
export const flipNames = (alg) => alg.split(' ').filter(Boolean).map((m) => {
  const face = Z2[m[0].toUpperCase()];
  if (face) return (m[0] === m[0].toUpperCase() ? face : face.toLowerCase()) + m.slice(1);
  return 'MExy'.includes(m[0]) ? m[0] + ({ '': "'", "'": '' }[m.slice(1)] ?? m.slice(1)) : m;
}).join(' ');
/** `cube` (as the cube reports it) after `moves` written as held. */
const heldRun = (cube, moves) => cube.clone().apply(`z2 ${moves} z2`);

// Turns of the top, the easiest first. U is clockwise seen from above: the front of the top goes to the left.
const TOP_TURNS = ['', 'U', "U'", 'U2'];
const SAY = {
  U: 'Turn the top once to the left.',
  "U'": 'Turn the top once to the right.',
  U2: 'Turn the top half way round.',
};
/** A turn of the top in plain words. */
export const holdSay = (turn) => SAY[turn] ?? '';

const doneUpToTurn = (cube, goal) => TOP_TURNS.some((u) => stepDone(heldRun(cube, u), goal));
/** True if the case sits on the cube in a hold its algorithm works from. */
const works = (cube, c) => !doneUpToTurn(cube, c.goal) && doneUpToTurn(heldRun(cube, c.alg), c.goal);

/**
 * The live hold check. `facelets` is the cube as it reports itself; the cube
 * is taken to be held yellow on top, green facing you. Returns the turn of
 * the top that brings the case into a hold its algorithm works from: '' if it
 * is one already, 'U', "U'" or 'U2' otherwise, null if the case is not there.
 */
export function holdTurn(facelets, c) {
  return holdTurns(facelets, c)[0] ?? null;
}

/** Every turn of the top that brings the case into a hold its algorithm works from, the easiest first. Empty if the case is not there. */
export function holdTurns(facelets, c) {
  const cube = new Cube(facelets);
  return TOP_TURNS.filter((u) => works(heldRun(cube, u), c));
}

/** Which of the four top positions are a correct hold: 0 is the picture, n is n turns of the top to the left from it. */
export function holdsOf(c) {
  return [0, 1, 2, 3].filter((n) => works(new Cube().apply(`z2 ${invertAlg(c.alg)} ${'U '.repeat(n)}z2`), c));
}

/** True if doing the algorithm twice changes nothing: then it is its own setup. */
export const ownSetup = (alg) => new Cube().apply(`${alg} ${alg}`).isSolved();

/**
 * The moves (as held) that bring a case back once its step is finished: the
 * algorithm backwards, or the algorithm itself where that does the same, then
 * `spin` turns of the top to the left so the case sits another way round.
 */
export function setupAlg(c, spin = 0) {
  const moves = parseAlg(`${ownSetup(c.alg) ? c.alg : invertAlg(c.alg)} ${'U '.repeat(spin)}`);
  return simplify(moves).map(formatMove).join(' '); // a turn of the top at the end joins the spin
}

/** True if the step of this case is finished on the cube, so the short setup is enough. */
export const flows = (facelets, c) => doneUpToTurn(new Cube(facelets), c.goal);

/**
 * Part by part as one line of moves: each part, then back and again until it
 * has been done PART_ROUNDS times, then the next part from where that one
 * ends. So the line as a whole does the algorithm exactly once, and the cube
 * is never left scrambled. A part of one turn, or one already practised in
 * this algorithm, is done once.
 * @returns {{segs: {part, round, rounds, back, moves, from, count}[], alg: string, turns: number}}
 */
export function partPlan(chunks) {
  const seen = new Set(), segs = [];
  let from = 0;
  const add = (seg) => { segs.push({ ...seg, from }); from += seg.count; };
  chunks.forEach((ch, part) => {
    const count = parseAlg(ch.moves).length, rounds = count < 2 || seen.has(ch.moves) ? 1 : PART_ROUNDS;
    seen.add(ch.moves);
    for (let round = 1; round <= rounds; round++) {
      if (round > 1) add({ part, round: round - 1, rounds, back: true, moves: invertAlg(ch.moves), count });
      add({ part, round, rounds, back: false, moves: ch.moves, count });
    }
  });
  return { segs, alg: segs.map((s) => s.moves).join(' '), turns: from };
}

/**
 * One case being practised. Feed it every turn of the cube (`move`), the time
 * now and then (`tick`), and read `phase`, `stage`, `guide` and `help()` to
 * draw it.
 *
 * phase: 'idle' → 'preparing' (the solver is asked for `from` → `target`) →
 * 'setup' → 'hold' → 'run' → 'setup' → … and 'hands' when the mark is earned.
 * 'watch' is the first stage and needs no cube.
 *
 * `progress` is what is kept per case: { done: [stage ids], names, picture,
 * hands } with names and picture the clean runs in a row and `hands` the day
 * the case got "in the hands".
 *
 * Three options are for the daily session (daily.js):
 *   once   after a run the phase is 'done' and whoever owns the practice decides what follows
 *   blind  a review: the case is not named or pictured until help is needed (`shown`)
 *   route  (facelets) => { targets, short: { alg, last } }: where the solver
 *          should take the cube (the shortest way to any of `targets` is used),
 *          and the way without the solver, used where it is no longer and the
 *          cube has the step of the case `last` finished
 */
export class Practice {
  constructor(c, help, { progress, random = Math.random, today = () => new Date().toISOString().slice(0, 10), onSave = () => {}, once = false, blind = false, route = null } = {}) {
    this.c = c;
    this.chunks = help.chunks;
    this.plan = partPlan(help.chunks);
    this.holds = holdsOf(c);
    this.progress = { done: [], names: 0, picture: 0, ...progress };
    this.random = random;
    this.trace = null;
    this.today = today;
    this.onSave = onSave;
    this.once = once;
    this.blind = blind;
    this.route = route;
    // Carry on after the furthest step passed (a step may have been jumped over).
    const reached = STAGES.findLastIndex((s) => this.met(s.id));
    this.choose(STAGES[Math.min(reached + 1, STAGES.length - 1)].id);
  }

  met(stage) { return this.progress.done.includes(stage); }
  /** True if the case may be named and pictured: always, except in a review that has needed no help so far. */
  get shown() { return !this.blind || this.holdShown || !this.clean; }
  get inHands() { return !!this.progress.hands; }
  /** Clean runs in a row in a fading stage, and how many it takes. */
  count(stage = this.stage) { return [Math.min(this.progress[stage] || 0, NEED[stage]), NEED[stage]]; }
  fading() { return this.stage in NEED; }
  save() { this.onSave(this.progress); }
  pass(stage) {
    if (this.met(stage)) return false;
    this.progress.done = [...this.progress.done, stage];
    return true;
  }

  /** Go to a stage. Stages with the cube start once `prepare` is called. */
  choose(stage) {
    this.stage = stage;
    this.phase = stage === 'watch' ? 'watch' : 'idle';
    this.joined = false; // parts: the run of the whole algorithm after the parts
    this.earned = false;
    this.last = null;
    this.note = null;
    this.guide = null;
  }

  /** The demo was watched to the end. */
  watched() { if (this.pass('watch')) this.save(); }

  /** Get the case onto the cube: the short way if its step is finished, with the solver otherwise. */
  prepare(facelets, now = 0) {
    this.clean = true;
    this.hinted = false;
    this.holdShown = false;
    this.ticked = false;
    // Which way round the case will sit. Where every way round is a correct hold, the extra turn would teach nothing.
    this.spin = this.fading() && this.holds.length < 4 ? Math.floor(this.random() * 4) : 0;
    this.again = this.short = this.undo = false;
    if (holdTurn(facelets, this.c) !== null) return this.toHold(facelets, now); // it is on the cube already
    if (!this.route && flows(facelets, this.c)) {
      this.again = ownSetup(this.c.alg);
      this.short = true;
      return this.beginSetup(setupAlg(this.c, this.spin), facelets, now);
    }
    if (this.trace?.length) { // in the middle of it: the way back is the turns made, undone
      const back = simplify(this.trace.reverse().map((m) => ({ base: m.base, amount: 4 - m.amount })));
      this.undo = true;
      return this.beginSetup(flipNames(back.map(formatMove).join(' ')), facelets, now);
    }
    const route = this.route?.(facelets);
    this.targets = route?.targets ?? [caseTarget(this.c.goal, this.c.alg, this.spin)];
    this.target = this.targets[0];
    this.shortWay = route?.short && flows(facelets, route.short.last) ? route.short.alg : null;
    this.from = facelets;
    this.phase = 'preparing';
  }

  /** The solver's answer for `from` → each of `targets`, in the cube's own names. The shortest one is used. */
  solved(setups, facelets, now = 0) {
    if (this.phase !== 'preparing') return;
    if (facelets !== this.from) return this.prepare(facelets, now); // turned meanwhile
    const length = (alg) => parseAlg(alg).length;
    let setup = flipNames([].concat(setups).reduce((a, b) => (length(b) < length(a) ? b : a)));
    if (this.shortWay && length(this.shortWay) <= length(setup)) {
      this.short = true;
      setup = this.shortWay;
    }
    this.beginSetup(setup, facelets, now);
  }

  beginSetup(alg, facelets, now) {
    this.setup = alg;
    this.trace = this.short ? [] : null; // turns since the step was last finished, or since the case was last on the cube
    this.guide = new AlgGuide(alg);
    this.target = heldRun(new Cube(facelets), alg).toString();
    this.phase = 'setup';
    if (facelets === this.target) this.toHold(facelets, now);
  }

  toHold(facelets, now) {
    this.strays = new ScrambleTracker(''); // turns of other sides while the top is being placed
    this.trace = [];
    this.checkHold(facelets, now);
  }

  checkHold(facelets, now) {
    const turn = holdTurn(facelets, this.c);
    if (turn === null) return this.prepare(facelets, now); // the case is not on the cube any more
    this.turn = turn;
    if (turn) { this.phase = 'hold'; return; }
    this.phase = 'run';
    this.ticked = true; // the hold is right: shown until the first turn
    this.started = false;
    this.lastAt = now;
    this.guide = new AlgGuide(this.inParts() ? this.plan.alg : this.c.alg);
  }

  /** True while the parts are practised one by one (not the run of the whole algorithm after them). */
  inParts() { return this.stage === 'parts' && !this.joined; }
  /** The segment of the part plan being turned. */
  seg() {
    const i = this.guide.index;
    return this.plan.segs.find((s) => i < s.from + s.count) ?? this.plan.segs.at(-1);
  }
  /** The part being turned, as an index. */
  part() { return this.inParts() ? this.seg().part : partAt(this.chunks, this.guide.index + 1); }

  /** amount: 1 = clockwise, 3 = counter-clockwise, in the cube's own names; `facelets` is the cube after the turn. */
  move(face, amount, facelets, now = 0) {
    this.note = null;
    if (this.phase !== 'preparing') this.trace?.push({ base: face, amount });
    if (this.phase === 'preparing') this.prepare(facelets, now);
    else if (this.phase === 'setup') {
      this.guide.push(face, amount);
      if (facelets === this.target) this.toHold(facelets, now);
    } else if (this.phase === 'hold') {
      const s = this.strays;
      if (!s.stack.length && face === TOP) return this.checkHold(facelets, now);
      const before = s.mistakes;
      s.push(face, amount);
      if (s.mistakes > before) this.slip('side');
      if (!s.stack.length) this.checkHold(facelets, now);
    } else if (this.phase === 'run') {
      const g = this.guide;
      // Still turning the top before the first move: that is about the hold, not a wrong turn.
      if (!this.started && !g.stack.length && face === TOP && !(TOP in g.steps[0].owed)) return this.checkHold(facelets, now);
      const before = g.mistakes;
      g.push(face, amount);
      this.started = true;
      this.ticked = false;
      this.lastAt = now;
      if (g.mistakes > before) this.slip('wrong');
      else if (this.hinted && !g.stack.length && this.part() !== this.hintPart) this.hinted = false; // that part is done: the help fades again
      if (g.done()) this.finish(facelets, now);
    }
  }

  /** Help comes back (wrong turn, stall, or asked for), and this run no longer counts as clean. */
  slip(why) {
    this.note = why;
    this.clean = false;
    if (this.phase === 'hold') this.holdShown = true;
    else { this.hinted = true; this.hintPart = this.part(); }
    if (this.fading() && this.progress[this.stage]) { this.progress[this.stage] = 0; this.save(); }
  }

  /** Call now and then: a stall in the middle of a run brings the hint back. True if it just did. */
  tick(now) {
    if (this.phase !== 'run' || !this.fading() || !this.started || this.hinted || this.guide.stack.length) return false;
    if (now - this.lastAt < STALL_MS) return false;
    this.slip('stall');
    return true;
  }

  /** The Hint button. */
  hint() {
    if (!this.fading()) return;
    if (this.phase === 'run' ? !this.hinted : this.phase === 'hold' && !this.holdShown) this.slip('hint');
  }

  /** True if the hold check says how to turn the top (in the last stage only once help is needed). */
  holdHelp() { return this.stage !== 'picture' || this.holdShown; }

  /** What help is on screen: `letters` 'all', or the index of the one part shown (-1: none); part names; arrows on the cube. */
  help() {
    if (!this.fading()) return { letters: 'all', names: true, arrows: true };
    return { letters: this.hinted ? this.hintPart : -1, names: this.stage === 'names', arrows: this.hinted };
  }

  finish(facelets, now) {
    const stage = this.stage, p = this.progress;
    if (this.inParts()) { // every part done: now all of it in one go
      this.joined = true;
      this.last = { stage, parts: true };
      return this.prepare(facelets, now);
    }
    let moved;
    if (this.fading()) {
      p[stage] = this.clean ? (p[stage] || 0) + 1 : 0;
      moved = p[stage] >= NEED[stage] && this.pass(stage);
    } else moved = this.pass(stage);
    this.last = { stage, clean: this.clean };
    if (stage === 'picture' && moved) { p.hands = this.today(); this.earned = true; }
    this.save();
    if (this.earned) { this.phase = 'hands'; return; }
    this.joined = false;
    if (moved) { // the first time a stage is passed, the next one starts by itself
      this.stage = STAGES[STAGES.findIndex((s) => s.id === stage) + 1].id;
      this.last.next = this.stage;
    }
    if (this.once) { this.phase = 'done'; return; }
    this.prepare(facelets, now);
  }
}
