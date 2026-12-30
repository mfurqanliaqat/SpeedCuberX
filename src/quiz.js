// Spot the case: a picture of a case with the top turned some way, and two
// questions about it. Which case is it? How do you hold it? No cube needed,
// nothing timed.
//
// This file is the logic only. Every picture, every right answer and every
// line of feedback is worked out from the cube model, and checked in
// test/cube.test.js for all 16 cases at all four top positions.
import { Cube, invertAlg } from './cube.js';
import { holdTurns, holdSay } from './ladder.js';
import { caseHelp, groupHelp } from './caseHelp.js';
import { learnPath } from './path.js';
import { keyOf } from './choice.js';

export const ROUND = 10; // pictures in a round
const FEWEST = 3; // cases a round needs to be worth guessing

/** The answers to "how do you hold it?", in the order they are offered. */
export const TURNS = ['', 'U', "U'", 'U2'];
export const turnWords = (turn) => (turn ? holdSay(turn).replace(/\.$/, '') : 'It is right already');

/**
 * The cases a round draws from: the ones that have been started. With fewer
 * than three of those, the first cases of the path fill it up.
 */
export function quizPool(rungs = {}, path = learnPath()) {
  const started = path.filter((c) => rungs[keyOf(c)]?.hands || rungs[keyOf(c)]?.done?.length);
  return started.length >= FEWEST ? started : [...new Set([...started, ...path.slice(0, FEWEST)])];
}

/**
 * One picture. `spin`: turns of the top (to the left) away from the case's own
 * picture. `shift`: the same case with its side colours moved round, so a
 * colour alone gives nothing away.
 * @returns {{c, help, spin, state, choices, turns}} `state` is the cube to
 * draw (yellow on top), `choices` the cases of the same step, and `turns` the
 * turns of the top that bring it into a hold the algorithm works from.
 */
export function question(c, spin = 0, shift = 0, path = learnPath()) {
  const moves = `${'U '.repeat(shift)}${invertAlg(c.alg)} ${'U '.repeat(spin)}`;
  return {
    c, help: caseHelp(c), spin, moves,
    state: new Cube().apply(moves).toString(),
    choices: path.filter((x) => x.groupId === c.groupId),
    turns: holdTurns(new Cube().apply(`z2 ${moves} z2`).toString(), c),
  };
}

/** The picture after a turn of the top. */
export const turned = (q, turn) => new Cube().apply(`${q.moves} ${turn}`).toString();

/** A round: the pool gone through in mixed order, again and again, never the same case twice in a row. */
export function buildRound(pool, random = Math.random, count = ROUND) {
  const round = [];
  let bag = [];
  while (round.length < count) {
    if (!bag.length) {
      bag = [...pool];
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag.length > 1 && bag[0] === round.at(-1)?.c) bag.push(bag.shift());
    }
    const c = bag.shift();
    round.push(question(c, Math.floor(random() * 4), c.kind === 'pll' ? Math.floor(random() * 4) : 0));
  }
  return round;
}

/** How to tell a case from its look-alike, in a line or two. */
function apart(c, h) {
  const tell = groupHelp({ id: c.groupId }).subs?.[c.sub]?.tell;
  return tell ?? `Once you hold it the right way: ${[h.hold, h.twin].filter(Boolean).join(' ')}`;
}

/** What to say once a case is picked: { right, head, lines }. */
export function caseFeedback(q, id) {
  const { c, help: h } = q, right = id === c.id;
  if (right) return { right, head: `Yes, ${c.name}.`, lines: [h.spot] };
  const picked = q.choices.find((x) => x.id === id), other = caseHelp(picked);
  // Two cases with the same first look (Sune and Antisune, Ua and Ub) are told apart by the second look.
  const lines = other.spot === h.spot ? [h.spot, apart(c, h)] : [`${c.name}: ${h.spot}`, `${picked.name}: ${other.spot}`];
  return { right, head: `Not this one. It is ${c.name}.`, lines };
}

/** What to say once a hold is picked: { right, head, lines, turn }. `turn` is the turn the picture is then shown after. */
export function holdFeedback(q, turn) {
  const right = q.turns.includes(turn), best = q.turns[0], h = q.help;
  const lines = [h.hold];
  if (right && q.turns.length > 1 && q.turns.length < 4) lines.push('The other way round works as well.');
  if (right) return { right, head: turn ? 'Yes.' : 'Yes, nothing to turn.', lines, turn };
  return { right, head: `Not quite. ${best ? holdSay(best) : `${turnWords(best)}.`}`, lines, turn: best };
}

/** A round in a few numbers. `answers`: per picture { caseRight, holdRight }. */
export function roundResult(round, answers) {
  const clean = answers.filter((a) => a.caseRight && a.holdRight).length;
  const again = [...new Set(round.filter((q, i) => answers[i] && !(answers[i].caseRight && answers[i].holdRight)).map((q) => q.c))];
  return { clean, of: answers.length, again };
}
