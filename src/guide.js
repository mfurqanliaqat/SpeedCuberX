// Walks a written algorithm on a real smart cube.
//
// Algorithms are written for how the cube is held (yellow on top), with wide
// moves, slices and whole-cube rotations. The cube itself only reports turns
// of its six faces, named by their centres (GAN: white = U, green = F). So
// each written move is translated into the face turns the cube will report,
// while a frame keeps track of which of the cube's faces is where in the
// hands:
//   R        the face held on the right turns
//   r        = L x   the opposite face turns the same way, then the hold changes
//   M        = R L' x'   both outer faces turn (in either order), hold changes
//   x, y, z  nothing is reported, only the hold changes
// (identities checked in test/cube.test.js).
import { Cube, parseAlg, formatMove } from './cube.js';

const OPP = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
const SLICE_FACE = { M: 'L', E: 'D', S: 'F' }; // the face a slice turns with
const FACE_SLICE = { L: 'M', D: 'E', F: 'S' };
const ROTATION_FACE = { x: 'R', y: 'U', z: 'F' };
const dist = (a) => Math.min(a, 4 - a); // quarter turns still owed

/** The middle layer between cube face `g` and its opposite, turning like `g`. */
const sliceMove = (g, amount) => (FACE_SLICE[g]
  ? formatMove({ base: FACE_SLICE[g], amount })
  : formatMove({ base: FACE_SLICE[OPP[g]], amount: 4 - amount }));

/**
 * Same interface as ScrambleTracker (index, stack, mistakes, push, fixes,
 * remaining, done), plus what the 3D view needs: `hint()` is the next turn in
 * the cube's own face names and `basis()` is how the cube is held right now.
 */
export class AlgGuide {
  /** `hold`: rotation from the cube's home position to how it is held (z2 = yellow on top). */
  constructor(alg, hold = 'z2') {
    // A cube whose centre "colours" are the real cube's face names: after a
    // rotation, center(X) is the cube face now held at X.
    const frame = new Cube().apply(hold);
    const snapshot = () => Object.fromEntries(Object.keys(OPP).map((h) => [h, frame.center(h)]));
    this.steps = parseAlg(alg).map((m) => {
      const at = snapshot(), step = { ...m, label: formatMove(m), at, owed: {} };
      const upper = m.base.toUpperCase();
      if (ROTATION_FACE[m.base]) step.kind = 'rotation';
      else if (SLICE_FACE[m.base]) {
        const face = SLICE_FACE[m.base];
        step.kind = 'slice';
        step.owed = { [at[OPP[face]]]: m.amount, [at[face]]: 4 - m.amount };
        step.lead = at[OPP[face]]; // its owed amount is the slice's
        step.turns = at[face];
      } else if (m.base !== upper) {
        step.kind = 'wide';
        step.owed = { [at[OPP[upper]]]: m.amount };
        step.lead = at[OPP[upper]];
        step.turns = at[upper];
      } else {
        step.kind = 'face';
        step.owed = { [at[upper]]: m.amount };
        step.lead = step.turns = at[upper];
      }
      step.full = { ...step.owed };
      frame.turn(m.base, m.amount);
      return step;
    });
    this.end = snapshot();
    this.index = 0;
    this.stack = [];
    this.mistakes = 0;
    this.skipRotations();
  }

  /** Whole-cube rotations can't be detected: step over them. */
  skipRotations() {
    while (this.steps[this.index]?.kind === 'rotation') this.index++;
  }

  /** amount: 1 = clockwise, 3 = counter-clockwise, in the cube's own face names. */
  push(face, amount) {
    const top = this.stack[this.stack.length - 1], step = this.steps[this.index];
    if (top) {
      if (top.base === face) {
        const before = dist(top.amount);
        top.amount = (top.amount + amount) % 4;
        if (dist(top.amount) > before) this.mistakes++;
        if (!top.amount) this.stack.pop();
      } else {
        this.stack.push({ base: face, amount });
        this.mistakes++;
      }
    } else if (step && face in step.owed) {
      const before = dist(step.owed[face]);
      step.owed[face] = (step.owed[face] - amount + 4) % 4;
      // Turning part of the step back is not a wrong turn, overshooting it is.
      if (dist(step.owed[face]) > before && !this.within(step, face)) this.mistakes++;
      if (Object.values(step.owed).every((a) => !a)) {
        this.index++;
        this.skipRotations();
      }
    } else if (this.stepBack(face, amount)) {
      // Took the previous move back: the algorithm is one step earlier again.
    } else {
      this.stack.push({ base: face, amount });
      this.mistakes++;
    }
  }

  /** True if what `face` still owes is part of the written move, not a turn beyond it. */
  within(step, face) {
    const owed = step.owed[face], full = step.full[face];
    return !owed || owed === full || full === 2;
  }

  /**
   * If the current step is untouched and this turn undoes (part of) the move
   * before it, reopen that move: the user is going back, not going wrong.
   */
  stepBack(face, amount) {
    const step = this.steps[this.index];
    if (step && Object.keys(step.owed).some((f) => step.owed[f] !== step.full[f])) return false;
    let j = this.index - 1;
    while (j >= 0 && this.steps[j].kind === 'rotation') j--;
    const prev = this.steps[j];
    if (!prev || !(face in prev.owed)) return false;
    const owed = (4 - amount) % 4;
    if (prev.full[face] !== 2 && owed !== prev.full[face]) return false; // same way again, not an undo
    prev.owed[face] = owed;
    this.index = j;
    return true;
  }

  /** Which cube face is held where: { U: 'D', R: 'L', ... } (held position → cube face). */
  frame() { return this.steps[this.index]?.at ?? this.end; }

  /** Held position of each of the cube's R, U and F faces, for turning the 3D view. */
  basis() {
    const at = this.frame(), held = (g) => Object.keys(at).find((h) => at[h] === g);
    return { R: held('R'), U: held('U'), F: held('F') };
  }

  /** Wrong turns to undo, newest first, named as the cube is held. */
  fixes() {
    const at = this.frame(), held = (g) => Object.keys(at).find((h) => at[h] === g);
    return this.stack.slice().reverse().map((m) => formatMove({ base: held(m.base), amount: 4 - m.amount }));
  }

  /** True while the current step is still the whole written move (nothing half done). */
  whole(step) {
    const faces = Object.keys(step.owed);
    return faces.length === 1 || (step.owed[faces[0]] + step.owed[faces[1]]) % 4 === 0;
  }

  /** What is still owed on the current step in the algorithm's notation, e.g. "R" after half of an R2. */
  remaining() {
    const step = this.steps[this.index];
    if (!step) return '';
    return this.whole(step) ? formatMove({ base: step.base, amount: step.owed[step.lead] }) : step.label;
  }

  /** The next turn for the arrows, in the cube's own faces: "L'", wide "l2", slice "M". */
  hint() {
    const fix = this.stack[this.stack.length - 1];
    if (fix) return formatMove({ base: fix.base, amount: 4 - fix.amount });
    const step = this.steps[this.index];
    if (!step) return '';
    if (!this.whole(step)) { // half of a slice is done: show the outer face still to turn
      const face = Object.keys(step.owed).find((f) => step.owed[f]);
      return formatMove({ base: face, amount: step.owed[face] });
    }
    const amount = step.owed[step.lead];
    if (step.kind === 'slice') return sliceMove(step.turns, amount);
    return formatMove({ base: step.kind === 'wide' ? step.turns.toLowerCase() : step.turns, amount });
  }

  /** Rotations to make by hand just before the current step, e.g. "x", or ''. */
  wholeCube() {
    const out = [];
    for (let i = this.index - 1; i >= 0 && this.steps[i].kind === 'rotation'; i--) out.unshift(this.steps[i].label);
    return out.join(' ');
  }

  done() { return this.index >= this.steps.length && !this.stack.length; }
}
