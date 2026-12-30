// Learn: the guide for someone new to a method. One chapter per step, in the
// order the steps are solved; each chapter says what the step is, then shows
// its cases. Nothing is timed here. Timed recall is Case training.
import { CubeView } from './view3d.js';
import { Cube, formatMove, invertAlg } from './cube.js';
import { LL_SCHEME, caseSvg } from './net.js';
import { METHODS, casesOf, groupsOf } from './methods.js';
import { caseHelp, groupHelp } from './caseHelp.js';
import { casePicture, sheetHtml, choiceHtml, chunksHtml, movesByPart, partAt } from './caseSheet.js';
import { learned, ladder, review, picks, daily as lastDay, settings } from './store.js';
import { keyOf, baseOf } from './choice.js';
import { game } from './game.js';
import { AlgPlayer } from './algPlayer.js';
import { LadderView, pipsHtml } from './ladderView.js';
import { STAGES, CLEAN_RUNS } from './ladder.js';
import { learnPath, pathState } from './path.js';
import { planDay } from './daily.js';
import { DailyView, rungWords } from './dailyView.js';
import { QuizView } from './quizView.js';
import { dayOf, addDays } from './due.js';

const caseOf = (alg) => new Cube().apply(invertAlg(alg)).toString();

export class LearnTab {
  /** `practise(id, setId)` and `time(id, setId)` open a case in Case training, guided or timed; `train(step)` opens a timed step. */
  constructor(el, { practise, train, time, getCube, isConnected }) {
    this.el = el;
    this.cube = { getCube, isConnected, time };
    this.method = METHODS[0];
    const saved = settings.get().learn || {};
    this.stepId = this.method.steps.some((s) => s.id === saved.step) ? saved.step : this.method.steps[0].id;
    this.setOf = saved.sets || {}; // step id -> the set shown
    el.innerHTML = `
      <div class="learn-layout">
        <div class="learn-main">
          <div class="page-head"><h1>Learn ${this.method.name}</h1><p>A guide through the method, one step at a time. Take them in order.</p></div>
          <div class="card today" id="today"></div>
          <div class="path card" id="chapters"></div>
          <div id="chapter"></div>
        </div>
        <div class="card demo">
          <h3 id="demo-title">Watch an algorithm</h3>
          <div class="stage" id="demo-stage"></div>
          <div class="controls" style="display:flex;gap:6px;margin-top:10px">
            <button class="btn small" id="demo-play" disabled>Play</button>
            <button class="btn small" id="demo-part" disabled>Next part</button>
            <button class="btn small" id="demo-reset" disabled>Reset</button>
          </div>
          <code id="demo-alg" class="muted">Pick a case to watch it.</code>
          <div id="demo-note" class="demo-part"></div>
          <button class="btn primary" id="demo-practise" disabled>Try it on my cube</button>
        </div>
      </div>
      <div class="learn-practice" id="practice" hidden></div>
      <div class="learn-practice" id="daily" hidden></div>
      <div class="learn-quiz" id="quiz" hidden></div>`;
    this.$ = (id) => el.querySelector('#' + id);
    this.view = new CubeView(this.$('demo-stage'), { scheme: LL_SCHEME, speed: 260 });
    this.player = new AlgPlayer(this.view, { onChange: () => this.renderAlg(), onEnd: () => this.watched() });
    this.$('demo-play').onclick = () => (this.player.playing ? this.player.pause() : this.play());
    this.$('demo-part').onclick = () => this.player.play(false);
    this.$('demo-reset').onclick = () => this.player.rewind();
    // The 16 beginner cases are practised here, on the ladder; the others are walked through in Case training.
    this.$('demo-practise').onclick = () => {
      this.player.pause();
      if (this.help.own) this.openLadder(); else practise(this.current.id, this.set().id);
    };
    // The list of algorithms on a case's sheet stays open or shut as it was left, whatever is redrawn.
    el.addEventListener('toggle', (e) => { if (e.target.matches?.('.alg-choice')) this.choiceOpen = e.target.open; }, true);
    el.addEventListener('click', (e) => {
      const chapter = e.target.closest('[data-step]'), set = e.target.closest('[data-set]'), card = e.target.closest('[data-alg]');
      const tile = e.target.closest('[data-path]'), day = e.target.closest('[data-day]');
      const option = e.target.closest('.sheet [data-pick]');
      if (option) this.choose(option.dataset.pick);
      else if (tile) this.jump(tile.dataset.path);
      else if (day) { this.player.pause(); day.dataset.day === 'quiz' ? this.openQuiz() : this.openDaily(day.dataset.day); }
      else if (chapter) { this.stepId = chapter.dataset.step; this.save(); this.render(); }
      else if (set) { this.setOf[this.stepId] = set.dataset.set; this.save(); this.render(); }
      else if (e.target.closest('[data-train]')) train(this.step().train);
      else if (e.target.closest('[data-watch]')) this.play();
      else if (e.target.closest('[data-ladder]')) { this.player.pause(); this.openLadder(); }
      else if (e.target.closest('[data-time]')) { this.player.pause(); time(this.current.id, this.set().id); }
      else if (card && e.target.closest('[data-learned]')) { learned.toggle(card.dataset.alg); this.render(); game.check(); }
      else if (card) {
        this.pick(casesOf(this.set()).find((a) => a.id === card.dataset.alg));
        this.render();
        this.$('sheet')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        this.play();
      }
    });
  }

  step() { return this.method.steps.find((s) => s.id === this.stepId); }
  set() { const st = this.step(); return st.sets.find((x) => x.id === this.setOf[st.id]) || st.sets[0]; }
  save() { settings.set({ learn: { step: this.stepId, sets: this.setOf } }); }

  // ---- The practice ladder: takes the page over while a case is practised on the cube ----

  // The ladder, the daily session and the quiz each take the page over while they are open: `over` is the one that has it.
  get practising() { return !!this.over; }

  takeOver(id, view) {
    this.over = view;
    this.el.querySelector('.learn-layout').hidden = true;
    for (const box of ['practice', 'daily', 'quiz']) this.$(box).hidden = box !== id;
  }

  close() {
    this.over.hide();
    this.over = null;
    for (const box of ['practice', 'daily', 'quiz']) this.$(box).hidden = true;
    this.el.querySelector('.learn-layout').hidden = false;
    this.render();
  }

  openLadder() {
    this.ladderView ??= new LadderView(this.$('practice'), {
      ...this.cube, back: () => this.close(), time: (c) => this.cube.time(c.id, this.set().id),
    });
    this.takeOver('practice', this.ladderView);
    this.ladderView.open(this.current);
    this.ladderView.show();
  }

  /** The daily session. `how`: 'all', 'review' (without the new case) or 'free' (free practice). */
  openDaily(how) {
    const plan = this.plan();
    this.dailyView ??= new DailyView(this.$('daily'), { ...this.cube, back: () => this.close() });
    this.takeOver('daily', this.dailyView);
    this.dailyView.start({
      fresh: how === 'all' ? plan.fresh : null, due: how === 'free' ? plan.hands : plan.due,
      free: how === 'free', minutes: settings.get().dailyMinutes,
    });
    this.dailyView.show();
  }

  openQuiz() {
    this.quizView ??= new QuizView(this.$('quiz'), { back: () => this.close(), open: (id) => { this.close(); this.jump(id); } });
    this.takeOver('quiz', this.quizView);
    this.quizView.start();
  }

  plan(today = dayOf()) { return planDay({ path: learnPath(), rungs: ladder.all(), reviews: review.all(), today }); }

  /** Open a case of the path where it is explained. Nothing on the path is locked. */
  jump(id) {
    const step = this.method.steps.find((s) => s.sets.some((x) => x.level === 'beginner' && casesOf(x).some((a) => a.id === id)));
    const set = step.sets.find((x) => x.level === 'beginner');
    this.stepId = step.id;
    this.setOf[step.id] = set.id;
    this.save();
    this.pick(casesOf(set).find((a) => a.id === id));
    this.render();
    this.$('sheet')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // The live cube, as main.js hands it to every view that follows turns.
  onMove(e) { this.over?.onMove(e); }
  resync() { this.over?.resync(); }
  show() { this.over?.show(); }
  hide() { this.player.pause(); this.over?.hide(); }

  /** Where Learn opens: the path of the 16 beginner cases, and what today holds. */
  todayHtml() {
    const rungs = ladder.all(), path = pathState(rungs), plan = this.plan(), minutes = settings.get().dailyMinutes;
    const done = lastDay.get().day === dayOf(), fresh = plan.fresh, n = plan.due.length;
    const names = (cases) => cases.map((c) => c.name).join(', ').replace(/, ([^,]*)$/, ' and $1');
    const tile = ({ c, state }) => `
      <button type="button" data-path="${c.id}" class="${state}" title="${c.name}${{ hands: ': in the hands', next: ': next on your path', started: ': started', ahead: '' }[state]}">
        ${caseSvg(caseOf(c.alg), c.kind)}<b>${c.name.replace(/ \(.*/, '')}</b>${state === 'next' ? '<em>Next</em>' : state === 'hands' ? '<em>✓</em>' : ''}</button>`;
    const row = (kind, title) => `<div class="trail"><span>${title}</span><div>${path.cases.filter((x) => x.c.kind === kind).map(tile).join('')}</div></div>`;
    const tomorrow = this.plan(addDays(dayOf(), 1)).due;
    const begun = fresh && rungs[keyOf(fresh)]?.done?.length;
    const say = done ? `Done for today. ${tomorrow.length ? `Tomorrow: ${names(tomorrow)} ${tomorrow.length === 1 ? 'comes' : 'come'} back.` : 'Nothing comes back tomorrow.'}`
      : fresh && n ? `Today: ${begun ? `carry on with ${fresh.name}` : `a new case, ${fresh.name}`}, then ${n === 1 ? 'one case you know' : `${n} cases you know`}.`
        : fresh ? `Today: ${begun ? `carry on with ${fresh.name} (${rungWords(rungs[keyOf(fresh)])})` : `a new case, ${fresh.name}`}. Nothing else is due.`
          : n ? `Today: ${n === 1 ? 'one case is' : `${n} cases are`} due. There is no new case, all ${path.total} are in your hands.`
            : 'Nothing is due today, and there is no new case. Free practice is open if you feel like turning.';
    const can = fresh || n;
    const btns = [
      can && !done ? `<button type="button" class="btn primary" data-day="all">Start today’s ${minutes} minutes</button>` : '',
      can && done ? '<button type="button" class="btn small" data-day="all">Go again</button>' : '',
      fresh && n && !done ? '<button type="button" class="btn small" data-day="review">Without the new case</button>' : '',
      plan.hands.length && (done || !n) ? '<button type="button" class="btn small" data-day="free">Free practice</button>' : '',
      '<button type="button" class="btn small" data-day="quiz">Spot the case</button>',
    ].join('');
    return `
      <div class="today-head">
        <div><h2>Your path</h2><p>The 16 cases of 2-look OLL and PLL, easiest first. Nothing is locked: press any case to open it.</p></div>
        <div class="today-count"><b>${path.hands} of ${path.total}</b><span>in the hands</span><div class="xp-bar small"><i style="width:${(path.hands / path.total) * 100}%"></i></div></div>
      </div>
      ${row('oll', '2-look OLL')}${row('pll', '2-look PLL')}
      <div class="today-day ${done ? 'done' : ''}"><p>${say}</p><div class="today-btns">${btns}</div></div>`;
  }

  /** The demo of a ladder case ran to its end: that is the ladder's first step. */
  watched() {
    const key = keyOf(this.current), p = ladder.get(key) ?? { done: [] };
    if (!this.help.own || p.done.includes('watch')) return;
    ladder.set(key, { ...p, done: [...p.done, 'watch'] });
    this.render();
  }

  render() {
    if (this.over) return this.over.render();
    const done = learned.all(), st = this.step(), set = this.set(), rungs = ladder.all(), next = pathState(rungs).next, nextKey = next && keyOf(next);
    this.$('today').innerHTML = this.todayHtml();
    const count = (s) => { const ids = new Set(s.sets.flatMap(casesOf).map((a) => a.id)); return [[...ids].filter((id) => done.has(id)).length, ids.size]; };
    this.$('chapters').innerHTML = `
      <div class="path-steps">${this.method.steps.map((s, i) => {
        const [n, of] = count(s), all = of > 0 && n === of;
        return `<button type="button" data-step="${s.id}" class="${all ? 'done' : ''} ${s.id === st.id ? 'here open' : ''}">
          <i>${all ? '✓' : i + 1}</i><b>${s.name}</b><small>${of ? `${n} / ${of} learned` : 'No algorithms'}</small></button>`;
      }).join('')}
      </div>`;

    const card = (a) => `
          <div class="card alg ${done.has(a.id) ? 'learned' : ''} ${this.current?.id === a.id ? 'on' : ''}" data-alg="${a.id}" role="button" tabindex="0">
            ${caseSvg(caseOf(a.alg), set.kind)}
            <div class="alg-text">
              <b>${a.name}</b>
              <code>${a.alg}</code>
              ${caseHelp(a).own ? this.handsHtml(rungs[keyOf(a)]) || (keyOf(a) === nextKey ? '<span class="hands next">Next on your path</span>' : '') : ''}
            </div>
            <button type="button" class="tick" data-learned aria-pressed="${done.has(a.id)}" title="${done.has(a.id) ? 'Learned' : 'Mark as learned'}" aria-label="${done.has(a.id) ? 'Learned' : 'Mark as learned'}">✓</button>
          </div>`;
    const grid = (algs) => `<div class="alg-grid">${algs.map(card).join('')}</div>`;
    const groups = set ? groupsOf(set).map((g) => {
      const n = g.cases.filter((a) => done.has(a.id)).length, help = groupHelp(g);
      // Cases sorted under small headings where the group's help has them (yellow corners on top: one, none, two).
      const subs = help.subs ? [...new Set(g.cases.map((a) => a.sub))] : [];
      // The picked case is explained right under the row of cards it sits in.
      const here = (algs) => (this.current?.set === set.title && algs.some((a) => a.id === this.current.id) ? this.sheet() : '');
      return `
      <div class="alg-section">
        <div class="alg-head">
          <h3>${g.title}</h3>
          <div class="xp-bar small"><i style="width:${(n / g.cases.length) * 100}%"></i></div>
          <span>${n} / ${g.cases.length}</span>
        </div>
        ${help.tell ? `<p class="tell"><b>Which one is it?</b> ${help.tell}</p>` : ''}
        ${subs.length ? subs.map((id) => { const algs = g.cases.filter((a) => a.sub === id); return `
        <div class="sub-head"><b>${help.subs[id].title}</b><span>${help.subs[id].tell}</span></div>
        ${grid(algs)}${here(algs)}`; }).join('') : `${grid(g.cases)}${here(g.cases)}`}
      </div>`;
    }).join('') : '';

    this.$('chapter').innerHTML = `
      <div class="card lesson">
        <div class="lesson-head">
          <div><h2>${st.name}</h2><p>${st.about}</p></div>
          <button type="button" class="btn small" data-train>Train ${st.name}</button>
        </div>
        <ul class="path-tips">${st.tips.map((t) => `<li>${t}</li>`).join('')}</ul>
      </div>
      ${st.sets.length > 1 ? `<div class="seg set-seg">${st.sets.map((x) => `<button type="button" data-set="${x.id}" class="${x === set ? 'on' : ''}">${x.short || x.title} · ${casesOf(x).length}</button>`).join('')}</div>` : ''}
      ${groups}`;
  }

  /** On a case card: the "in the hands" mark, or how far the ladder has been climbed. */
  handsHtml(p) {
    if (!p?.done?.length) return '';
    if (p.hands) return '<span class="hands in">In the hands</span>';
    if (p.done.includes('names')) return `<span class="hands">${pipsHtml(Math.min(p.picture || 0, CLEAN_RUNS), CLEAN_RUNS)}${Math.min(p.picture || 0, CLEAN_RUNS)} of ${CLEAN_RUNS} clean runs</span>`;
    return `<span class="hands">Practice: step ${STAGES.findLastIndex((s) => p.done.includes(s.id)) + 2} of ${STAGES.length}</span>`;
  }

  /** Under the explanation: where the case stands on the ladder, and the way onto the cube. */
  ladderHtml() {
    const p = ladder.get(keyOf(this.current)) ?? { done: [] }, next = p.hands ? null : STAGES[Math.min(STAGES.findLastIndex((s) => p.done.includes(s.id)) + 1, STAGES.length - 1)];
    const steps = STAGES.map((s) => `<li class="${p.done.includes(s.id) ? 'done' : s === next ? 'here' : ''}">${s.name}</li>`).join('');
    return `
          <div class="sheet-ladder">
            <div><h4>Practise it${p.hands ? ' · in the hands' : ''}</h4><ol>${steps}</ol></div>
            <div class="sheet-ladder-btns">
              ${p.hands ? '<button type="button" class="btn small" data-time>Time it in Training</button>' : ''}
              <button type="button" class="btn small primary" data-ladder>${p.done.length ? 'Carry on practising' : 'Practise on my cube'}</button>
            </div>
          </div>`;
  }

  /** The picked case explained: picture as held, then spot, hold, what happens, parts. Only for cases that have their own texts. */
  sheet() {
    const c = this.current, h = this.help;
    if (!h.own) return '';
    return `
        <div class="card sheet" id="sheet">
          <div class="sheet-pic">${casePicture(c, h)}</div>
          <div class="sheet-body">
            <div class="sheet-head"><h3>${c.name}</h3><button type="button" class="btn small" data-watch>Watch it</button></div>
            ${sheetHtml(h, this.player.at)}
            ${choiceHtml(c, { open: this.choiceOpen })}
          </div>
          ${this.ladderHtml()}
        </div>`;
  }

  /**
   * Use another algorithm for the picked case. The picture, the hold, the
   * texts, the demo and the practice steps under the sheet are then those of
   * that algorithm, here and everywhere else.
   */
  choose(pick) {
    const base = baseOf(this.current);
    if (pick === this.current.pick) return;
    this.player.pause();
    picks.set(base, pick);
    this.pick(casesOf(this.set()).find((a) => baseOf(a) === base));
    this.render();
    game.check();
  }

  pick(a) {
    if (!this.current || baseOf(a) !== baseOf(this.current)) this.choiceOpen = false; // another case: its list starts folded
    this.current = a;
    this.help = caseHelp(a);
    this.$('demo-title').textContent = a.name;
    this.$('demo-play').disabled = this.$('demo-reset').disabled = this.$('demo-practise').disabled = false;
    this.$('demo-part').disabled = !this.help.chunks;
    this.$('demo-practise').textContent = this.help.own ? 'Practise on my cube' : 'Try it on my cube';
    this.player.load(a.alg, this.help.chunks, caseOf(a.alg));
  }

  /** The algorithm under the 3D cube and in the case sheet: the move being turned is lit, and the part it belongs to. */
  renderAlg() {
    const chunks = this.help.chunks, alg = this.$('demo-alg'), note = this.$('demo-note'), at = this.player.at;
    this.$('demo-play').textContent = this.player.playing ? 'Pause' : 'Play';
    alg.className = '';
    if (!chunks) {
      alg.innerHTML = this.player.moves.map((m, i) => `<span class="${i === at - 1 ? 'on' : ''}">${formatMove(m)}</span>`).join(' ');
      note.textContent = '';
      return;
    }
    const i = partAt(chunks, at);
    alg.innerHTML = movesByPart(chunks, at);
    note.textContent = i < 0 ? `${chunks.length} parts. It rests after each one.` : [`Part ${i + 1} of ${chunks.length}`, chunks[i].name].filter(Boolean).join(' · ');
    const inSheet = this.el.querySelector('[data-chunks]');
    if (inSheet) inSheet.innerHTML = chunksHtml(chunks, at);
  }

  play() { this.player.play(); }
}
