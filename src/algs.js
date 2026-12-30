// Algorithms for the beginner → CFOP path. All are written for yellow on top,
// white on bottom, and are checked in test/cube.test.js.

// The 2-look cases are in the order they are best learned: each one builds on
// the ones before it. `sub` sorts the yellow-face cases by how many yellow
// corners are on top. `alts` are other algorithms for the same job, which the
// user can pick on the Learn page (choice.js turns the pick into the case in
// use). An alt has a `key` and a `label`; one with an `id` is another case of
// the full set that finishes the same step, and one with `oldTimes` is the
// algorithm the app showed for this case in earlier versions.
// How to spot, hold and break down each case, for every algorithm, is in caseHelp.js.

export const OLL_EDGES = [
  { id: 'oll-line', name: 'Line', alg: "F R U R' U' F'", alts: [{ key: 'corners', alg: "R U R' U' M' U R U' r'", label: 'Keeps the corners' }] },
  { id: 'oll-l', name: 'L shape', alg: "f R U R' U' f'", alts: [{ key: 'corners', alg: "r U R' U' M U R U' R'", label: 'Keeps the corners' }] },
  { id: 'oll-dot', name: 'Dot', alg: "F R U R' U' F' f R U R' U' f'" },
];

export const OLL_CORNERS = [
  { id: 'oll-sune', name: 'Sune', sub: 'one', alg: "R U R' U R U2 R'" },
  { id: 'oll-antisune', name: 'Antisune', sub: 'one', alg: "R U2 R' U' R U' R'", alts: [{ key: 'left', alg: "L' U' L U' L' U2 L", label: 'Left-hand mirror' }] },
  { id: 'oll-h', name: 'H', sub: 'none', alg: "F R U R' U' R U R' U' R U R' U' F'", alts: [{ key: 'fast', alg: "R U R' U R U' R' U R U2 R'", label: 'Faster', oldTimes: true }] },
  { id: 'oll-pi', name: 'Pi', sub: 'none', alg: "R U2 R2 U' R2 U' R2 U2 R" },
  { id: 'oll-headlights', name: 'Headlights', sub: 'two', alg: "R2 D R' U2 R D' R' U2 R'" },
  { id: 'oll-t', name: 'T', sub: 'two', alg: "r U R' U' r' F R F'" },
  { id: 'oll-bowtie', name: 'Bowtie', sub: 'two', alg: "F' r U R' U' r' F R" },
];

// Either corner algorithm puts the corners in place; the edges come after.
export const PLL_CORNERS = [
  { id: 'pll-y', name: 'Diagonal (Y perm)', alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'" },
  { id: 'pll-t', name: 'Headlights (T perm)', alg: "R U R' U' R' F R2 U' R' U' R U R' F'", alts: [{ key: 'a', id: 'pll-a', name: 'Headlights (A perm)', alg: "x R' U R' D2 R U' R' D2 R2 x'", label: 'Faster' }] },
];

export const PLL_EDGES = [
  { id: 'pll-ua', name: 'Ua', alg: "R U' R U R U R U' R' U' R2" },
  { id: 'pll-ub', name: 'Ub', alg: "R2 U R U R' U' R' U' R' U R'" },
  { id: 'pll-h', name: 'H', alg: 'M2 U M2 U2 M2 U M2' },
  { id: 'pll-z', name: 'Z', alg: "M2 U M2 U M' U2 M2 U2 M' U2" },
];

// Finger-trick drills. Each one repeated `reps` times returns the cube to
// where it started (checked in test/cube.test.js).
export const TRIGGERS = [
  { id: 'sexy', name: 'Sexy move', alg: "R U R' U'", reps: 6, note: 'Right index flicks U, wrist turns R.' },
  { id: 'reverse-sexy', name: 'Reverse sexy', alg: "U R U' R'", reps: 6 },
  { id: 'left-sexy', name: 'Left sexy', alg: "L' U' L U", reps: 6, note: 'Mirror of the sexy move.' },
  { id: 'sledge', name: 'Sledgehammer', alg: "R' F R F'", reps: 6, note: 'Left thumb or index pushes F.' },
  { id: 'hedge', name: 'Hedgeslammer', alg: "F R' F' R", reps: 6 },
  { id: 'sune', name: 'Sune', alg: "R U R' U R U2 R'", reps: 6, note: 'Use U2 as a double flick.' },
  { id: 'antisune', name: 'Antisune', alg: "R U2 R' U' R U' R'", reps: 6 },
];

export const SECTIONS = [
  { title: '2-look OLL · step 1: yellow cross', kind: 'oll', algs: OLL_EDGES },
  { title: '2-look OLL · step 2: yellow face', kind: 'oll', algs: OLL_CORNERS },
  { title: '2-look PLL · step 1: corners', kind: 'pll', algs: PLL_CORNERS },
  { title: '2-look PLL · step 2: edges', kind: 'pll', algs: PLL_EDGES },
];
