// The daily session of Learn: a few minutes the app puts together.
//
//   first   the next new case on the path, on its practice ladder
//   then    cases that are in the hands and due (due.js), one run each, from
//           memory: the case is put on the cube without being named
//
// Getting from one review to the next should cost few turns. So the cases are
// put on the cube the way they meet in a solve: one setup leaves a last layer
// whose first case is due, and doing that case leaves the next due one, up to
// four in a row (yellow cross, yellow face, corners, edges). After each run
// the cube is looked at again: a due case that is on it already comes next,
// with no setup at all.
//
// This file is the logic only: no screen, no storage, no clock of its own.
import { Cube, invertAlg, parseAlg, formatMove } from './cube.js';
import { simplify } from './scramble.js';
import { LL_GOALS } from './algCase.js';
import { holdTurn, holdsOf, setupAlg } from './ladder.js';
import { dueDay, isDue, reviewed } from './due.js';
import { keyOf } from './choice.js';

export const FRESH_SHARE = 0.6; // of the time, for the new case, while reviews are waiting
const VARIANTS = 6; // ways round the same chain can sit: the shortest setup wins

const shuffled = (list, random) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/**
 * What a session today would hold. `path` is the cases in learning order,
 * `rungs` the ladder progress and `reviews` the review data, both per
 * algorithm of a case (keyOf).
 * @returns {{fresh: object|null, due: object[], hands: object[]}} the next new
 * case, the cases due (longest overdue first), and every case in the hands
 */
export function planDay({ path, rungs = {}, reviews = {}, today }) {
  const hands = path.filter((c) => rungs[keyOf(c)]?.hands);
  const day = (c) => dueDay(reviews[keyOf(c)], rungs[keyOf(c)].hands);
  const due = hands.filter((c) => isDue(reviews[keyOf(c)], rungs[keyOf(c)].hands, today))
    .map((c, i) => [c, i]).sort(([a, i], [b, j]) => day(a).localeCompare(day(b)) || i - j).map(([c]) => c);
  return { fresh: path.find((c) => !rungs[keyOf(c)]?.hands) ?? null, due, hands };
}

/** One case from each step, in the order of a solve: the first of `cases` for each. */
export const chainOf = (cases) => LL_GOALS.map((g) => cases.find((c) => c.goal === g)).filter(Boolean);

const holdCount = new Map(); // by goal and algorithm: a case held another way has other holds
const holds = (c) => { const k = `${c.goal} ${c.alg}`; return holdCount.get(k) ?? holdCount.set(k, holdsOf(c).length).get(k); };

/**
 * How each case of a chain sits: turns of the top away from its picture.
 * The last one sits any way round. One that is followed by another sits as in
 * its picture if several holds are right for it: then it starts at once, and
 * what it leaves is known.
 */
export const chainSpins = (chain, random = Math.random) => chain.map((c, i) =>
  (holds(c) === 4 || (holds(c) > 1 && i < chain.length - 1) ? 0 : Math.floor(random() * 4)));

/**
 * The cube, as it reports itself, with a chain on it: the first case shows,
 * and each algorithm, done from its hold, leaves the next case. After the
 * last one every step these cases belong to is finished.
 */
export function chainState(chain, spins = chain.map(() => 0)) {
  return new Cube().apply(`z2 ${chainMoves(chain, spins)} z2`).toString();
}
const chainMoves = (chain, spins) => chain.map((c, i) => `${invertAlg(c.alg)} ${'U '.repeat(spins[i])}`).reverse().join(' ');

/**
 * The same chain without the solver: the algorithms backwards, the last case
 * first. It works from any cube that has the step of the last case finished.
 */
export function chainAlg(chain, spins = chain.map(() => 0)) {
  if (chain.length === 1) return setupAlg(chain[0], spins[0]);
  return simplify(parseAlg(chainMoves(chain, spins))).map(formatMove).join(' ');
}

/** The one of `cases` that is on the cube now, if any. */
export const onCube = (facelets, cases) => cases.find((c) => holdTurn(facelets, c) !== null) ?? null;

/**
 * One session. Ask `next` for what to do, first at the start and then after
 * every run; tell it the result of a review with `record`.
 *
 * `fresh`: the new case, or null. `due`: the cases to review, most pressing
 * first. `free`: free practice, which leaves the review dates alone.
 * `minutes` is a soft target: nothing is cut short, the session just does not
 * start anything new once the time is up.
 */
export class Daily {
  constructor({ fresh = null, due = [], minutes = 5, free = false, random = Math.random, now = 0 } = {}) {
    this.fresh = fresh;
    this.queue = free ? shuffled(due, random) : [...due];
    this.planned = this.queue.length;
    this.free = free;
    this.limit = minutes * 60000;
    this.random = random;
    this.startedAt = now;
    this.done = []; // reviews: { c, clean, entry }
    this.freshOpen = !!fresh; // false once the new case is in the hands
    this.reviewing = false;
    this.chain = [];
    this.now = null; // what is being done
    this.over = null; // 'time', or 'all' when nothing is left to do
  }

  /** The new case got in the hands. */
  freshDone() { this.freshOpen = false; }

  /**
   * What comes now: { kind: 'new' | 'review', c, ready } or null when the
   * session is over (`over` says why). `ready` is set if the case is on the
   * cube already. `facelets` is the cube as it reports itself, if connected.
   */
  next(facelets, now) {
    const spent = now - this.startedAt;
    if (this.now && spent >= this.limit) return this.end('time'); // the first thing is always done
    if (this.freshOpen && !this.reviewing && (!this.queue.length || spent < this.limit * FRESH_SHARE)) return this.step('new', this.fresh);
    if (this.queue.length) {
      this.reviewing = true;
      const here = facelets ? onCube(facelets, this.queue) : null;
      this.chain = here ? [here] : chainOf(this.queue);
      return this.step('review', this.chain[0], !!here);
    }
    if (this.freshOpen) return this.step('new', this.fresh);
    return this.end('all');
  }

  step(kind, c, ready = false) { return (this.now = { kind, c, ready }); }

  end(why) {
    this.over = why;
    this.now = null;
    return null;
  }

  /**
   * Where the solver should take the cube for the review at hand: the chain
   * that starts with it, sitting a few different ways round. `short` is the
   * way without the solver, for a cube that has the step of `last` finished.
   */
  route() {
    const spins = Array.from({ length: VARIANTS }, () => chainSpins(this.chain, this.random));
    return {
      targets: [...new Set(spins.map((s) => chainState(this.chain, s)))],
      short: { alg: chainAlg(this.chain, spins[0]), last: this.chain.at(-1) },
    };
  }

  /**
   * A review is finished. `entry` is what was kept for the case so far.
   * Returns what to keep now, or null in free practice.
   */
  record(c, clean, entry, today) {
    this.queue = this.queue.filter((x) => x.id !== c.id);
    const kept = this.free ? null : reviewed(entry, clean, today);
    this.done.push({ c, clean, entry: kept });
    return kept;
  }
}
