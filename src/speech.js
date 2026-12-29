// Says each turn aloud as the cube reports it: "R", "R prime", "U two".

/** A move as { base, amount } (amount 1, 2 or 3 quarter turns), from "R", "R'", "R2", "Rw'" or "r2". */
export function parseMove(move) {
  const m = /^([URFDLBurfdlbMESxyz])(w?)(\d?)('?)$/.exec(String(move).trim());
  if (!m) return null;
  let amount = (m[3] ? parseInt(m[3], 10) : 1) % 4;
  if (m[4]) amount = (4 - amount) % 4;
  return amount ? { base: m[2] ? m[1].toLowerCase() : m[1], amount } : null;
}

/**
 * The words for a move: "R" → "r", "R'" → "r prime", "R2" → "r two", wide turns
 * ("r", "Rw") → "wide r", slices and rotations by their letter. Empty for
 * anything that is not a move. Letters are written small on purpose: the Mac's
 * voice reads a capital letter on its own as "capital R".
 */
export function spokenMove(move) {
  const m = typeof move === 'string' ? parseMove(move) : move;
  if (!m || !/^[URFDLBurfdlbMESxyz]$/.test(m.base)) return '';
  const name = ('urfdlb'.includes(m.base) ? 'wide ' : '') + m.base.toLowerCase();
  const amount = ((m.amount % 4) + 4) % 4;
  return amount === 1 ? name : amount === 2 ? name + ' two' : amount === 3 ? name + ' prime' : '';
}

/**
 * Speaks moves and keeps up with fast turning. One move is spoken at a time and
 * at most one waits: a newer move replaces the waiting one, unless it turns the
 * same face, in which case the two join (R then R → "R two", R then R' → nothing).
 * So the voice never falls behind by more than one move. A double turn arrives
 * as two quarter turns close together: if the second comes just as the first
 * starts to be said, the voice starts over with "R two".
 */
const DOUBLE_MS = 200;

export class MoveVoice {
  constructor({ synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance, rate = 1.6,
    clock = () => performance.now() } = {}) {
    this.clock = clock;
    this.synth = synth;
    this.Utterance = Utterance;
    this.rate = rate;
    this.busy = false;
    this.waiting = null;
    this.guard = null;
  }

  get available() { return !!(this.synth && this.Utterance); }

  /** An English voice, so letters sound right whatever language the Mac speaks. */
  voice() {
    if (this._voice) return this._voice;
    const all = this.synth.getVoices?.() || [];
    const english = all.filter((v) => /^en([-_]|$)/i.test(v.lang));
    this._voice = english.find((v) => v.default) || english.find((v) => /^en[-_]US$/i.test(v.lang) && v.localService)
      || english.find((v) => v.localService) || english[0] || null;
    return this._voice;
  }

  say(move) {
    if (!this.available) return;
    const m = typeof move === 'string' ? parseMove(move) : move;
    if (!m) return;
    if (!this.busy) return this.speak(m);
    const now = this.saying;
    if (!this.waiting && now && now.base === m.base && now.amount === m.amount && m.amount !== 2
      && this.clock() - now.at < DOUBLE_MS) {
      // Cut the word short; "two" is said once the voice reports that it stopped.
      this.waiting = { base: m.base, amount: 2 };
      this.saying = null;
      this.synth.cancel();
      return;
    }
    if (this.waiting && this.waiting.base === m.base) {
      const amount = (this.waiting.amount + m.amount) % 4;
      this.waiting = amount ? { base: m.base, amount } : null;
    } else this.waiting = { base: m.base, amount: m.amount };
  }

  speak(m) {
    const text = spokenMove(m);
    if (!text) return;
    const u = new this.Utterance(text);
    u.lang = 'en-US';
    const voice = this.voice();
    if (voice) u.voice = voice;
    u.rate = this.rate;
    const done = () => {
      if (this.current !== u) return;
      this.current = null;
      clearTimeout(this.guard);
      this.busy = false;
      const next = this.waiting;
      this.waiting = null;
      if (next) this.speak(next);
    };
    u.onend = done;
    u.onerror = done;
    this.current = u;
    this.saying = { ...m, at: this.clock() };
    this.busy = true;
    // If the voice never reports that it finished, carry on anyway.
    clearTimeout(this.guard);
    this.guard = setTimeout(() => {
      if (this.current !== u) return;
      this.synth.cancel();
      setTimeout(done, 100); // the voice needs a moment after being cut off
    }, 2000);
    this.synth.speak(u);
  }

  /** Wake the Mac's voice without a sound, so the first move is not said late. */
  warmUp() {
    if (!this.available || this.busy) return;
    const u = new this.Utterance('r');
    u.lang = 'en-US';
    u.volume = 0;
    this.synth.speak(u);
  }

  /** Stop talking right away and forget what was waiting. */
  stop() {
    clearTimeout(this.guard);
    this.current = null;
    this.busy = false;
    this.waiting = null;
    if (this.available) this.synth.cancel();
  }
}
