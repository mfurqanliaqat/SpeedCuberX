// How a case is explained on screen: its picture with the telling stickers
// marked, and the steps spot → hold → what happens → parts. Learn and the Help
// card of Case training both draw it from here; the texts are in caseHelp.js.
import { Cube, invertAlg, parseAlg } from './cube.js';
import { caseSvg, llSvg } from './net.js';
import { algChoices } from './caseHelp.js';

const stateOf = (c) => new Cube().apply(invertAlg(c.alg)).toString();

/** The case as it is held: marked stickers, and which side faces you. */
export function casePicture(c, h) {
  if (!h.own) return caseSvg(stateOf(c), c.kind);
  return `<figure class="held">${llSvg(stateOf(c), c.kind, h.mark)}<figcaption>This side faces you</figcaption></figure>`;
}

// The two tricks that come up everywhere keep one colour each across all cases.
const TRICK_COLOUR = { sexy: 1, sledge: 4 }, OTHER_COLOURS = [0, 2, 3, 5];

/** Which moves each part covers, and its colour (equal parts share one). */
function layout(chunks) {
  const seen = [];
  let from = 0;
  return chunks.map((ch) => {
    if (!(ch.trick in TRICK_COLOUR) && !seen.includes(ch.moves)) seen.push(ch.moves);
    const colour = TRICK_COLOUR[ch.trick] ?? OTHER_COLOURS[seen.indexOf(ch.moves) % OTHER_COLOURS.length];
    const part = { ...ch, from, count: parseAlg(ch.moves).length, colour };
    from += part.count;
    return part;
  });
}

/** The part that move number `at` (counted from 1) belongs to, as an index; -1 before the start. */
export const partAt = (chunks, at) => layout(chunks).findIndex((p) => at > p.from && at <= p.from + p.count);

/**
 * The algorithm as coloured parts, each with its name underneath. `at` is the
 * move that is lit (counted from 1), with the part it belongs to: the move
 * just made in a demo, the next one to make on the cube. `letters(i)` says
 * whether part i shows its moves or only a dot for each; `only(i)` whether
 * the part is drawn at all.
 */
export function chunksHtml(chunks, at = 0, { letters = () => true, only = () => true } = {}) {
  return layout(chunks).map((p, i) => {
    if (!only(i)) return '';
    const on = at > p.from && at <= p.from + p.count, open = letters(i);
    const moves = p.moves.split(' ').map((m, k) => {
      const n = p.from + k + 1;
      return `<span class="${n === at ? 'now' : n < at ? 'done' : ''}">${open ? m : '•'}</span>`;
    }).join(' ');
    return `<div class="chunk k${p.colour} ${on ? 'on' : ''} ${p.trick ? 'trick' : ''} ${open ? '' : 'veiled'}"><code>${moves}</code><small>${p.name}</small></div>`;
  }).join('');
}

/** The moves in one line, each in the colour of its part. */
export function movesByPart(chunks, at = 0) {
  return layout(chunks).map((p) => p.moves.split(' ').map((m, i) =>
    `<span class="k${p.colour} ${p.from + i + 1 === at ? 'on' : ''}">${m}</span>`).join(' ')).join(' ');
}

/**
 * The algorithms a case offers, folded away until asked for: each with its
 * label, its moves and why to pick it, the one in use marked. A press on one
 * (`data-pick`) is for the page to act on; with `fixed` they are only shown.
 * Nothing for a case with one algorithm.
 */
export function choiceHtml(c, { open = false, fixed = false } = {}) {
  const list = algChoices(c);
  if (!list) return '';
  const used = list.find((o) => o.on);
  const row = (o) => `<button type="button" class="pick ${o.on ? 'on' : ''}" data-pick="${o.pick}" aria-pressed="${o.on}" ${fixed ? 'disabled' : ''}>
        <b>${o.label}${o.on ? '<em>In use</em>' : ''}</b><code>${o.alg}</code><span>${o.why}</span></button>`;
  return `<details class="alg-choice" ${open ? 'open' : ''}>
      <summary>${used.pick ? `Algorithm in use: ${used.label}` : list.length > 2 ? 'Other algorithms for this case' : 'Another algorithm for this case'}</summary>
      <div class="pick-list">${list.map(row).join('')}</div>
      <p>${fixed ? 'To switch, open this case on the Learn page.' : 'Practice and times are kept for each algorithm on its own. Switch back and they are there again.'}</p>
    </details>`;
}

/** The explanation of a case, in the order it is used at the cube. `h` is its caseHelp. */
export function sheetHtml(h, at = 0) {
  const steps = [
    ['Spot it', h.spot && `<p>${h.spot}</p>${h.twin ? `<p class="aside">${h.twin}</p>` : ''}`],
    ['Hold it', `<p>${h.hold}</p>`],
    ['What happens', h.story && `<p>${h.story}</p>`],
    ['In parts', h.chunks && `<div class="chunks" data-chunks>${chunksHtml(h.chunks, at)}</div>`],
  ].filter(([, body]) => body).map(([title, body], i) => `<li><i>${i + 1}</i><div><h4>${title}</h4>${body}</div></li>`).join('');
  const extra = [
    h.from ? `<p><b>Built from</b>${h.from}</p>` : '',
    h.tip ? `<p><b>Tip</b>${h.tip}</p>` : '',
    h.after ? `<p><b>Afterwards</b>${h.after}</p>` : '',
  ].join('');
  return `<ol class="sheet-steps">${steps}</ol>${extra ? `<div class="sheet-extra">${extra}</div>` : ''}`;
}
