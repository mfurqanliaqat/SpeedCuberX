// What the app says about a case: how to spot it, how to hold it, what its
// algorithm does, and the parts it is made of. Learn and the Help card of Case
// training both read it from here.
//
// Texts for single cases are keyed by case id; texts for a whole group by the
// group's id, or by its title where it has no id (see methods.js).
//
// A case entry:
//   spot    how to recognise it, true whichever way the top is turned
//   mark    the stickers that give it away, in the picture as held: 'U0'..'U8'
//           on top (row by row from the back left), 'F0'..'F2', 'R0'.., 'B0'..,
//           'L0'.. for the top row of a side as that side is seen from outside
//   twin    how to tell it from the case it is mixed up with
//   hold    how to hold it for the algorithm
//   story   the algorithm told as what happens, not as letters
//   chunks  the algorithm in parts: [moves, name]. A part that is a finger
//           trick needs no name, it is found by its moves.
//   from    the case or trick it is built from
//   tip     one finger tip
//   after   what to expect once the algorithm is done
//   why     for a case with more than one algorithm: why pick this one, in a line
// hold, mark, story, chunks, from, tip and after belong to one algorithm: they are
// used only when the chunks join up to the algorithm of the case at hand, so a
// set that solves the same case another way never gets a wrong hold. Every
// hold and mark is checked against the cube model in test/cube.test.js.
//
// A second algorithm of a case (algs.js: `alts`) has its own entry in ALTS,
// keyed by case id and alt key. It takes `spot` and `twin` from the case, which
// are true whichever algorithm is used, unless it has its own.
import { TRIGGERS } from './algs.js';

const CASES = {
  'oll-line': {
    spot: 'Two yellow edges in a straight line through the yellow centre.',
    mark: ['U3', 'U5'],
    why: 'The shortest, and the L, the Dot and the H are built on it. It changes the corners, so look at them only afterwards.',
    hold: 'Hold the line flat, from left to right.',
    story: 'Turn the front face to open the layer. Do the sexy move: right side up, top to the left, right side down, top to the right. Turn the front face back.',
    chunks: [['F', 'Open the front'], ["R U R' U'"], ["F'", 'Close the front']],
    after: 'After it the corners look different from before. That is normal: look at them again, then pick the corner case.',
  },
  'oll-l': {
    spot: 'Two yellow edges next to each other, making an L with the yellow centre.',
    mark: ['U5', 'U7'],
    why: 'The Line with one change, so there is nothing new to remember. It changes the corners, so look at them only afterwards.',
    hold: 'Hold the two yellow edges at the front and on the right.',
    story: 'The same as the Line, only the front turn takes two layers: the front face and the middle layer behind it.',
    chunks: [['f', 'Front, two layers'], ["R U R' U'"], ["f'", 'Two layers back']],
    from: 'The Line, with the front turn taking two layers.',
    tip: 'A small letter means two layers. For the small f, grip the front face and the layer behind it together.',
    after: 'After it the corners look different from before. That is normal: look at them again, then pick the corner case.',
  },
  'oll-dot': {
    spot: 'Only the yellow centre. No yellow edge on top.',
    mark: ['U4'],
    hold: 'Any way round. All four sides work.',
    story: 'Do the Line algorithm. That leaves an L, already sitting at the front and on the right. Carry straight on with the L algorithm.',
    chunks: [["F R U R' U' F'", 'Line'], ["f R U R' U' f'", 'L shape']],
    from: 'Line, then L. Nothing new to learn.',
    tip: 'Do not turn the top between the two halves.',
  },
  'oll-sune': {
    spot: 'Exactly one yellow corner on top.',
    mark: ['U6', 'F2'],
    twin: 'With the yellow corner at the front left: if the front-right corner shows its yellow to the right, it is Antisune.',
    hold: 'Put the yellow corner at the front left. The front-right corner then shows its yellow towards you.',
    story: 'Lift the front-right pair (the corner and edge below the top layer) out of its slot and park it on top. Turn the top once more, lift the right side again, swing the pair back over its slot with a half turn of the top, and drop it in.',
    chunks: [["R U R'", 'Pair out'], ['U R', 'Top on, right up'], ["U2 R'", 'Half turn, pair in']],
    tip: 'Do the half turn of the top as a double flick: index finger, then middle finger.',
  },
  'oll-antisune': {
    spot: 'Exactly one yellow corner on top.',
    mark: ['U2', 'F0'],
    twin: 'With the yellow corner at the back right: if the front-left corner shows its yellow to the left, it is Sune.',
    why: 'Sune played backwards, all with the right hand.',
    hold: 'Put the yellow corner at the back right. The front-left corner then shows its yellow towards you.',
    story: 'Sune played backwards. Lift the front-right pair out, swing it away with a half turn of the top, and close the right side. Then bring it home in small steps: top to the right, right side up, top to the right, right side down.',
    chunks: [["R U2 R'", 'Pair out, half turn'], ["U' R", 'Top right, right up'], ["U' R'", 'Top right, pair in']],
    from: 'Sune, played backwards: the same turns in reverse order, each one the other way.',
  },
  'oll-h': {
    spot: 'No yellow corner on top. Two opposite sides each show a pair of yellow stickers.',
    mark: ['F0', 'F2', 'B0', 'B2'],
    twin: 'Pi also has no yellow corner on top, but only one side shows a pair.',
    why: 'The easiest to remember: the Line, with the sexy move three times.',
    hold: 'Hold the two pairs at the front and the back: one faces you, one faces away.',
    story: 'Turn the front face to open the layer. Do the sexy move three times in a row. Turn the front face back.',
    chunks: [['F', 'Open the front'], ["R U R' U'"], ["R U R' U'"], ["R U R' U'"], ["F'", 'Close the front']],
    from: 'The Line, with the sexy move three times instead of once.',
    tip: 'Count the three rounds out loud so you do not lose your place.',
  },
  'oll-pi': {
    spot: 'No yellow corner on top. Only one side shows a pair of yellow stickers.',
    mark: ['L0', 'L2', 'F2', 'B0'],
    twin: 'H has two sides with a pair. Pi has one.',
    hold: 'Hold the pair on the left. The two right corners show their yellow to the front and to the back.',
    story: 'Only the right side and the top turn. Right side up, top half round. Then three half turns of the right side, with one turn of the top to the right between them. Top half round, right side up.',
    chunks: [['R U2', 'Start'], ["R2 U' R2 U' R2", 'Three half turns'], ['U2 R', 'The start, backwards']],
    tip: 'It reads the same forwards and backwards, so the end mirrors the start.',
  },
  'oll-headlights': {
    spot: 'Two yellow corners on top, side by side. The other two corners show their yellow on the same side, like headlights.',
    mark: ['U0', 'U2', 'F0', 'F2'],
    twin: 'If the other two corners show their yellow on opposite sides, it is T.',
    hold: 'Yellow corners at the back, headlights facing you.',
    story: 'Half turn of the right side, then move the bottom layer aside. Right side down, top half round, right side up. Bring the bottom layer back. Right side down, top half round, right side down.',
    chunks: [['R2 D', 'Bottom aside'], ["R' U2 R", 'Down, half turn, up'], ["D'", 'Bottom back'], ["R' U2 R'", 'Down, half turn, down']],
    tip: 'Push the bottom layer with a ring finger, so your grip stays where it is.',
  },
  'oll-t': {
    spot: 'Two yellow corners on top, side by side. The other two corners show their yellow on opposite sides.',
    mark: ['U2', 'U8', 'F0', 'B2'],
    twin: 'If the other two corners show their yellow on the same side, it is Headlights.',
    hold: 'Yellow corners on the right. The left corners show their yellow to the front and to the back.',
    story: 'Two tricks, one after the other: the sexy move, then the sledgehammer. In both, the first turn of the right side takes the middle layer with it.',
    chunks: [["r U R' U'"], ["r' F R F'"]],
    from: 'The sexy move and the sledgehammer, each starting with a two-layer turn.',
    tip: 'A small letter means two layers. For the small r, grip the right side and the layer next to it together.',
  },
  'oll-bowtie': {
    spot: 'Two yellow corners on top, diagonally across from each other.',
    mark: ['U2', 'U6', 'F2'],
    hold: 'Yellow corners at the front left and back right. The front-right corner shows its yellow towards you.',
    story: 'Start with the front turn that the T algorithm ends on. Then the same moves as T: the sexy move with a two-layer start, and the sledgehammer without its last turn.',
    chunks: [["F'", 'Front turn first'], ["r U R' U'"], ["r' F R", 'Sledgehammer, last turn left off']],
    from: 'The T algorithm, with its last turn moved to the start.',
  },
  'pll-y': {
    spot: 'No side has two corners of the same colour.',
    mark: ['F0', 'F2', 'R0', 'R2', 'B0', 'B2', 'L0', 'L2'],
    hold: 'Any way round. All four sides work.',
    story: 'It swaps two corners across the top: front right and back left. Learn it as two halves. The first opens and closes with a front turn. The second is the sexy move followed by the sledgehammer.',
    chunks: [['F', 'Open the front'], ["R U' R' U'", 'Top to the right both times'], ["R U R' F'", 'Ends on the front'], ["R U R' U'"], ["R' F R F'"]],
    from: 'The second half is two tricks you know: the sexy move, then the sledgehammer.',
  },
  'pll-t': {
    spot: 'Exactly one side has two corners of the same colour, like headlights.',
    mark: ['L0', 'L2'],
    twin: 'If every side has headlights, the corners are done already.',
    why: 'Built from the two halves of the Diagonal, so there is little new to remember.',
    hold: 'Headlights on the left.',
    story: 'It swaps the two corners on the right. The same two halves as the Diagonal, in the other order: sexy move and sledgehammer first, then the half that ends on the front. Where they meet, two front turns cancel out and two right turns join into a half turn.',
    chunks: [["R U R' U'"], ["R' F", 'Sledgehammer, first two turns'], ["R2 U' R' U'", 'Half turn, top to the right twice'], ["R U R' F'", 'Ends on the front']],
    from: 'The two halves of the Diagonal, in swapped order.',
  },
  'pll-ua': {
    spot: 'Corners done and one whole side done. The other three edges need to go round.',
    mark: ['B0', 'B1', 'B2', 'F1'],
    twin: 'If the front edge has the colour of the left side, it is Ub.',
    hold: 'Done side at the back. The front edge has the colour of the right side.',
    story: 'The three edges move one place round, against the clock: front to right, right to left, left to front. The right side goes up four times, and between those the top goes right, left, left, right.',
    chunks: [["R U' R U", 'Up, right, up, left'], ["R U R U'", 'Up, left, up, right'], ["R' U' R2", 'Down, right, half turn']],
  },
  'pll-ub': {
    spot: 'Corners done and one whole side done. The other three edges need to go round.',
    mark: ['B0', 'B1', 'B2', 'F1'],
    twin: 'If the front edge has the colour of the right side, it is Ua.',
    hold: 'Done side at the back. The front edge has the colour of the left side.',
    story: 'The three edges move one place round, with the clock: front to left, left to right, right to front. It is Ua played backwards.',
    chunks: [['R2 U R', 'Half turn, left, up'], ["U R' U' R'", 'Left, down, right, down'], ["U' R' U R'", 'Right, down, left, down']],
    from: 'Ua, played backwards: the same turns in reverse order, each one the other way.',
  },
  'pll-h': {
    spot: 'Corners done, no side done. Every edge has the colour of the opposite side.',
    mark: ['F1', 'R1', 'B1', 'L1'],
    twin: 'If the edges have the colour of a side next to them, it is Z.',
    hold: 'Any way round. All four sides work.',
    story: 'The front and back edges swap, and so do the left and right ones. Half turn of the middle layer four times. Between them the top turns once, twice, once.',
    chunks: [['M2 U', 'Middle, top once'], ['M2 U2', 'Middle, top twice'], ['M2 U', 'Middle, top once'], ['M2', 'Middle']],
    tip: 'For the middle layer, reach under the back of the cube and flick it towards you twice: ring finger, then middle finger.',
  },
  'pll-z': {
    spot: 'Corners done, no side done. Every edge has the colour of a side next to it.',
    mark: ['F1', 'R1', 'B1', 'L1'],
    twin: 'If the edges have the colour of the opposite side, it is H.',
    hold: 'Turn the top until the front edge has the colour of the right side.',
    story: 'Two pairs of edges swap: front with right, back with left. Only the middle layer and the top turn.',
    chunks: [['M2 U M2 U', 'Twice: middle half turn, top'], ["M' U2", 'Middle once, top twice'], ['M2 U2', 'Middle half turn, top twice'], ["M' U2", 'Middle once, top twice']],
    tip: 'For the middle layer, reach under the back of the cube and flick it towards you with your ring finger: once for a single turn, ring then middle finger for a half turn.',
  },
};

const KEPT = 'The corners are just as they were. The picture shows them all yellow. On your cube they can be any way.';

const ALTS = {
  'oll-line~corners': {
    why: 'Leaves the corners alone, so you can read the corner case before you start. Three turns longer, with a middle-layer turn.',
    mark: ['U3', 'U5'],
    hold: 'Hold the line flat, from left to right.',
    story: 'Do the sexy move. Push the middle layer up at the front. Then the same four turns in another order: top to the left, right side up, top to the right, right side down. That last turn takes the middle layer back down with it.',
    chunks: [["R U R' U'"], ["M'", 'Middle layer up'], ["U R U' r'"]],
    from: 'The sexy move and the reverse sexy move, with a middle-layer turn between them.',
    tip: 'For the middle layer, reach under the back of the cube and flick it towards you with your ring finger.',
    after: KEPT,
  },
  'oll-l~corners': {
    why: 'Leaves the corners alone, so you can read the corner case before you start. Three turns longer, with a middle-layer turn, and held the other way round.',
    mark: ['U1', 'U3'],
    hold: 'Hold the two yellow edges at the back and on the left.',
    story: 'Do the sexy move, with the first turn of the right side taking the middle layer up with it. Bring the middle layer back down on its own. Then the same four turns in another order: top to the left, right side up, top to the right, right side down.',
    chunks: [["r U R' U'"], ['M', 'Middle layer down'], ["U R U' R'"]],
    from: 'The sexy move with a two-layer start, and the reverse sexy move. It is the Line that keeps the corners, played backwards.',
    tip: 'A small letter means two layers. For the small r, grip the right side and the layer next to it together.',
    after: KEPT,
  },
  'oll-antisune~left': {
    why: 'The same moves as Sune, done with the left hand. Nothing new to remember, but your left hand has to learn them.',
    mark: ['U8', 'F0'],
    twin: 'With the yellow corner at the front right: if the front-left corner shows its yellow to the left, it is Sune.',
    hold: 'Put the yellow corner at the front right. The front-left corner then shows its yellow towards you.',
    story: 'Sune in a mirror. Lift the front-left pair (the corner and edge below the top layer) out of its slot and park it on top. Turn the top once more, lift the left side again, swing the pair back over its slot with a half turn of the top, and drop it in.',
    chunks: [["L' U' L", 'Pair out'], ["U' L'", 'Top on, left up'], ['U2 L', 'Half turn, pair in']],
    from: 'Sune, mirrored: left for right, and every turn of the top the other way.',
    tip: 'Do the half turn of the top as a double flick with the left hand: index finger, then middle finger.',
  },
  'oll-h~fast': {
    why: 'Three turns shorter, and only the right side and the top turn. A little harder to remember.',
    mark: ['L0', 'L2', 'R0', 'R2'],
    hold: 'Hold the two pairs on the left and on the right.',
    story: 'Only the right side and the top turn. Start like Sune: lift the front-right pair out and turn the top once more. Then four extra turns: right side up, top to the right, right side down, top to the left. Finish like Sune: right side up, top half round, right side down.',
    chunks: [["R U R' U", 'Sune, first four turns'], ["R U' R' U", 'Four extra turns'], ["R U2 R'", 'Sune, last three turns']],
    from: 'Sune, with four extra turns in the middle.',
    tip: 'Your right hand stays on the right side from start to finish. Do the half turn of the top as a double flick: index finger, then middle finger.',
  },
  'pll-t~a': {
    why: 'Five turns shorter, and the edges stay where they are. It starts by tilting the whole cube, and it is not built from moves you know.',
    mark: ['B0', 'B2'],
    hold: 'Headlights at the back.',
    story: 'It moves three corners round and leaves the front-left one alone: front right goes to the back left, back left to the back right, back right to the front right. First tilt the whole cube away from you, so that the front becomes the top. Then only the right side turns, with one turn of the new top and a half turn of the new bottom in between, each done twice. Tilt the cube back at the end.',
    chunks: [["x R' U R'", 'Tilt, down, top left, down'], ['D2', 'Bottom half round'], ["R U' R'", 'Up, top right, down'], ['D2', 'Bottom half round'], ["R2 x'", 'Half turn, tilt back']],
    tip: 'The x means: tilt the whole cube away from you. Keep it tilted until the last turn is done.',
  },
};

const GROUPS = {
  'oll-2look-edges': {
    tell: 'Look at the yellow edges on top only: a line, an L, or just the centre. The corners do not matter yet.',
  },
  'oll-2look-corners': {
    tell: 'Count the yellow corners on top: one, none or two.',
    subs: {
      one: { title: 'One yellow corner', tell: 'Put the yellow corner at the front left and look at the front-right corner. Yellow towards you is Sune, yellow to the right is Antisune.' },
      none: { title: 'No yellow corner', tell: 'Count the sides that show a pair of yellow stickers. Two is H, one is Pi.' },
      two: { title: 'Two yellow corners', tell: 'Across from each other is Bowtie. Side by side, look at the other two: yellow on the same side is Headlights, on opposite sides is T.' },
    },
  },
  'pll-2look-corners': {
    tell: 'Look at the two corners on each side. One side with two of the same colour is Headlights. No such side is Diagonal. All four sides means the corners are done.',
  },
  'pll-2look-edges': {
    tell: 'Is one whole side done? Then it is Ua or Ub. If no side is done, it is H or Z.',
  },
  'Corner and edge on top': {
    spot: 'Corner and edge are both in the top layer.',
    when: 'The most common F2L cases, and the easiest: nothing has to come out of a slot first.',
    tips: ['Look for the pair before turning. Often one or two top turns join them.'],
  },
  'Corner in the slot': {
    spot: 'The corner sits in the slot already, the edge is on top.',
    when: 'Comes up when a corner dropped into place during the cross or an earlier pair.',
    tips: ['Check how the corner is twisted. That decides which algorithm it is.'],
  },
  'Edge in the slot': {
    spot: 'The edge sits in the middle layer already, the corner is on top.',
    when: 'Comes up when an edge landed in the slot on its own.',
    tips: ['Check whether the edge is the right way round. That decides which algorithm it is.'],
  },
  'Both in the slot': {
    spot: 'Corner and edge are both in the slot, but at least one is wrong.',
    when: 'The rarest group. Taking the pair out and starting again also works, only slower.',
    tips: ['Learn these last.'],
  },
  'Cross: all edges done': {
    spot: 'All four top edges are yellow. Only the corners differ.',
    when: 'The same seven cases as step 2 of 2-look OLL.',
    tips: ['Count the yellow corners on top: none, one or two.'],
  },
  'Dot: no edges done': {
    spot: 'No top edge is yellow.',
    when: 'In 2-look these take two algorithms. Here each one is solved in one go.',
    tips: ['Tell them apart by the yellow corners on top and where the side stickers point.'],
  },
  'Line': {
    spot: 'Two yellow edges in a straight line through the centre.',
    when: 'In 2-look you would do the Line algorithm first. Here each one is solved in one go.',
    tips: ['Sort by the edge shape first, then look at the corners.'],
  },
  'L shape': {
    spot: 'Two yellow edges next to each other, making an L with the centre.',
    when: 'The biggest group. In 2-look you would do the L algorithm first.',
    tips: ['Sort by the edge shape first, then look at the corners.', 'Learn them a few at a time, starting with the ones that share moves with cases you know.'],
  },
  'Edges only': {
    spot: 'Every side has two corners of the same colour, so the corners are done. Only edges move.',
    when: 'The same four cases as step 2 of 2-look PLL.',
    tips: ['One whole side done means Ua or Ub. No side done means H or Z.'],
  },
  'Corners only': {
    spot: 'Every edge matches its centre once the top is lined up. Only corners move.',
    when: 'In 2-look these are solved by the corner step alone.',
    tips: ['Look for the one side with two corners of the same colour.'],
  },
  'Two corners side by side': {
    spot: 'Exactly one side has two corners of the same colour.',
    when: 'In 2-look these take the corner algorithm and then an edge algorithm. Here each one is solved in one go.',
    tips: ['Look at the edge between the two matching corners and at blocks of two matching stickers.'],
  },
  'Two corners across': {
    spot: 'No side has two corners of the same colour.',
    when: 'In 2-look these take the Diagonal algorithm and then an edge algorithm.',
    tips: ['Look for blocks of two or three matching stickers to tell them apart.'],
  },
  'G perms': {
    spot: 'Exactly one side has two corners of the same colour, and no side is fully done.',
    when: 'Four look-alike cases, usually learnt last.',
    tips: ['Find the block of two matching stickers. Where it sits next to the matching corners tells which G it is.'],
  },
};

const KIND = {
  f2l: {
    hold: 'Turn the top layer until the two pieces sit as in the picture. The slot is at the front right.',
    when: 'Second step of the solve: fills one of the four slots around the cross.',
    tips: ['For another slot, turn the whole cube so that slot is at the front right.'],
  },
  oll: {
    hold: 'Turn the top layer until it looks like the picture. The front is at the bottom of the picture.',
    when: 'After the first two layers: makes the whole top yellow.',
    tips: [],
  },
  pll: {
    hold: 'Turn the top layer until the side colours match the picture. The front is at the bottom of the picture.',
    when: 'Last step of the solve: moves the top pieces to their places.',
    tips: [],
  },
};

const WHEN = {
  'oll-edges': 'First look of 2-look OLL: makes the yellow cross. The corners come after.',
  'pll-corners': 'First look of 2-look PLL: puts the corners in place. The edges come after.',
};

const wide = (alg) => alg.replace(/[rufdlb]/g, (m) => m.toUpperCase());

/**
 * Finger tricks that appear inside an algorithm, longest first, each named
 * once. A trick whose turns take two layers here (r U R' U' for the sexy
 * move) counts too, and comes back with `wide` set.
 */
export function tricksIn(alg) {
  const text = ` ${alg} `, plain = ` ${wide(alg)} `;
  return [...TRIGGERS].sort((a, b) => b.alg.length - a.alg.length)
    .filter((t) => t.alg !== alg && plain.includes(` ${t.alg} `))
    .filter((t, i, all) => !all.slice(0, i).some((longer) => longer.alg.includes(t.alg)))
    .map((t) => (text.includes(` ${t.alg} `) ? t : { ...t, wide: true }));
}

/** The finger trick that these moves are, if any: its name, with "Wide" in front for a two-layer variant. */
const trickOf = (moves) => TRIGGERS.find((x) => x.alg === moves) ?? TRIGGERS.find((x) => x.alg === wide(moves));
export function trickName(moves) {
  const t = trickOf(moves);
  if (!t) return '';
  return t.alg === moves ? t.name : `Wide ${t.name[0].toLowerCase()}${t.name.slice(1)}`;
}

/** The texts for a group of cases (as methods.js lists it): { tell, subs, spot, when, tips }. */
export const groupHelp = (g) => GROUPS[g.id] ?? GROUPS[g.title] ?? {};

/** The texts written for the algorithm in use: the case's own, or those of the alternative that was picked. */
function textsOf(c) {
  if (!c.pick) return CASES[c.id] ?? {};
  const base = CASES[c.base] ?? {};
  return { spot: base.spot, twin: base.twin, ...ALTS[`${c.base}~${c.pick}`] };
}

/**
 * The algorithms a case offers, each with its label and why to pick it; `on`
 * marks the one in use. Null for a case with nothing to pick.
 */
export function algChoices(c) {
  if (!c.options) return null;
  return c.options.map((o) => ({ ...o, on: o.pick === c.pick, why: (o.pick ? ALTS[`${c.base}~${o.pick}`] : CASES[c.base])?.why ?? '' }));
}

/**
 * Help for one case (as casesOf gives it: with kind, goal and group).
 * `story`, `chunks` ([{ moves, name, trick }], trick being the id of the finger trick a part is), `from`, `tip`, `after` and `mark` are
 * there only for a case that has its own texts written for this algorithm;
 * `own` says so.
 * @returns {{spot: string, hold: string, when: string, tips: string[], tricks: object[], turns: number, own: boolean}}
 */
export function caseHelp(c) {
  const own = textsOf(c), group = GROUPS[c.groupId] ?? GROUPS[c.group] ?? {}, kind = KIND[c.kind] ?? KIND.oll;
  const fits = !!own.chunks && own.chunks.map(([moves]) => moves).join(' ') === c.alg;
  const turns = c.alg.split(/\s+/).filter((m) => m && !/^[xyz]/.test(m)).length;
  const tips = [...(own.spot ? [] : group.tips ?? []), ...kind.tips];
  if (/\b[xyz]/.test(c.alg)) tips.push('The x, y or z in it turns the whole cube in your hands. The app shows it as a picture.');
  const help = {
    spot: own.spot ?? group.spot ?? '', twin: own.twin ?? '',
    hold: fits ? own.hold : kind.hold,
    when: WHEN[c.goal] ?? group.when ?? kind.when,
    tips, tricks: tricksIn(c.alg), turns, own: fits,
  };
  if (!fits) return help;
  const chunks = own.chunks.map(([moves, name]) => ({ moves, name: name ?? trickName(moves), trick: name ? '' : trickOf(moves)?.id ?? '' }));
  return { ...help, mark: own.mark, story: own.story, chunks, from: own.from ?? '', tip: own.tip ?? '', after: own.after ?? '' };
}
