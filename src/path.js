// The learning path: the 16 beginner cases (2-look OLL, then 2-look PLL) in
// the order they are best learned, which is the order they are listed in
// algs.js. One case is "next": the first one that is not in the hands yet.
// Nothing is locked; the path only says where to go on.
//
// Each case is there with the algorithm in use, and its progress is that of
// this algorithm (keyOf): a case whose algorithm was switched is on the path
// with what was practised with the new one.
import { allSets, casesOf } from './methods.js';
import { keyOf } from './choice.js';

/** The path as it is now, with the algorithms in use. `picks` is for tests. */
export const learnPath = (picks) => allSets().filter((s) => s.level === 'beginner').flatMap((s) => casesOf(s, picks));

/** The path with every case on its main algorithm: what a fresh install has. The app itself asks `learnPath()`. */
export const PATH = learnPath({});

/**
 * Where the path stands. `rungs` is the ladder progress, `path` the cases.
 * Each case is 'hands' (in the hands), 'next', 'started' (practised, further
 * along than the next one) or 'ahead' (not reached yet).
 * @returns {{cases: {c, state}[], next: object|null, hands: number, total: number}}
 */
export function pathState(rungs = {}, path = learnPath()) {
  const next = path.find((c) => !rungs[keyOf(c)]?.hands) ?? null;
  const cases = path.map((c) => {
    const p = rungs[keyOf(c)];
    return { c, state: p?.hands ? 'hands' : c === next ? 'next' : p?.done?.length ? 'started' : 'ahead' };
  });
  return { cases, next, hands: cases.filter((x) => x.state === 'hands').length, total: path.length };
}
