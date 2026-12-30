// Which algorithm is in use for a case that offers more than one.
//
// A case in algs.js has its main algorithm and may list others (`alts`). The
// user picks one per case on the Learn page; the pick is kept in store.js as
// { case id: alt key }, and no entry means the main algorithm.
//
// This is the one place where the pick becomes the case everything else works
// with. methods.js runs every case through `inUse`, so Learn, the practice
// ladder, the daily practice, the quiz, Case training and the pictures all get
// the same algorithm, hold and texts.
//
// What is kept per algorithm, so that two algorithms never share it:
//   key       practice ladder ("in the hands") and review dates
//   timesKey  times of Case training
// For the main algorithm both are the case id, so everything stored before
// there was a choice stays where it is and counts for the main algorithm.
// Two exceptions, both set in algs.js:
//   an alt with an `id` is another case of the full set that finishes the same
//     step (T perm / A perm): choosing it switches the case id, and with it
//     the learned mark, the progress and the times kept under that id.
//   an alt with `oldTimes` is the algorithm the app showed for this case before
//     the main one changed: the times kept under the case id are its times.
//
// No storage in here: the picks are handed in (`useChoices`), so the node
// tests can import this file and set picks of their own.

let chosen = () => ({});

/** Tell this file where the picks come from: a function returning { case id: alt key }. */
export const useChoices = (read) => { chosen = read; };

export const MAIN_LABEL = 'Standard';

/**
 * The algorithms of a case as written in algs.js, the main one first:
 * [{ pick, alg, label, id, name, key, timesKey }]. `pick` is '' for the main one.
 */
export function algsOf(a) {
  const alts = a.alts ?? [], old = alts.some((x) => x.oldTimes);
  return [
    { pick: '', alg: a.alg, label: MAIN_LABEL, id: a.id, name: a.name, key: a.id, timesKey: old ? `${a.id}~main` : a.id },
    ...alts.map((x) => {
      const key = x.id ?? `${a.id}~${x.key}`;
      return { pick: x.key, alg: x.alg, label: x.label, id: x.id ?? a.id, name: x.name ?? a.name, key, timesKey: x.oldTimes ? a.id : key };
    }),
  ];
}

/**
 * A case as written in algs.js, with the algorithm in use: `alg`, `id` and
 * `name` are those of the pick, `base` is the id it is written under, `pick`
 * the alt key ('' for the main one) and `options` everything there is to pick
 * from. A case with nothing to pick comes back as it is.
 */
export function inUse(a, picks = chosen()) {
  if (!a.alts?.length) return a;
  const options = algsOf(a), o = options.find((x) => x.pick && x.pick === picks[a.id]) ?? options[0];
  return { ...a, id: o.id, name: o.name, alg: o.alg, key: o.key, timesKey: o.timesKey, base: a.id, pick: o.pick, options };
}

/** Where the practice progress and the review dates of a case are kept: per algorithm. */
export const keyOf = (c) => c.key ?? c.id;
/** Where the Case training times of a case are kept: per algorithm. */
export const timesKeyOf = (c) => c.timesKey ?? c.id;
/** The id a case is written under in algs.js, whichever algorithm is in use. */
export const baseOf = (c) => c.base ?? c.id;
