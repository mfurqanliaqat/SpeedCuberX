// Plays an algorithm on a 3D cube, part by part: it rests after each part, can
// be paused, and can play one part and stop. Learn's demo and the Watch step of
// the practice ladder both use it.
import { Cube, parseAlg } from './cube.js';

const FIRST_MS = 400, MOVE_MS = 420, REST_MS = 1300;

export class AlgPlayer {
  /** `onChange` after every move and whenever playing starts or stops; `onEnd` once the last move is made. */
  constructor(view, { onChange = () => {}, onEnd = () => {} } = {}) {
    this.view = view;
    this.onChange = onChange;
    this.onEnd = onEnd;
    this.moves = [];
    this.ends = [];
    this.at = 0; // moves made so far
    this.timer = null;
  }

  /** `start`: facelets of the cube before the first move. `chunks`: the parts ([{ moves }]), if the algorithm has them. */
  load(alg, chunks, start) {
    this.moves = parseAlg(alg);
    let n = 0;
    this.ends = (chunks ?? [{ moves: alg }]).map((ch) => (n += parseAlg(ch.moves).length));
    this.start = start;
    this.rewind();
  }

  get playing() { return this.timer != null; }
  get ended() { return this.at >= this.moves.length; }

  rewind() {
    this.stop();
    this.at = 0;
    this.model = new Cube(this.start);
    this.view.setState(this.start);
    this.onChange();
  }

  /** Play on from here (from the start if it has ended): to the end, or with `whole` false to the end of the part. */
  play(whole = true) {
    this.stop();
    if (this.ended) this.rewind();
    const until = whole ? this.moves.length : this.ends.find((e) => e > this.at);
    const step = () => {
      const m = this.moves[this.at++];
      this.model.turn(m.base, m.amount);
      this.view.turn(m.base, m.amount, this.model.toString());
      const more = this.at < until;
      this.timer = more ? setTimeout(step, this.ends.includes(this.at) ? REST_MS : MOVE_MS) : null;
      this.onChange();
      if (this.ended) this.onEnd();
    };
    this.timer = setTimeout(step, FIRST_MS);
    this.onChange();
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  pause() {
    if (!this.playing) return;
    this.stop();
    this.onChange();
  }
}
