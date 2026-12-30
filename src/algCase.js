// Practice states for algorithm cases. Every case has a goal: what its
// algorithm finishes. A case is set up so that the algorithm reaches that goal
// and nothing more: whatever the later steps would fix is left scrambled,
// differently every time.
//
//   'f2l'          first two layers done (the last pair goes in)
//   'oll-edges'    yellow cross          (2-look OLL, step 1)
//   'oll'          yellow face
//   'pll-corners'  corners in place      (2-look PLL, step 1)
//   'solved'       cube solved
//
// The four last-layer goals also go by number (0 to 3), the order they are done in.
import { Cube, SLOTS, invertAlg } from './cube.js';
import { SECTIONS, OLL_CORNERS, PLL_CORNERS, PLL_EDGES } from './algs.js';
import { inUse } from './choice.js';

export const LL_GOALS = ['oll-edges', 'oll', 'pll-corners', 'solved'];
export const GOAL_DONE = { 'f2l': 'pair in its slot', 'oll-edges': 'yellow cross done', 'oll': 'yellow face done', 'pll-corners': 'corners in place', 'solved': 'cube solved' };
const goalOf = (g) => (typeof g === 'number' ? LL_GOALS[g] : g);

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const turns = () => 'U '.repeat(Math.floor(Math.random() * 4));

/** What is left to do once `goal` is reached, as moves from solved (yellow on top). */
function leftOver(goal) {
  if (goal === 'solved') return ''; // the last step: the cube ends solved
  const edges = invertAlg(pick(PLL_EDGES).alg);
  if (goal === 'pll-corners') return edges; // corners done, edges still to permute
  const corners = Math.random() < 0.75 ? invertAlg(pick(PLL_CORNERS).alg) : '';
  const permuted = `${corners} ${turns()}${edges} ${turns()}`; // yellow face done
  if (goal === 'oll') return permuted;
  const cross = `${permuted}${invertAlg(pick(OLL_CORNERS).alg)} ${turns()}`; // yellow cross only
  return goal === 'oll-edges' ? cross : `${cross}${invertAlg(pick(SECTIONS[0].algs).alg)} ${turns()}`; // f2l: any last layer
}

/**
 * Facelets of a fresh case for `alg`, as the cube reports them (white = U),
 * with `auf` extra U turns to recognise. Algorithms are written yellow on
 * top, hence the z2 around everything.
 */
export function caseTarget(goal, alg, auf = 0) {
  return new Cube().apply(`z2 ${leftOver(goalOf(goal))} ${invertAlg(alg)} ${'U '.repeat(auf)}z2`).toString();
}

// Yellow is the cube's D face. Its four edge stickers, and every corner sticker.
const pieces = (p) => p.filter((v) => v !== 0).length;
const YELLOW_EDGES = SLOTS.map((s, i) => i).filter((i) => SLOTS[i].face === 'D' && pieces(SLOTS[i].pos) === 2);
const CORNERS = SLOTS.map((s, i) => i).filter((i) => pieces(SLOTS[i].pos) === 3);

/** True once the cube (white = U on the bottom) has `step` finished. */
export function stepDone(cube, goal) {
  const p = cube.phases('U'), g = goalOf(goal);
  if (g === 'f2l') return p.f2l;
  if (g === 'oll-edges') return p.f2l && cube.slotsOk(YELLOW_EDGES);
  if (g === 'oll') return p.oll;
  if (g === 'pll-corners') return p.oll && cube.slotsOk(CORNERS);
  return p.solved;
}

const U_TURNS = ['', 'U', 'U2', "U'"];
// The 2-look cases with the algorithms in use, each with its goal: what recognise() knows unless told otherwise.
const beginner = () => SECTIONS.flatMap((s, i) => s.algs.map((a) => ({ ...inUse(a), kind: s.kind, goal: LL_GOALS[i] })));
// Yellow on top: `moves` as the cube reports them.
const yellowUp = (cube, moves) => cube.clone().apply(`z2 ${moves} z2`);
/** How many U turns away the cube is from having `step` finished, or -1. */
const turnsFrom = (cube, step) => U_TURNS.findIndex((u) => stepDone(yellowUp(cube, u), step));

/**
 * Which last-layer case, out of `cases`, the cube shows (white = U on the
 * bottom, first two layers solved) and how to do it: `{ step, goal, alg, moves }` where `moves` is
 * the algorithm with the U turns it needs before and, for the last step,
 * after. `more` is set when this step takes the algorithm twice (the other
 * corner cycle, with only one A perm learned). Otherwise `{ error }`:
 * 'f2l', 'solved', 'turn' (only a U turn is left) or 'unknown'.
 */
export function recognise(facelets, cases = beginner()) {
  const cube = new Cube(facelets), p = cube.phases('U');
  if (p.solved) return { error: 'solved' };
  if (!p.f2l) return { error: 'f2l' };
  const open = LL_GOALS.filter((g) => turnsFrom(cube, g) < 0);
  if (!open.length) return { error: 'turn' };
  // The earliest unfinished goal that the given cases can reach comes first.
  for (const goal of open) {
    const algs = cases.filter((a) => a.goal === goal), step = LL_GOALS.indexOf(goal), tries = [];
    for (const pre of U_TURNS) {
      for (const alg of algs) {
        const after = yellowUp(cube, `${pre} ${alg.alg}`), post = turnsFrom(after, goal);
        const found = { step, goal, alg, moves: `${pre} ${alg.alg} ${goal === 'solved' && post > 0 ? U_TURNS[post] : ''}`.trim() };
        if (post >= 0) return found;
        tries.push({ after, found });
      }
    }
    const twice = tries.find(({ after }) => U_TURNS.some((pre) => algs
      .some((alg) => turnsFrom(yellowUp(after, `${pre} ${alg.alg}`), goal) >= 0)));
    if (twice) return { ...twice.found, more: true };
  }
  return { error: 'unknown' };
}
