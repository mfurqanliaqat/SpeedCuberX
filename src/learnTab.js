// Learn: the guide for someone new to a method. One chapter per step, in the
// order the steps are solved; each chapter says what the step is, then shows
// its cases. Nothing is timed here. Timed recall is Case training.
import { CubeView } from './view3d.js';
import { Cube, formatMove, invertAlg } from './cube.js';
import { LL_SCHEME, caseSvg } from './net.js';
import { METHODS, casesOf } from './methods.js';
import { caseHelp, groupHelp } from './caseHelp.js';
import { casePicture, sheetHtml, chunksHtml, movesByPart, partAt } from './caseSheet.js';
import { learned, ladder, settings } from './store.js';
import { game } from './game.js';
import { AlgPlayer } from './algPlayer.js';
import { LadderView, pipsHtml } from './ladderView.js';
import { STAGES, CLEAN_RUNS } from './ladder.js';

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
      <div class="learn-practice" id="practice" hidden></div>`;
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
    el.addEventListener('click', (e) => {
      const chapter = e.target.closest('[data-step]'), set = e.target.closest('[data-set]'), card = e.target.closest('[data-alg]');
      if (chapter) { this.stepId = chapter.dataset.step; this.save(); this.render(); }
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

  get practising() { return !this.$('practice').hidden; }

  openLadder() {
    this.ladderView ??= new LadderView(this.$('practice'), {
      ...this.cube, back: () => this.closeLadder(), time: (c) => this.cube.time(c.id, this.set().id),
    });
    this.el.querySelector('.learn-layout').hidden = true;
    this.$('practice').hidden = false;
    this.ladderView.open(this.current);
    this.ladderView.show();
  }

  closeLadder() {
    this.ladderView.hide();
    this.$('practice').hidden = true;
    this.el.querySelector('.learn-layout').hidden = false;
    this.render();
  }

  // The live cube, as main.js hands it to every view that follows turns.
  onMove(e) { if (this.practising) this.ladderView.onMove(e); }
  resync() { if (this.practising) this.ladderView.resync(); }
  show() { if (this.practising) this.ladderView.show(); }
  hide() { this.player.pause(); this.ladderView?.hide(); }

  /** The demo of a ladder case ran to its end: that is the ladder's first step. */
  watched() {
    const id = this.current.id, p = ladder.get(id) ?? { done: [] };
    if (!this.help.own || p.done.includes('watch')) return;
    ladder.set(id, { ...p, done: [...p.done, 'watch'] });
    this.render();
  }

  render() {
    if (this.practising) return this.ladderView.render();
    const done = learned.all(), st = this.step(), set = this.set(), rungs = ladder.all();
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
              ${caseHelp(a).own ? this.handsHtml(rungs[a.id]) : ''}
            </div>
            <button type="button" class="tick" data-learned aria-pressed="${done.has(a.id)}" title="${done.has(a.id) ? 'Learned' : 'Mark as learned'}" aria-label="${done.has(a.id) ? 'Learned' : 'Mark as learned'}">✓</button>
          </div>`;
    const grid = (algs) => `<div class="alg-grid">${algs.map(card).join('')}</div>`;
    const groups = set ? set.groups.map((g) => {
      const n = g.algs.filter((a) => done.has(a.id)).length, help = groupHelp(g);
      // Cases sorted under small headings where the group's help has them (yellow corners on top: one, none, two).
      const subs = help.subs ? [...new Set(g.algs.map((a) => a.sub))] : [];
      // The picked case is explained right under the row of cards it sits in.
      const here = (algs) => (this.current?.set === set.title && algs.some((a) => a.id === this.current.id) ? this.sheet() : '');
      return `
      <div class="alg-section">
        <div class="alg-head">
          <h3>${g.title}</h3>
          <div class="xp-bar small"><i style="width:${(n / g.algs.length) * 100}%"></i></div>
          <span>${n} / ${g.algs.length}</span>
        </div>
        ${help.tell ? `<p class="tell"><b>Which one is it?</b> ${help.tell}</p>` : ''}
        ${subs.length ? subs.map((id) => { const algs = g.algs.filter((a) => a.sub === id); return `
        <div class="sub-head"><b>${help.subs[id].title}</b><span>${help.subs[id].tell}</span></div>
        ${grid(algs)}${here(algs)}`; }).join('') : `${grid(g.algs)}${here(g.algs)}`}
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
    const p = ladder.get(this.current.id) ?? { done: [] }, next = p.hands ? null : STAGES[Math.min(STAGES.findLastIndex((s) => p.done.includes(s.id)) + 1, STAGES.length - 1)];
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
          </div>
          ${this.ladderHtml()}
        </div>`;
  }

  pick(a) {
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
