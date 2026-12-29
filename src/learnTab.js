// Learn: the guide for someone new to a method. One chapter per step, in the
// order the steps are solved; each chapter says what the step is, then shows
// its cases. Nothing is timed here. Timed recall is Case training.
import { CubeView } from './view3d.js';
import { Cube, parseAlg, formatMove, invertAlg } from './cube.js';
import { LL_SCHEME, caseSvg } from './net.js';
import { METHODS, casesOf } from './methods.js';
import { caseHelp, groupHelp } from './caseHelp.js';
import { casePicture, sheetHtml, chunksHtml, movesByPart, partAt } from './caseSheet.js';
import { learned, settings } from './store.js';
import { game } from './game.js';

const caseOf = (alg) => new Cube().apply(invertAlg(alg)).toString();

export class LearnTab {
  constructor(el, { practise, train }) {
    this.el = el;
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
            <button class="btn small" id="demo-reset" disabled>Reset</button>
          </div>
          <code id="demo-alg" class="muted">Pick a case to watch it.</code>
          <div id="demo-part" class="demo-part"></div>
          <button class="btn primary" id="demo-practise" disabled>Try it on my cube</button>
        </div>
      </div>`;
    this.$ = (id) => el.querySelector('#' + id);
    this.view = new CubeView(this.$('demo-stage'), { scheme: LL_SCHEME, speed: 260 });
    this.$('demo-play').onclick = () => this.play();
    this.$('demo-reset').onclick = () => this.pick(this.current);
    this.$('demo-practise').onclick = () => { clearTimeout(this.timer); practise(this.current.id, this.set().id); };
    el.addEventListener('click', (e) => {
      const chapter = e.target.closest('[data-step]'), set = e.target.closest('[data-set]'), card = e.target.closest('[data-alg]');
      if (chapter) { this.stepId = chapter.dataset.step; this.save(); this.render(); }
      else if (set) { this.setOf[this.stepId] = set.dataset.set; this.save(); this.render(); }
      else if (e.target.closest('[data-train]')) train(this.step().train);
      else if (e.target.closest('[data-watch]')) this.play();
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

  render() {
    const done = learned.all(), st = this.step(), set = this.set();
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

  /** The picked case explained: picture as held, then spot, hold, what happens, parts. Only for cases that have their own texts. */
  sheet() {
    const c = this.current, h = this.help;
    if (!h.own) return '';
    return `
        <div class="card sheet" id="sheet">
          <div class="sheet-pic">${casePicture(c, h)}</div>
          <div class="sheet-body">
            <div class="sheet-head"><h3>${c.name}</h3><button type="button" class="btn small" data-watch>Watch it</button></div>
            ${sheetHtml(h, this.at)}
          </div>
        </div>`;
  }

  pick(a) {
    clearTimeout(this.timer);
    this.current = a;
    this.help = caseHelp(a);
    this.at = 0;
    this.moves = parseAlg(a.alg);
    this.model = new Cube(caseOf(a.alg));
    this.view.setState(this.model.toString());
    this.$('demo-title').textContent = a.name;
    this.$('demo-play').disabled = this.$('demo-reset').disabled = this.$('demo-practise').disabled = false;
    this.renderAlg();
  }

  /** The algorithm under the 3D cube and in the case sheet: the move being turned is lit, and the part it belongs to. */
  renderAlg() {
    const chunks = this.help.chunks, alg = this.$('demo-alg'), part = this.$('demo-part');
    alg.className = '';
    if (!chunks) {
      alg.innerHTML = this.moves.map((m, i) => `<span class="${i === this.at - 1 ? 'on' : ''}">${formatMove(m)}</span>`).join(' ');
      part.textContent = '';
      return;
    }
    const i = partAt(chunks, this.at);
    alg.innerHTML = movesByPart(chunks, this.at);
    part.textContent = i < 0 ? `${chunks.length} parts` : [`Part ${i + 1} of ${chunks.length}`, chunks[i].name].filter(Boolean).join(' · ');
    const inSheet = this.el.querySelector('[data-chunks]');
    if (inSheet) inSheet.innerHTML = chunksHtml(chunks, this.at);
  }

  play() {
    clearTimeout(this.timer);
    if (this.at >= this.moves.length) this.pick(this.current);
    const next = () => {
      if (this.at >= this.moves.length) return;
      const m = this.moves[this.at++];
      this.model.turn(m.base, m.amount);
      this.view.turn(m.base, m.amount, this.model.toString());
      this.renderAlg();
      this.timer = setTimeout(next, 420);
    };
    this.timer = setTimeout(next, 400);
  }
}
