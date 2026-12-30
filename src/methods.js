// Solving methods, as data. A method is a list of steps; a step has sets of
// cases to learn and train; a set is split into groups shown under one heading.
//
// `goal` is what an algorithm of that group finishes (see algCase.js), `kind`
// is which picture shows its cases, and `level` says who the set is for:
// 'beginner' sets are the short way in, 'full' sets are the whole step.
// A group's `id`, where it has one, is what its help texts are keyed by.
//
// CFOP is the only method so far. Another one (Roux, ZZ, ...) is a new entry
// here plus its algorithm file; the Learn and Training pages read this list.
import { OLL_EDGES, OLL_CORNERS, PLL_CORNERS, PLL_EDGES } from './algs.js';
import { F2L_FULL, OLL_FULL, PLL_FULL } from './cfopFull.js';
import { inUse } from './choice.js';

export const METHODS = [
  {
    id: 'cfop',
    name: 'CFOP',
    steps: [
      {
        id: 'cross', name: 'Cross', about: 'Four white edges around the white centre, each matching its side.',
        tips: [
          'Build the cross on the bottom. You stop flipping the cube to look for pieces.',
          'There is nothing to memorise here: find a white edge, turn it to its side colour, then down.',
          'Later, plan all four edges during inspection and do them without stopping (aim for 8 moves or fewer).',
        ],
        train: 'cross', sets: [],
      },
      {
        id: 'f2l', name: 'F2L', about: 'First two layers: pair a corner with its edge and put both in their slot.',
        tips: [
          'Start with the first four cases. Everything else is: get the pieces to the top, make one of those four.',
          'Try to see why each case works, more than its letters. Most people solve F2L by feel.',
          'Each case is shown for the front-right slot, white on the bottom.',
        ],
        train: 'f2l',
        sets: [{ id: 'f2l-full', title: 'F2L', level: 'full', kind: 'f2l', goal: 'f2l', groups: F2L_FULL }],
      },
      {
        id: 'oll', name: 'OLL', about: 'Turn every piece of the last layer so the top is all yellow.',
        tips: [
          '2-look does it in two short steps with 10 algorithms: first a yellow cross, then the whole face.',
          'Full OLL does it in one step with 57. Come back for it once 2-look feels automatic.',
        ],
        train: 'oll',
        sets: [
          { id: 'oll-2look', title: '2-look OLL', short: '2-look · start here', level: 'beginner', kind: 'oll', groups: [
            { id: 'oll-2look-edges', title: 'Step 1: yellow cross', goal: 'oll-edges', algs: OLL_EDGES },
            { id: 'oll-2look-corners', title: 'Step 2: yellow face', goal: 'oll', algs: OLL_CORNERS },
          ] },
          { id: 'oll-full', title: 'Full OLL', short: 'Full', level: 'full', kind: 'oll', goal: 'oll', groups: OLL_FULL },
        ],
      },
      {
        id: 'pll', name: 'PLL', about: 'Move the last-layer pieces to their places to finish the cube.',
        tips: [
          '2-look does it with 6 algorithms: corners first, then edges.',
          'Full PLL finishes in one step with 21. It is the best next set to learn after 2-look.',
        ],
        train: 'pll',
        sets: [
          { id: 'pll-2look', title: '2-look PLL', short: '2-look · start here', level: 'beginner', kind: 'pll', groups: [
            { id: 'pll-2look-corners', title: 'Step 1: corners', goal: 'pll-corners', algs: PLL_CORNERS },
            { id: 'pll-2look-edges', title: 'Step 2: edges', goal: 'solved', algs: PLL_EDGES },
          ] },
          { id: 'pll-full', title: 'Full PLL', short: 'Full', level: 'full', kind: 'pll', goal: 'solved', groups: PLL_FULL },
        ],
      },
    ],
  },
];

/**
 * The groups of a set, each with its `cases`: every case with its group's (or the set's) goal, the set's kind, and
 * the titles of its group and set. A case that offers more than one algorithm comes with the one in use (choice.js).
 * This and `casesOf` are the only readers of the lists in the algorithm files: ask again after a pick has changed,
 * nothing here is kept. `picks` is for tests; left out, it is what the user has picked.
 */
export const groupsOf = (set, picks) => set.groups.map((g) => ({
  ...g, cases: g.algs.map((a) => ({ ...inUse(a, picks), kind: set.kind, goal: g.goal ?? set.goal, group: g.title, groupId: g.id, set: set.title })),
}));

/** Every case of a set, as `groupsOf` gives them. */
export const casesOf = (set, picks) => groupsOf(set, picks).flatMap((g) => g.cases);

export const method = (id) => METHODS.find((m) => m.id === id);
export const allSets = (m = METHODS[0]) => m.steps.flatMap((s) => s.sets);
