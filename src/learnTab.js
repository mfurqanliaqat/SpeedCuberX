import { CubeView } from './view3d.js';
import { Cube, parseAlg, formatMove, invertAlg } from './cube.js';
import { LL_SCHEME, llSvg } from './net.js';
import { SECTIONS, ROADMAP } from './algs.js';
import { average, fullSolves } from './stats.js';
import { learned } from './store.js';
import { game } from './game.js';

const ALL = SECTIONS.flatMap((s) => s.algs.map((a) => ({ ...a, kind: s.kind })));
const caseOf = (alg) => new Cube().apply(invertAlg(alg)).toString();

export class LearnTab {
  constructor(el, { getSolves, practise }) {
    this.el = el;
    this.getSolves = getSolves;
    el.innerHTML = `
      <div class="learn-layout">
        <div class="learn-main">
          <div class="page-head"><h1>Learn</h1><p>Your path to faster solves, and the algorithms that get you there.</p></div>
          <div class="path card" id="roadmap"></div>
          <div id="sections"></div>
        </div>
        <div class="card demo">
          <h3 id="demo-title">Watch an algorithm</h3>
          <div class="stage" id="demo-stage"></div>
          <div class="controls" style="display:flex;gap:6px;margin-top:10px">
            <button class="btn small" id="demo-play" disabled>Play</button>
            <button class="btn small" id="demo-reset" disabled>Reset</button>
          </div>
          <code id="demo-alg" class="muted">Pick a case to watch it.</code>
          <button class="btn primary" id="demo-practise" disabled>Practise on my cube</button>
        </div>
      </div>`;
    this.$ = (id) => el.querySelector('#' + id);
    this.view = new CubeView(this.$('demo-stage'), { scheme: LL_SCHEME, speed: 260 });
    this.$('demo-play').onclick = () => this.play();
    this.$('demo-reset').onclick = () => this.pick(this.current);
    this.$('demo-practise').onclick = () => { clearTimeout(this.timer); practise(this.current.id); };
    el.addEventListener('click', (e) => {
      const card = e.target.closest('[data-alg]');
      if (!card) return;
      if (e.target.closest('[data-learned]')) { learned.toggle(card.dataset.alg); this.render(); game.check(); }
      else { this.pick(ALL.find((a) => a.id === card.dataset.alg)); this.render(); this.play(); }
    });
    this.$('roadmap').addEventListener('click', (e) => {
      const b = e.target.closest('[data-goal]');
      if (b) { this.goal = +b.dataset.goal; this.render(); }
    });
  }

  render() {
    const ao12 = average(fullSolves(this.getSolves()), 12);
    const goals = [120000, 90000, 60000, 30000];
    const here = ao12 == null ? 0 : Math.max(0, goals.findIndex((g) => ao12 >= g));
    const open = this.goal ?? here;
    this.$('roadmap').innerHTML = `
      <div class="path-steps">${ROADMAP.map((r, i) => `
        <button type="button" data-goal="${i}" class="${i < here ? 'done' : ''} ${i === here ? 'here' : ''} ${i === open ? 'open' : ''}">
          <i>${i < here ? '✓' : i + 1}</i><b>${r.goal}</b><small>${i < here ? 'Done' : i === here ? 'Your goal now' : 'Later'}</small>
        </button>`).join('')}
      </div>
      <ul class="path-tips">${ROADMAP[open].items.map((t) => `<li>${t}</li>`).join('')}</ul>`;

    const done = learned.all();
    this.$('sections').innerHTML = SECTIONS.map((s) => {
      const [title, sub] = s.title.split(' · ');
      const n = s.algs.filter((a) => done.has(a.id)).length;
      return `
      <div class="alg-section">
        <div class="alg-head">
          <h3>${title}${sub ? `<small>${sub[0].toUpperCase() + sub.slice(1)}</small>` : ''}</h3>
          <div class="xp-bar small"><i style="width:${(n / s.algs.length) * 100}%"></i></div>
          <span>${n} / ${s.algs.length}</span>
        </div>
        <div class="alg-grid">${s.algs.map((a) => `
          <div class="card alg ${done.has(a.id) ? 'learned' : ''} ${this.current?.id === a.id ? 'on' : ''}" data-alg="${a.id}" role="button" tabindex="0">
            ${llSvg(caseOf(a.alg), s.kind)}
            <div class="alg-text">
              <b>${a.name}</b>
              <code>${a.alg}</code>
              ${a.note ? `<span class="note">${a.note}</span>` : ''}
            </div>
            <button type="button" class="tick" data-learned aria-pressed="${done.has(a.id)}" title="${done.has(a.id) ? 'Learned' : 'Mark as learned'}" aria-label="${done.has(a.id) ? 'Learned' : 'Mark as learned'}">✓</button>
          </div>`).join('')}
        </div>
      </div>`;
    }).join('');
  }

  pick(a) {
    clearTimeout(this.timer);
    this.current = a;
    this.step = 0;
    this.moves = parseAlg(a.alg);
    this.model = new Cube(caseOf(a.alg));
    this.view.setState(this.model.toString());
    this.$('demo-title').textContent = a.name;
    this.$('demo-play').disabled = this.$('demo-reset').disabled = this.$('demo-practise').disabled = false;
    this.renderAlg();
  }

  renderAlg() {
    this.$('demo-alg').className = '';
    this.$('demo-alg').innerHTML = this.moves.map((m, i) => `<span class="${i === this.step - 1 ? 'on' : ''}">${formatMove(m)}</span>`).join(' ');
  }

  play() {
    clearTimeout(this.timer);
    if (this.step >= this.moves.length) this.pick(this.current);
    const next = () => {
      if (this.step >= this.moves.length) return;
      const m = this.moves[this.step++];
      this.model.turn(m.base, m.amount);
      this.view.turn(m.base, m.amount, this.model.toString());
      this.renderAlg();
      this.timer = setTimeout(next, 420);
    };
    this.timer = setTimeout(next, 400);
  }
}
