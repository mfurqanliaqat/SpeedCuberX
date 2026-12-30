// Spot the case, on screen: a picture, "which case is it?", then "how do you
// hold it?", with a word about each answer. It belongs to Learn: no cube, no
// clock. The questions and what is said about them come from quiz.js.
import { llSvg } from './net.js';
import { ladder, review } from './store.js';
import { dayOf, nudged } from './due.js';
import { keyOf } from './choice.js';
import { pipsHtml } from './ladderView.js';
import { ROUND, TURNS, turnWords, quizPool, buildRound, caseFeedback, holdFeedback, roundResult, turned } from './quiz.js';

const names = (cases) => cases.map((c) => c.name).join(', ').replace(/, ([^,]*)$/, ' and $1');

export class QuizView {
  /** `back()` returns to the Learn page; `open(id)` shows a case there. */
  constructor(el, { back, open }) {
    this.el = el;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const d = b.dataset;
      if ('case' in d) this.pickCase(d.case);
      else if ('turn' in d) this.pickTurn(d.turn);
      else if (d.q === 'next') { this.at++; this.render(); }
      else if (d.q === 'again') this.start();
      else if (d.q === 'back') back();
      else if (d.open) open(d.open);
    });
  }

  start() {
    const rungs = ladder.all(), pool = quizPool(rungs);
    this.filled = pool.some((c) => !rungs[keyOf(c)]?.hands && !rungs[keyOf(c)]?.done?.length);
    this.round = buildRound(pool);
    this.answers = [];
    this.at = 0;
    this.sooner = new Set(); // cases in the hands that come back sooner after a wrong answer
    this.render();
  }

  // Learn hands these to whatever has the page; the quiz has no use for the cube.
  show() { this.render(); }
  hide() {}
  onMove() {}
  resync() {}

  pickCase(id) {
    const q = this.round[this.at], a = (this.answers[this.at] ??= {});
    if (a.case) return;
    a.case = id;
    a.caseRight = caseFeedback(q, id).right;
    if (!a.caseRight) this.missed(q.c);
    this.render();
  }

  pickTurn(turn) {
    const q = this.round[this.at], a = this.answers[this.at];
    if (!a?.case || 'turn' in a) return;
    a.turn = turn;
    a.holdRight = holdFeedback(q, turn).right;
    if (!a.holdRight) this.missed(q.c);
    this.render();
  }

  /** A wrong answer about a case that is in the hands: it comes back in the daily practice tomorrow at the latest. */
  missed(c) {
    const hands = ladder.get(keyOf(c))?.hands;
    if (!hands) return;
    review.set(keyOf(c), nudged(review.get(keyOf(c)), hands, dayOf()));
    this.sooner.add(c);
  }

  render() {
    const head = '<div class="view-title"><button type="button" class="btn quiet ladder-back" data-q="back">‹ Back to Learn</button><b>Spot the case</b><span>No cube needed. Nothing is timed.</span></div>';
    const body = this.at >= this.round.length ? this.summaryHtml() : this.questionHtml();
    this.el.innerHTML = `<div class="quiz">${head}${body}</div>`;
  }

  questionHtml() {
    const q = this.round[this.at], a = this.answers[this.at] ?? {}, { c, help: h } = q;
    const picked = !!a.case, held = 'turn' in a;
    const fb = picked ? caseFeedback(q, a.case) : null, hold = held ? holdFeedback(q, a.turn) : null;
    const say = (f) => `<div class="quiz-say ${f.right ? 'right' : 'wrong'}"><b>${f.head}</b>${f.lines.map((l) => `<p>${l}</p>`).join('')}</div>`;
    const choice = (attr, value, label, { chosen, right, off }) =>
      `<button type="button" class="btn small ${off && right ? 'right' : ''} ${chosen && !right ? 'wrong' : ''}" data-${attr}="${value}" ${off ? 'disabled' : ''}>${label}</button>`;
    const cases = q.choices.map((x) => choice('case', x.id, x.name.replace(/ \(.*/, ''), { chosen: a.case === x.id, right: x.id === c.id, off: picked })).join('');
    const turns = TURNS.map((t) => choice('turn', t, turnWords(t), { chosen: a.turn === t, right: q.turns.includes(t), off: held })).join('');
    const shown = `<figure class="held">${llSvg(q.state, c.kind)}<figcaption>This side faces you</figcaption></figure>`;
    const after = held ? `<span class="quiz-arrow" aria-hidden="true">→</span><figure class="held">${llSvg(turned(q, hold.turn), c.kind, h.mark)}<figcaption>Held for ${c.name.replace(/ \(.*/, '')}</figcaption></figure>` : '';
    return `
      <div class="card quiz-card">
        <div class="quiz-top"><span>Picture ${this.at + 1} of ${this.round.length}</span>${pipsHtml(this.at + (held ? 1 : 0), this.round.length)}<span>${c.set} · ${c.group}</span></div>
        <div class="quiz-main">
          <div class="quiz-pics">${shown}${after}</div>
          <div class="quiz-qa">
            <h3>Which case is this?</h3>
            <div class="quiz-choices">${cases}</div>
            ${fb ? say(fb) : ''}
            ${picked ? `<h3>How do you hold it for the algorithm?</h3><div class="quiz-choices">${turns}</div>` : ''}
            ${hold ? say(hold) : ''}
            ${held ? `<div class="quiz-next"><button type="button" class="btn main" data-q="next">${this.at + 1 < this.round.length ? 'Next picture' : 'See how it went'}</button></div>` : ''}
          </div>
        </div>
      </div>
      ${this.filled && !this.at ? '<p class="quiz-note">You have not started many cases yet, so this round uses the first three of your path.</p>' : ''}`;
  }

  summaryHtml() {
    const r = roundResult(this.round, this.answers), sooner = [...this.sooner];
    const words = r.clean === r.of ? 'Every one right. Your eyes know these.' : r.clean >= r.of * 0.7 ? 'Good round.' : 'These take a few rounds. That is normal.';
    return `
      <div class="card quiz-card quiz-end">
        <h3>${r.clean} of ${r.of} right first time</h3>
        <p>${words}</p>
        ${r.again.length ? `<p>Worth another look:</p><div class="quiz-choices">${r.again.map((c) => `<button type="button" class="btn small" data-open="${c.id}">${c.name}</button>`).join('')}</div>` : ''}
        ${sooner.length ? `<p class="quiz-note">${names(sooner)} ${sooner.length === 1 ? 'is' : 'are'} in your hands, so ${sooner.length === 1 ? 'it comes' : 'they come'} back in your daily practice tomorrow at the latest.</p>` : ''}
        <div class="quiz-next"><button type="button" class="btn quiet" data-q="back">Back to Learn</button><button type="button" class="btn main" data-q="again">Another ${ROUND} pictures</button></div>
      </div>`;
  }
}
