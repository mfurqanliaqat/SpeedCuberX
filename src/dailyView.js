// The daily session on screen: first the new case on its practice ladder, then
// the cases that are due, one run each, from memory. It is the ladder's screen
// (ladderView.js) with a session around it; what comes next is decided in
// daily.js. Nothing is timed: the minutes are only how long it goes on.
import { LadderView } from './ladderView.js';
import { Daily, planDay } from './daily.js';
import { learnPath } from './path.js';
import { keyOf } from './choice.js';
import { STAGES } from './ladder.js';
import { ladder, review, daily as lastDay } from './store.js';
import { dayOf, addDays, daysBetween } from './due.js';

const names = (cases) => cases.map((c) => c.name).join(', ').replace(/, ([^,]*)$/, ' and $1');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** How far a case is up its ladder, in words. */
export function rungWords(p) {
  if (p?.hands) return 'in your hands';
  const passed = STAGES.findLastIndex((s) => p?.done?.includes(s.id)) + 1;
  return passed ? `${passed} of ${STAGES.length} steps done` : 'just begun';
}

export class DailyView extends LadderView {
  constructor(el, opts) {
    super(el, opts);
    el.classList.add('daily');
  }

  /**
   * Begin a session. `fresh`: the new case, or null. `due`: the cases to
   * review. `free`: free practice, which leaves the review dates alone.
   */
  start({ fresh, due, free = false, minutes }) {
    this.daily = new Daily({ fresh, due, free, minutes, now: performance.now() });
    this.minutes = minutes;
    this.finished = null;
    this.said = '';
    this.runs = 0;
    this.freshSeen = false;
    this.freshFrom = fresh ? rungWords(ladder.get(keyOf(fresh))) : '';
    this.advance();
  }

  heading() { return this.daily.free ? 'Free practice' : 'Today’s practice'; }
  baseButtons() { return [...(this.daily.now?.kind === 'new' ? super.baseButtons() : []), ['stop', 'Finish for today']]; }
  handsButtons() { return [['on', 'Carry on', 'main']]; }
  handsNote() { return 'It stays marked on the Learn page. From tomorrow it comes back in your daily practice.'; }
  offersTiming() { return false; }
  /** What the run before brought. Between two cases it is said once: with the setup, or with the first look if there is no setup. */
  lastLine() {
    const p = this.p;
    if (p.last) return super.lastLine();
    return ['preparing', 'setup'].includes(p.phase) || this.daily.now?.ready ? this.said : '';
  }

  /** Ask the session what comes now, and show it. */
  advance() {
    const d = this.daily, was = d.now, cube = this.isConnected() ? this.getCube().toString() : null;
    const step = d.next(cube, performance.now());
    if (!step) return this.finish();
    if (step.kind === 'review') {
      if (step.ready) this.said = this.said ? `${this.said} The next case is on your cube already. Look at the top again.` : 'A case you know is on your cube already. Look at the top.';
      // A copy of the ladder progress: a review never changes what the ladder has kept.
      return this.open(step.c, { progress: { ...ladder.get(keyOf(step.c)) }, onSave: () => {}, once: true, blind: true, route: () => d.route() });
    }
    this.freshSeen = true;
    if (was?.kind === 'new' && this.case === step.c) { // the same new case: one more run
      this.p.prepare(this.getCube().toString(), performance.now());
      return this.askSolver();
    }
    this.open(step.c, { once: true });
  }

  /** A run is finished: keep the result of a review, then move on. */
  ran() {
    const p = this.p, d = this.daily, c = this.case;
    this.runs++;
    if (d.now.kind === 'review') {
      const kept = d.record(c, p.last.clean, review.get(keyOf(c)), dayOf());
      if (kept) review.set(keyOf(c), kept);
      this.said = p.last.clean ? `That was ${c.name}. Clean.` : `That was ${c.name}. It had help, so it comes back ${d.free ? 'another time' : 'tomorrow'}.`;
    } else this.said = `${super.lastLine()} Now the ones you know.`;
    this.advance();
  }

  action(act) {
    if (act === 'stop') return this.finish('stop'), this.render();
    if (act === 'leave') return this.leave();
    if (act === 'on') { // the new case just got in the hands
      this.daily.freshDone();
      this.said = `${this.case.name} is in your hands.`;
      return this.advance(), this.render();
    }
    super.action(act);
  }

  /** The session is over: by itself (`time`, `all`) or because it was stopped. */
  finish(why = this.daily.over) {
    const d = this.daily, today = dayOf(), rungs = ladder.all();
    this.player.stop();
    const fresh = this.freshSeen ? { c: d.fresh, now: rungWords(rungs[keyOf(d.fresh)]) } : null;
    const practised = this.runs > 0 || (!!fresh && fresh.now !== this.freshFrom);
    if (practised && !d.free) lastDay.set({ day: today });
    const tomorrow = planDay({ path: learnPath(), rungs, reviews: review.all(), today: addDays(today, 1) });
    this.finished = { why, fresh, practised, reviews: d.done, tomorrow, left: d.queue.length };
  }

  show() {
    if (!this.finished) return super.show();
    this.active = true;
    this.render();
  }

  resync() { if (!this.finished) super.resync(); }
  onMove(e) { if (!this.finished) super.onMove(e); }
  tick() { if (!this.finished) super.tick(); }

  render() {
    if (!this.active || !this.daily) return;
    if (!this.finished) return super.render();
    const f = this.finished, d = this.daily, today = dayOf();
    const back = (entry) => { const n = daysBetween(today, entry.due); return n === 1 ? 'back tomorrow' : `back in ${n} days`; };
    const rows = [
      f.fresh && f.practised ? `<li class="${f.fresh.now === 'in your hands' ? 'ok' : ''}"><b>${f.fresh.c.name}</b><small>new · ${f.fresh.now}</small></li>` : '',
      ...f.reviews.map((r) => `<li class="${r.clean ? 'ok' : 'help'}"><b>${r.c.name}</b><small>${r.clean ? 'clean' : 'with help'}${r.entry ? ` · ${back(r.entry)}` : ''}</small></li>`),
    ].join('');
    const next = d.free ? 'Free practice does not change when your cases come back.'
      : [f.tomorrow.due.length ? `Tomorrow: ${names(f.tomorrow.due)} ${f.tomorrow.due.length === 1 ? 'comes' : 'come'} back.` : 'Nothing comes back tomorrow.',
        f.left ? `${plural(f.left, 'case')} left for next time.` : '',
        f.tomorrow.fresh ? `${f.tomorrow.fresh === f.fresh?.c ? 'To carry on with' : 'Next new case'}: ${f.tomorrow.fresh.name}.` : ''].filter(Boolean).join(' ');
    this.$('label').textContent = d.free ? 'Free practice done' : f.practised ? 'Done for today' : 'Stopped';
    this.setStatus(!f.practised ? 'Nothing was practised this time. Come back whenever you like.'
      : f.why === 'time' ? `That is your ${this.minutes} minutes. Well done.`
        : f.why === 'all' ? 'That is everything for today. Well done.' : 'Good. That is enough for today.');
    const moves = this.$('moves'), body = `<div class="day-sum">${rows ? `<ul>${rows}</ul>` : ''}<p>${next}</p></div>`;
    moves.className = 'moves plain';
    if (moves.innerHTML !== body) moves.innerHTML = body;
    this.$('fixes').textContent = '';
    this.view.setHint(null);
    this.buttons([['leave', 'Back to Learn', 'main']]);
    const side = this.side();
    if (this.sideHtml !== side) this.$('side').innerHTML = this.sideHtml = side;
  }

  /** The panel on the right: what today holds, then the case at hand (a review only once it is shown). */
  side() {
    const d = this.daily, now = d.now, over = !!this.finished;
    const row = (cls, name, note) => `<li class="${cls}"><i></i><span><b>${name}</b><small>${note}</small></span></li>`;
    const fresh = d.fresh ? row(now?.kind === 'new' ? 'here' : !d.freshOpen ? 'done' : '', d.fresh.name, `New · ${rungWords(ladder.get(keyOf(d.fresh)))}`) : '';
    const waiting = d.queue.length - (now?.kind === 'review' ? 1 : 0);
    const reviews = d.planned ? row(now?.kind === 'review' ? 'here' : !d.queue.length ? 'done' : '',
      d.free ? 'Cases you know' : 'Review', `${d.done.length} of ${d.planned} done${waiting > 0 && now?.kind === 'review' ? ` · ${waiting} to go` : ''}`) : '';
    const today = `
      <div class="card day-card"><h3>${d.free ? 'Free practice' : 'Today'}</h3><ol class="rungs day-list">${fresh}${reviews}</ol>
        <p class="rungs-note">${over ? 'See you next time.' : `About ${this.minutes} minutes. It ends by itself after a run, never in the middle of one.`}</p></div>`;
    if (over) return today;
    if (now?.kind === 'new') return today + super.side();
    const p = this.p;
    return `${today}
      <div class="card tip"><h3>${p.shown ? this.case.name : 'From memory'}</h3><p>${p.shown ? this.help.spot
        : 'The app puts a case you know on your cube and does not say which. Find it, hold it, do its algorithm. If you are stuck, the hint is there, and the case simply comes back sooner.'}</p></div>
      <div class="card tip"><h3>Good to know</h3><p>The app follows every turn, but it cannot see your hands. It takes it that you hold the cube yellow on top, green facing you.</p></div>`;
  }

  leave() { this.back(); }
}
