// What the Help card says about a case: how to spot it, how to hold it, when it
// comes up, and tips. Texts for single cases are keyed by case id, texts for a
// whole group by the group's title in methods.js. Where a text says how to hold
// the cube, it was checked against the cube model (the picture shows the same).
import { TRIGGERS } from './algs.js';

const CASES = {
  'oll-line': {
    spot: 'Two yellow edges in a straight line through the centre.',
    hold: 'Hold the line from left to right.',
    tips: ['It is F, then the sexy move, then F back.', 'Ignore the corners here. Only the yellow cross matters.'],
  },
  'oll-l': {
    spot: 'Two yellow edges next to each other, making an L with the centre.',
    hold: 'Hold the L at the front and the right.',
    tips: ['Same as the Line, but the first and last turn take two layers (the small f).'],
  },
  'oll-dot': {
    spot: 'No yellow edge on top, only the centre.',
    hold: 'Any way round.',
    tips: ['It is the Line algorithm followed by the L algorithm. Nothing new to learn.', 'After the first half the L sits at the front and right already, so keep going without turning the top.'],
  },
  'oll-sune': {
    spot: 'One yellow corner on top.',
    hold: 'Put that corner at the front left. The front-right corner then shows yellow towards you.',
    tips: ['If the yellow at the front right points to the right instead, it is Antisune.', 'The most common case of the last layer. Worth making it your fastest.'],
  },
  'oll-antisune': {
    spot: 'One yellow corner on top.',
    hold: 'Put that corner at the back right. The front-left corner then shows yellow towards you.',
    tips: ['It is Sune done backwards.', 'If the front-left corner shows yellow to the left instead, it is Sune.'],
  },
  'oll-h': {
    spot: 'No yellow corner on top. Two sides each show a pair of yellow stickers.',
    hold: 'Hold the two pairs on the left and the right.',
    tips: ['It starts like Sune and keeps the same rhythm.'],
  },
  'oll-pi': {
    spot: 'No yellow corner on top. One side shows a pair of yellow stickers, the other two point away from each other.',
    hold: 'Hold the pair on the left.',
    tips: ['Told apart from H by the single pair: H has two pairs.'],
  },
  'oll-headlights': {
    spot: 'Two yellow corners on top, side by side. The other two show a pair of yellow on one side.',
    hold: 'Yellow corners at the back, the pair facing you.',
    tips: ['Two corners side by side on top is either this or T. Here the other two point the same way.'],
  },
  'oll-t': {
    spot: 'Two yellow corners on top, side by side. The other two point away from each other.',
    hold: 'Yellow corners on the right. The left ones point to the front and to the back.',
    tips: ['Two corners side by side on top is either this or Headlights. Here the other two point apart.'],
  },
  'oll-bowtie': {
    spot: 'Two yellow corners on top, across from each other.',
    hold: 'Yellow corners at the front left and back right. The front-right corner shows yellow towards you.',
    tips: ['The only case with two yellow corners across, so it is quick to spot.'],
  },
  'pll-a': {
    spot: 'Exactly one side has two corners of the same colour ("headlights").',
    hold: 'Headlights at the back.',
    tips: ['The x at the start tilts the whole cube, so the rest is only R, U and D turns.', 'If every side has headlights, the corners are done already.'],
  },
  'pll-y': {
    spot: 'No side has two corners of the same colour.',
    hold: 'For 2-look, any side works: afterwards the corners are done.',
    tips: ['Learn it as two halves. The second half is the sexy move followed by the sledgehammer.'],
  },
  'pll-ua': {
    spot: 'Corners done and one whole side done. Three edges need to go round.',
    hold: 'Done side at the back. The front edge belongs on the right.',
    tips: ['If the front edge belongs on the left, it is Ub.'],
  },
  'pll-ub': {
    spot: 'Corners done and one whole side done. Three edges need to go round.',
    hold: 'Done side at the back. The front edge belongs on the left.',
    tips: ['If the front edge belongs on the right, it is Ua.'],
  },
  'pll-h': {
    spot: 'Corners done, no side done. Every edge belongs on the opposite side.',
    hold: 'Any way round.',
    tips: ['M2 is the middle layer turned twice. Push it with two fingers one after the other.'],
  },
  'pll-z': {
    spot: 'Corners done, no side done. Every edge belongs on a side next to it.',
    hold: 'So that the front edge belongs on the right.',
    tips: ['Told apart from H: here an edge matches a neighbour side, not the opposite one.'],
  },
};

const GROUPS = {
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

/** Finger tricks that appear inside an algorithm, longest first, each named once. */
function tricksIn(alg) {
  const text = ` ${alg} `;
  return [...TRIGGERS].sort((a, b) => b.alg.length - a.alg.length)
    .filter((t) => t.alg !== alg && text.includes(` ${t.alg} `))
    .filter((t, i, all) => !all.slice(0, i).some((longer) => longer.alg.includes(t.alg)));
}

/**
 * Help for one case (as casesOf gives it: with kind, goal and group).
 * @returns {{spot: string, hold: string, when: string, tips: string[], tricks: object[], turns: number}}
 */
export function caseHelp(c) {
  const own = CASES[c.id] ?? {}, group = GROUPS[c.group] ?? {}, kind = KIND[c.kind] ?? KIND.oll;
  const turns = c.alg.split(/\s+/).filter((m) => m && !/^[xyz]/.test(m)).length;
  const tips = [...(own.tips ?? []), ...(own.tips ? [] : group.tips ?? []), ...kind.tips];
  if (/\b[xyz]/.test(c.alg) && !tips.some((t) => t.includes('tilts'))) tips.push('The x, y or z in it turns the whole cube in your hands. The app shows it as a picture.');
  return {
    spot: own.spot ?? group.spot ?? '',
    hold: own.hold ?? kind.hold,
    when: WHEN[c.goal] ?? group.when ?? kind.when,
    tips, tricks: tricksIn(c.alg), turns,
  };
}
