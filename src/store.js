// Local persistence. Electron keeps localStorage in the app's user-data folder.
import { useChoices } from './choice.js';

const read = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const DEFAULT_SETTINGS = {
  inspection: true,
  // How the cube is held: holdTop / holdFront (cube faces, U = white, F = green) and holdFlip
  // (turned over while solving). Filled in by settings.get(), also from the two older settings.
  autoConnect: true,
  autoUpdate: true, // look for a new version when the app opens
  training: 'full', // phased training tab on the Timer
  theme: 'system', // light, dark or system
  speakMoves: false, // say each turn aloud
  dailyMinutes: 5, // how long the daily session of Learn aims to be
};

export const settings = {
  get() {
    const s = { ...DEFAULT_SETTINGS, ...read('settings', {}) };
    if (s.holdTop == null) {
      // Before the hold could be picked freely: "yellow on top" and a cube view for solving.
      s.holdTop = s.yellowUp ? 'D' : 'U';
      s.holdFront = 'F';
      s.holdFlip = (s.solveView !== 'white-top') !== !!s.yellowUp;
    }
    return s;
  },
  set(patch) { write('settings', { ...this.get(), ...patch }); },
};

export const solves = {
  all() { return read('solves', []); },
  save(list) { write('solves', list); },
  add(s) { const l = this.all(); l.push(s); this.save(l); return l; },
  update(id, patch) { this.save(this.all().map((s) => (s.id === id ? { ...s, ...patch } : s))); },
  remove(id) { this.save(this.all().filter((s) => s.id !== id)); },
};

export const learned = {
  all() { return new Set(read('learned', [])); },
  toggle(id) {
    const s = this.all();
    s.has(id) ? s.delete(id) : s.add(id);
    write('learned', [...s]);
    return s;
  },
};

/**
 * Which algorithm is in use for a case that offers more than one: { case id:
 * alt key }, as written in algs.js. No entry means the main algorithm.
 * choice.js turns this into the cases the whole app works with.
 */
export const picks = {
  all() { return read('algs', {}); },
  set(id, pick) {
    const all = this.all();
    if (pick) all[id] = pick; else delete all[id];
    write('algs', all);
  },
};
useChoices(() => picks.all());

/**
 * The practice ladder of Learn, per algorithm of a case (keyOf in choice.js:
 * the case id for its main algorithm): { done: [stage ids], names, picture,
 * hands }. `hands` is the day the case got "in the hands" (five clean runs in a
 * row from the picture alone). It is a mark of its own: `learned` is the tick
 * the user sets by hand.
 */
export const ladder = {
  all() { return read('ladder', {}); },
  get(id) { return this.all()[id] ?? null; },
  set(id, progress) { write('ladder', { ...this.all(), [id]: progress }); },
};

/**
 * When each case that is in the hands comes back in the daily session of
 * Learn, per algorithm of a case like `ladder`: { level, due, last } (see due.js). Kept beside `ladder`,
 * which it never changes.
 */
export const review = {
  all() { return read('review', {}); },
  get(id) { return this.all()[id] ?? null; },
  set(id, entry) { write('review', { ...this.all(), [id]: entry }); },
};

/** The last daily session that was finished: { day }. */
export const daily = {
  get() { return read('daily', {}); },
  set(value) { write('daily', value); },
};

/** Practice-drill progress and options, one key per drill. */
export const drills = {
  get(key, fallback) { return read('drill:' + key, fallback); },
  set(key, value) { write('drill:' + key, value); },
};

export const cubeMac = {
  get(name) { return read('mac', {})[name] || null; },
  set(name, mac) { write('mac', { ...read('mac', {}), [name]: mac }); },
  clear() { localStorage.removeItem('mac'); },
};
