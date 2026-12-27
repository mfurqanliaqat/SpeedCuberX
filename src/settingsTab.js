// The Settings page. Every change applies and is saved right away.
import { GAN_SCHEME as SCHEME } from './view3d.js';
import { COLOUR, OPPOSITE, frame, frontsFor, validHold } from './hold.js';

const SIDES = ['U', 'D', 'F', 'B', 'R', 'L'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** A small cube seen from the front-right corner: top, front and right sides in their colours. */
function previewSvg(top, front) {
  const u = 26, ax = [0.866 * u, 0.5 * u], bx = [-0.866 * u, 0.5 * u], down = [0, u];
  const tip = [3 * 0.866 * u + 6, 6];
  const at = (o, a, b, i, j) => [o[0] + a[0] * i + b[0] * j, o[1] + a[1] * i + b[1] * j];
  const face = (o, a, b, colour) => {
    let out = '';
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const g = 0.07; // gap between stickers
        const pts = [[i + g, j + g], [i + 1 - g, j + g], [i + 1 - g, j + 1 - g], [i + g, j + 1 - g]]
          .map(([p, q]) => at(o, a, b, p, q).map((n) => n.toFixed(1)).join(','));
        out += `<polygon points="${pts.join(' ')}" fill="${colour}" stroke="${colour}" stroke-width="3" stroke-linejoin="round"/>`;
      }
    }
    return out;
  };
  const left = at(tip, ax, bx, 0, 3), mid = at(tip, ax, bx, 3, 3), neg = [-bx[0], -bx[1]];
  const right = frame(top, front).R;
  return `<svg viewBox="0 0 ${(6 * 0.866 * u + 12).toFixed(0)} ${(6 * u + 12).toFixed(0)}" role="img"
      aria-label="Cube with ${COLOUR[top]} on top and ${COLOUR[front]} in front">
    ${face(tip, ax, bx, SCHEME[top])}${face(left, ax, down, SCHEME[front])}${face(mid, neg, down, SCHEME[right])}</svg>`;
}

export class SettingsTab {
  /** `get()` returns the settings, `set(patch)` saves and applies a change. */
  constructor(el, { get, set }) {
    this.el = el;
    this.get = get;
    this.set = set;
    this.form = el.querySelector('form');
    this.form.addEventListener('submit', (e) => e.preventDefault());
    this.form.addEventListener('change', (e) => {
      if (e.target.type === 'checkbox') this.set({ [e.target.name]: e.target.checked });
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-top], button[data-front], button[data-theme]');
      if (!b || b.disabled) return;
      const s = this.get();
      if (b.dataset.theme) this.set({ theme: b.dataset.theme });
      else {
        // A new top keeps the front where it can; otherwise the nearest side that fits.
        const next = validHold(b.dataset.top || s.holdTop, b.dataset.front || s.holdFront);
        this.set({ holdTop: next.top, holdFront: next.front });
      }
      this.render();
    });
  }

  render() {
    const s = this.get(), $ = (id) => this.el.querySelector('#' + id);
    for (const box of this.form.querySelectorAll('input[type=checkbox]')) box.checked = !!s[box.name];
    const fronts = frontsFor(s.holdTop);
    const swatch = (kind, side, on, off) => `<button type="button" class="swatch${on ? ' on' : ''}" data-${kind}="${side}"
      style="--c:${SCHEME[side]}" ${off ? 'disabled' : ''} aria-pressed="${on}" title="${cap(COLOUR[side])}"><span>${cap(COLOUR[side])}</span></button>`;
    $('top-swatches').innerHTML = SIDES.map((f) => swatch('top', f, f === s.holdTop, false)).join('');
    $('front-swatches').innerHTML = SIDES.map((f) => swatch('front', f, f === s.holdFront, !fronts.includes(f))).join('');
    $('hold-preview').innerHTML = previewSvg(s.holdTop, s.holdFront);
    const solving = s.holdFlip ? OPPOSITE[s.holdTop] : s.holdTop;
    $('hold-text').textContent = `Scrambling: ${COLOUR[s.holdTop]} on top, ${COLOUR[s.holdFront]} in front. `
      + `Solving: ${COLOUR[solving]} on top${s.holdFlip ? `, so ${COLOUR[s.holdTop]} is on the bottom` : ''}.`;
    for (const b of this.el.querySelectorAll('button[data-theme]')) b.classList.toggle('on', b.dataset.theme === s.theme);
  }
}
