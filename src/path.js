// The learning path: the 16 beginner cases (2-look OLL, then 2-look PLL) in
// the order they are best learned, which is the order they are listed in
// algs.js. One case is "next": the first one that is not in the hands yet.
// Nothing is locked; the path only says where to go on.
import { allSets, casesOf } from './methods.js';

export const PATH = allSets().filter((s) => s.level === 'beginner').flatMap(casesOf);

/**
 * Where the path stands. `rungs` is the ladder progress per case id.
 * Each case is 'hands' (in the hands), 'next', 'started' (practised, further
 * along than the next one) or 'ahead' (not reached yet).
 * @returns {{cases: {c, state}[], next: object|null, hands: number, total: number}}
 */
export function pathState(rungs = {}) {
  const next = PATH.find((c) => !rungs[c.id]?.hands) ?? null;
  const cases = PATH.map((c) => {
    const p = rungs[c.id];
    return { c, state: p?.hands ? 'hands' : c === next ? 'next' : p?.done?.length ? 'started' : 'ahead' };
  });
  return { cases, next, hands: cases.filter((x) => x.state === 'hands').length, total: PATH.length };
}
