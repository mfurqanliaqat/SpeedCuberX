// How the cube is held: which colour is on top and which faces you.
//
// The cube names its own faces white = U, green = F, red = R (and yellow = D,
// blue = B, orange = L). Scramble and setup moves arrive in those names; they
// are shown, and the 3D cube is turned, for the hold picked in Settings. Any
// of the 24 holds works: a whole-cube turn only renames the faces and leaves
// the turn directions alone.
import { MOVES } from './cube.js';

export const COLOUR = { U: 'white', D: 'yellow', F: 'green', B: 'blue', R: 'red', L: 'orange' };
export const OPPOSITE = { U: 'D', D: 'U', F: 'B', B: 'F', R: 'L', L: 'R' };
const SIDES = Object.keys(COLOUR);

/** `top`, `front`: cube faces. `flip`: turn the cube over for solving (cross on the bottom). */
export const hold = { top: 'U', front: 'F', flip: true };

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const faceAlong = (v) => SIDES.find((f) => MOVES[f].axis.every((x, i) => x === v[i]));

/** The sides that can face you with `top` on top: every side but it and its opposite. */
export const frontsFor = (top) => SIDES.filter((f) => f !== top && f !== OPPOSITE[top]);

/** Which cube face is held where, as position → cube face: { U: top, F: front, R: …, … }. */
export function frame(top = hold.top, front = hold.front) {
  const right = faceAlong(cross(MOVES[top].axis, MOVES[front].axis));
  return { U: top, D: OPPOSITE[top], F: front, B: OPPOSITE[front], R: right, L: OPPOSITE[right] };
}

const invert = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k]));
const rename = (alg, map) => alg.replace(/[UDFBRL]/g, (f) => map[f]);

/** Face turns in the cube's own names, renamed for the hold. */
export const held = (alg) => rename(alg, invert(frame()));
/** Face turns written for the hold, in the cube's own names. */
export const cubeNames = (alg) => rename(alg, frame());

/** For the 3D cube: where the cube's R, U and F faces are held. */
const viewOf = (top, front) => {
  const at = invert(frame(top, front));
  return { R: at.R, U: at.U, F: at.F };
};
/** The 3D cube while it is not being solved. */
export const restView = () => viewOf(hold.top, hold.front);
/** The 3D cube while solving: turned over if that is switched on. */
export const solveView = () => viewOf(hold.flip ? OPPOSITE[hold.top] : hold.top, hold.front);
export const restText = () => `${COLOUR[hold.top]} on top, ${COLOUR[hold.front]} in front`;

/** Make a stored hold usable: a front that cannot go with the top is replaced. */
export function validHold(top, front) {
  const t = SIDES.includes(top) ? top : 'U', fronts = frontsFor(t);
  return { top: t, front: fronts.includes(front) ? front : fronts.includes('F') ? 'F' : fronts[0] };
}
