// Flat SVG drawings of the cube: the unfolded net, and case diagrams.
import { SLOTS } from './cube.js';

const FACE_AT = Object.fromEntries([...'URFDLB'].map((f, i) => [f, i * 9]));
const UP = SLOTS[SLOTS.findIndex((sl) => sl.face === 'U')].n;
const inTop = (sl) => sl.pos[0] * UP[0] + sl.pos[1] * UP[1] + sl.pos[2] * UP[2] === 1;

// For algorithms: yellow on top, green in front.
export const LL_SCHEME = { U: '#ffd21f', D: '#f4f4f0', F: '#18b04a', B: '#1f6fe0', R: '#ff7a1a', L: '#e0322d' };
const GRAY = '#d4d4d4';

const sticker = (x, y, w, h, fill) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) * 0.18}" fill="${fill}"/>`;

const face = (facelets, f) => facelets.slice('URFDLB'.indexOf(f) * 9, 'URFDLB'.indexOf(f) * 9 + 9);

/** Unfolded net: U on top, L F R B across, D below. */
export function netSvg(facelets, scheme) {
  const s = 14, gap = 2, fw = s * 3 + gap * 4;
  const at = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
  let out = '';
  for (const [f, [cx, cy]] of Object.entries(at)) {
    const st = face(facelets, f);
    for (let i = 0; i < 9; i++) {
      out += sticker(cx * fw + gap + (i % 3) * (s + gap), cy * fw + gap + Math.floor(i / 3) * (s + gap), s, s, scheme[st[i]]);
    }
  }
  return `<svg viewBox="0 0 ${fw * 4} ${fw * 3}" class="net" role="img" aria-label="Cube net">${out}</svg>`;
}

/** Top view of the last layer with the side stickers around it. */
export function llSvg(facelets, kind) {
  const U = face(facelets, 'U'), F = face(facelets, 'F'), R = face(facelets, 'R');
  const B = face(facelets, 'B'), L = face(facelets, 'L');
  const color = (c) => (kind === 'oll' ? (c === 'U' ? LL_SCHEME.U : GRAY) : LL_SCHEME[c]);
  const s = 22, gap = 3, side = 7, o = side + gap * 2;
  let out = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    out += sticker(o + c * (s + gap), o + r * (s + gap), s, s, color(U[r * 3 + c]));
  }
  const far = o + 3 * (s + gap);
  for (let i = 0; i < 3; i++) {
    const p = o + i * (s + gap);
    out += sticker(p, gap, s, side, color(B[2 - i]));
    out += sticker(p, far, s, side, color(F[i]));
    out += sticker(gap, p, side, s, color(L[i]));
    out += sticker(far, p, side, s, color(R[2 - i]));
  }
  const size = far + side + gap;
  return `<svg viewBox="0 0 ${size} ${size}" class="ll" role="img" aria-label="Case diagram">${out}</svg>`;
}

// The pieces of the front-right pair, by the colours they carry (yellow-on-top frame).
const PAIR = new Set(['DFR', 'FR']);
const pieceOf = {};
SLOTS.forEach((sl, i) => { (pieceOf[sl.pos.join()] ??= []).push(i); });

/**
 * Three-quarter view of an F2L case: top, front and right. The pair to solve
 * and the two solved layers are in colour, the rest of the top layer is gray.
 */
export function f2lSvg(facelets) {
  const top = new Set(SLOTS.map((sl, i) => i).filter((i) => inTop(SLOTS[i])));
  const colour = (i) => (!top.has(i) || PAIR.has(pieceOf[SLOTS[i].pos.join()].map((j) => facelets[j]).sort().join('')) ? LL_SCHEME[facelets[i]] : GRAY);
  const k = 0.866, g = 0.07;
  const at = ([x, y, z]) => `${((x - z) * k * 20 + 56).toFixed(1)},${(((x + z) * 0.5 - y) * 20 + 66).toFixed(1)}`;
  const quad = (pts, fill) => `<polygon points="${pts.map(at).join(' ')}" fill="${fill}"/>`;
  let out = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const a = c + g, b = c + 1 - g, lo = r + g, hi = r + 1 - g;
    out += quad([[a, 3, lo], [b, 3, lo], [b, 3, hi], [a, 3, hi]], colour(FACE_AT.U + r * 3 + c));
    out += quad([[a, 3 - lo, 3], [b, 3 - lo, 3], [b, 3 - hi, 3], [a, 3 - hi, 3]], colour(FACE_AT.F + r * 3 + c));
    out += quad([[3, 3 - lo, 3 - a], [3, 3 - lo, 3 - b], [3, 3 - hi, 3 - b], [3, 3 - hi, 3 - a]], colour(FACE_AT.R + r * 3 + c));
  }
  return `<svg viewBox="0 0 112 112" class="ll f2l" role="img" aria-label="Case diagram">${out}</svg>`;
}

/** The picture for a case of the given kind ('oll', 'pll' or 'f2l'). */
export const caseSvg = (facelets, kind) => (kind === 'f2l' ? f2lSvg(facelets) : llSvg(facelets, kind));
