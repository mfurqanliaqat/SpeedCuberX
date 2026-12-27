// Practice states for the four last-layer steps (the SECTIONS in algs.js, in
// order): yellow cross, yellow face, corners, edges. A case is set up so that
// its algorithm finishes that step and nothing more: whatever the later steps
// would fix is left scrambled, differently every time.
import { Cube, SLOTS, invertAlg } from './cube.js';
import { SECTIONS, OLL_CORNERS, PLL_CORNERS, PLL_EDGES } from './algs.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const turns = () => 'U '.repeat(Math.floor(Math.random() * 4));

/** What is left to do once `step` is finished, as moves from solved (yellow on top). */
function leftOver(step) {
  if (step === 3) return ''; // edges are the last step: the cube ends solved
  const edges = invertAlg(pick(PLL_EDGES).alg);
  if (step === 2) return edges; // corners done, edges still to permute
  const corners = Math.random() < 0.75 ? invertAlg(pick(PLL_CORNERS).alg) : '';
  const permuted = `${corners} ${turns()}${edges} ${turns()}`; // yellow face done
  return step === 1 ? permuted : `${permuted}${invertAlg(pick(OLL_CORNERS).alg)} ${turns()}`; // yellow cross only
}

/**
 * Facelets of a fresh case for `alg`, as the cube reports them (white = U),
 * with `auf` extra U turns to recognise. Algorithms are written yellow on
 * top, hence the z2 around everything.
 */
export function caseTarget(step, alg, auf = 0) {
  return new Cube().apply(`z2 ${leftOver(step)} ${invertAlg(alg)} ${'U '.repeat(auf)}z2`).toString();
}

// Yellow is the cube's D face. Its four edge stickers, and every corner sticker.
const pieces = (p) => p.filter((v) => v !== 0).length;
const YELLOW_EDGES = SLOTS.map((s, i) => i).filter((i) => SLOTS[i].face === 'D' && pieces(SLOTS[i].pos) === 2);
const CORNERS = SLOTS.map((s, i) => i).filter((i) => pieces(SLOTS[i].pos) === 3);

/** True once the cube (white = U on the bottom) has `step` finished. */
export function stepDone(cube, step) {
  const p = cube.phases('U');
  if (step === 0) return p.f2l && cube.slotsOk(YELLOW_EDGES);
  if (step === 1) return p.oll;
  if (step === 2) return p.oll && cube.slotsOk(CORNERS);
  return p.solved;
}

const U_TURNS = ['', 'U', 'U2', "U'"];
// Yellow on top: `moves` as the cube reports them.
const yellowUp = (cube, moves) => cube.clone().apply(`z2 ${moves} z2`);
/** How many U turns away the cube is from having `step` finished, or -1. */
const turnsFrom = (cube, step) => U_TURNS.findIndex((u) => stepDone(yellowUp(cube, u), step));

/**
 * Which last-layer case the cube shows (white = U on the bottom, first two
 * layers solved) and how to do it: `{ step, alg, moves }` where `moves` is
 * the algorithm with the U turns it needs before and, for the last step,
 * after. `more` is set when this step takes the algorithm twice (the other
 * corner cycle, with only one A perm learned). Otherwise `{ error }`:
 * 'f2l', 'solved', 'turn' (only a U turn is left) or 'unknown'.
 */
export function recognise(facelets) {
  const cube = new Cube(facelets), p = cube.phases('U');
  if (p.solved) return { error: 'solved' };
  if (!p.f2l) return { error: 'f2l' };
  const step = [0, 1, 2, 3].find((s) => turnsFrom(cube, s) < 0);
  if (step == null) return { error: 'turn' };
  const tries = [];
  for (const pre of U_TURNS) {
    for (const alg of SECTIONS[step].algs) {
      const after = yellowUp(cube, `${pre} ${alg.alg}`), post = turnsFrom(after, step);
      const found = { step, alg, moves: `${pre} ${alg.alg} ${step === 3 && post > 0 ? U_TURNS[post] : ''}`.trim() };
      if (post >= 0) return found;
      tries.push({ after, found });
    }
  }
  const twice = tries.find(({ after }) => U_TURNS.some((pre) => SECTIONS[step].algs
    .some((alg) => turnsFrom(yellowUp(after, `${pre} ${alg.alg}`), step) >= 0)));
  return twice ? { ...twice.found, more: true } : { error: 'unknown' };
}
