// Pieces shared by every view that guides moves on the cube.

/**
 * How the cube is held while following scramble and setup moves. The cube
 * names its faces white = U, green = F; with `yellowUp` (a setting) it is
 * held yellow on top instead, so moves are shown for that hold: z2 swaps
 * U with D and R with L, and leaves the turn directions alone.
 */
export const hold = { yellowUp: false };
const Z2 = { U: 'D', D: 'U', R: 'L', L: 'R' };

/** Face turns in the cube's own names, renamed for the hold (and back: it is its own inverse). */
export const held = (alg) => (hold.yellowUp ? alg.replace(/[UDRL]/g, (f) => Z2[f]) : alg);

/** Orientation of the 3D cube while it is not being solved. */
export const restView = () => (hold.yellowUp ? 'yellow-top' : 'white-top');
export const restText = () => `${hold.yellowUp ? 'yellow' : 'white'} on top, green in front`;

/** Undo moves for a tracker, named for the hold. An AlgGuide already names them that way. */
export const fixesOf = (t) => (t.hint ? t.fixes() : t.fixes().map(held));

/** Move chips for a tracker: done moves fade, the current one is highlighted. */
export function movesHtml(t, alg) {
  const say = t.hint ? (m) => m : held; // an AlgGuide's moves are written for the hold already
  return alg.split(' ').filter(Boolean).map((m, i) => {
    if (i < t.index) return `<span class="done">${say(m)}</span>`;
    if (i === t.index && !t.stack.length) return `<span class="now">${say(t.remaining())}</span>`;
    return `<span>${say(m)}</span>`;
  }).join('');
}

/**
 * Red glow around the window: flashes on each wrong turn and stays dimly on
 * until the red undo moves are done. One overlay, shared by all views.
 */
class WrongGlow {
  update(tracker, pending) {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'wrong-glow';
      document.body.appendChild(this.el);
    }
    const g = this.el;
    if (tracker && (tracker !== this.tracker || tracker.mistakes > this.mistakes) && tracker.mistakes) {
      g.classList.remove('flash');
      void g.offsetWidth; // restart the animation
      g.classList.add('flash');
    }
    this.tracker = tracker;
    this.mistakes = tracker?.mistakes ?? 0;
    g.classList.toggle('on', !!pending);
  }

  clear() { this.update(null, false); }
}
export const glow = new WrongGlow();

/**
 * Redraw a clock every frame while `live()` says it is running and only a few
 * times a second otherwise, so a waiting timer does not keep the display busy.
 * Returns a function that redraws right away: call it when the state changes.
 */
export function clockLoop(draw, live) {
  let raf = 0, timer = 0;
  const tick = () => {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    draw();
    if (live()) raf = requestAnimationFrame(tick);
    else timer = setTimeout(tick, 250);
  };
  tick();
  return tick;
}
