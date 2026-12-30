// The practice ladder on screen: one case on the real cube, step by step from
// watching to doing it from the picture alone. It belongs to Learn, so nothing
// here is timed. The logic is in ladder.js; the frame (cube, move bar, side
// panel) is the one the drills use.
import { DrillView } from './drills.js';
import { Cube, invertAlg, parseAlg, formatMove } from './cube.js';
import { simplify } from './scramble.js';
import { keyOf } from './choice.js';
import { scrambleTo } from './solver.js';
import { caseHelp } from './caseHelp.js';
import { casePicture, chunksHtml } from './caseSheet.js';
import { movesHtml } from './ui.js';
import { ladder } from './store.js';
import { dayOf } from './due.js';
import { AlgPlayer } from './algPlayer.js';
import { Practice, STAGES, holdSay, flipNames } from './ladder.js';

const HELD = 'yellow on top, green facing you';
const stageOf = (id) => STAGES.find((s) => s.id === id);
const turns = (alg) => parseAlg(alg).length;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// A turn of the whole cube is part of some algorithms. The cube cannot report it, so it is said in words.
const TILT = {
  x: 'Tilt the whole cube away from you, so the front becomes the top.',
  "x'": 'Tilt the whole cube back towards you.',
};
/** The whole-cube turn to make before the next move of a guide, in words; '' if there is none. */
export function tiltWords(g) {
  const turn = simplify(parseAlg(g.wholeCube())).map(formatMove).join(' ');
  return turn ? TILT[turn] ?? `Turn the whole cube like the picture (${turn}).` : '';
}

/** Clean runs in a row as dots. */
export const pipsHtml = (n, of) => `<span class="pips" aria-label="${n} of ${of}">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

export class LadderView extends DrillView {
  /** `back()` returns to the Learn page; `time(case)` opens the case in Case training. */
  constructor(el, { back, time, ...opts }) {
    super(el, { ...opts, title: '', subtitle: '', timed: false });
    this.time = time;
    this.back = back;
    el.classList.add('ladder');
    this.view.say = flipNames; // the demo turns the cube in its own names: show them as held
    this.player = new AlgPlayer(this.view, {
      onChange: () => { if (this.active) this.render(); },
      onEnd: () => { this.p.watched(); this.render(); },
    });
    const title = el.querySelector('.view-title');
    title.innerHTML = '<button type="button" class="btn quiet ladder-back">‹ Back to Learn</button><b data-id="name"></b><span>Practice on your cube. Nothing is timed.</span>';
    title.querySelector('button').onclick = back;
  }

  /** Start (or carry on) the ladder of one case. `opts` go to the Practice (the daily session sets some). */
  open(c, opts = {}) {
    this.case = c;
    this.help = caseHelp(c);
    this.p = new Practice(c, this.help, { progress: ladder.get(keyOf(c)), onSave: (progress) => ladder.set(keyOf(c), progress), today: dayOf, ...opts });
    this.$('name').textContent = this.heading(c);
    this.go(this.p.stage);
  }

  // What the daily session (dailyView.js) changes about the screen.
  heading(c) { return c.name; }
  baseButtons() { return [['restart', 'Start this step again']]; }
  handsButtons() { return [['more', 'Keep practising'], ['time', 'Time it in Training', 'main']]; }
  handsNote() { return 'It stays marked on the Learn page. Come back to it now and then to keep it.'; }
  offersTiming() { return true; }
  /** A run is finished and the practice waits to be told what follows (`once`). */
  ran() {}

  show() {
    this.active = true;
    // Turned somewhere else in the meantime: what was being practised is not on the cube any more.
    if (this.p.stage !== 'watch' && this.p.phase !== 'idle' && this.isConnected() && this.seen !== this.getCube().toString()) this.resync();
    this.render();
    this.pokeClock();
  }

  hide() {
    this.active = false;
    this.player.pause();
  }

  go(stage) {
    this.player.stop();
    this.p.choose(stage);
    if (stage === 'watch') {
      // The demo cube is the real one's twin: white is its top, shown turned over, so the moves go in its own names.
      this.player.load(flipNames(this.case.alg), this.help.chunks, new Cube().apply(`z2 ${invertAlg(this.case.alg)} z2`).toString());
    } else if (this.isConnected()) this.begin();
    this.render();
  }

  /** Get the case onto the real cube, from whatever state it is in. */
  begin() {
    this.seen = this.getCube().toString();
    this.view.setState(this.seen);
    this.p.prepare(this.seen, performance.now());
    this.askSolver();
  }

  /** Where the short setup does not apply, the solver works out the way to the case. */
  askSolver() {
    const p = this.p, { from, target, targets } = p;
    if (p.phase !== 'preparing' || this.asked === target) return;
    this.asked = target;
    Promise.all(targets.map((to) => scrambleTo(from, to))).then((setups) => {
      if (this.p !== p || p.phase !== 'preparing' || p.target !== target) return;
      this.asked = null;
      p.solved(setups, this.getCube().toString(), performance.now());
      this.askSolver();
      this.render();
    });
  }

  /** The cube changed outside this view (sync, "My cube is solved"): set the case up again. */
  resync() {
    if (!this.p || this.p.stage === 'watch') return;
    this.p.trace = null; // the turns made so far no longer lead back
    if (this.isConnected()) this.begin();
    this.render();
  }

  onMove(e) {
    if (!this.p || this.p.stage === 'watch') return; // the screen shows the demo, not the cube
    super.onMove(e);
  }

  flashMoves() { return false; } // the cube's own face names would only confuse here

  handle(face, amount) {
    this.seen = this.getCube().toString();
    if (this.p.phase === 'idle') return;
    this.p.move(face, amount, this.seen, performance.now());
    if (this.p.phase === 'done') this.ran();
    this.askSolver();
  }

  running() { return false; }
  tick() { if (this.p?.tick(performance.now())) this.render(); }

  action(act) {
    const p = this.p, player = this.player;
    if (act === 'rewind') player.rewind();
    else if (act === 'part') player.play(false);
    else if (act === 'play') player.playing ? player.pause() : player.play();
    else if (act === 'cube') return this.go('follow');
    else if (act === 'restart' || act === 'more') return this.go(p.stage);
    else if (act === 'hint') p.hint();
    else if (act === 'time') return this.time(this.case);
    this.render();
  }

  sideClick(e) {
    const stage = e.target.closest('[data-stage]')?.dataset.stage;
    if (stage) this.go(stage);
  }

  /** What the last run brought, in a few words. */
  lastLine() {
    const p = this.p, last = p.last;
    if (!last) return '';
    if (last.parts) return 'Every part done. Now all of it in one go.';
    if (last.next) return `${stageOf(last.stage).name} done. Next: ${stageOf(last.next).name.toLowerCase()}.`;
    if (!(last.stage in { names: 1, picture: 1 })) return 'Done. Once more.';
    const [n, of] = p.count(last.stage);
    return last.clean ? `Clean. ${p.inHands && last.stage === 'picture' ? 'Still in your hands.' : `${n} of ${of}.`}` : 'That one had help, so the count starts again.';
  }

  render() {
    const p = this.p;
    if (!p || !this.active) return;
    const c = this.case, h = this.help, g = p.guide, stage = stageOf(p.stage);
    const fixWords = 'That was a different turn. Turn it back, then carry on.';
    let label = stage.name, status = '', body = '', fix = '', arrow = null, basis = 'yellow-top', buttons = this.baseButtons();
    // A review of the daily session: the case is not named or pictured until help is needed.
    const blind = p.blind, name = blind ? 'the next case' : c.name;
    const unseen = (head, text) => `<div class="hold-check"><div class="unseen" aria-hidden="true">?</div><div><b>${head}</b><p>${text}</p></div></div>`;
    const bodyClass = ['moves'];

    if (p.stage === 'watch') {
      const pl = this.player, i = h.chunks.findIndex((ch, k) => pl.at <= pl.ends[k]), part = pl.at ? i : -1;
      label = part < 0 ? `Watch · ${h.chunks.length} parts` : `Watch · part ${part + 1} of ${h.chunks.length} · ${h.chunks[part].name}`;
      status = pl.playing ? 'Watch what the pieces do. It rests after each part.'
        : pl.ended ? 'That is all of it. Watch it again, or pick up your cube.'
          : pl.at ? `That was part ${part + 1}. Next part plays one more, Play runs to the end.`
            : 'Press Play. It rests after each part, and you can pause it.';
      body = chunksHtml(h.chunks, pl.at);
      bodyClass.push('chunks');
      buttons = [['rewind', 'Start again'], ['part', 'Next part'], ['play', pl.playing ? 'Pause' : 'Play'], ['cube', 'Now on my cube', 'main']];
    } else if (!this.isConnected()) {
      status = 'Connect your cube to carry on. The button is at the bottom left.';
      buttons = [];
    } else if (p.phase === 'idle') {
      return this.begin(), this.render();
    } else if (p.phase === 'preparing') {
      label = `Getting ${name} ready…`;
      status = [this.lastLine(), 'One moment.'].filter(Boolean).join(' ');
    } else if (p.phase === 'setup') {
      const n = turns(p.setup);
      label = `Get ${name} onto your cube · ${HELD}`;
      status = g.stack.length ? fixWords : [this.lastLine(),
        p.undo ? `Back to the start: ${plural(n, 'turn')}.` : p.last && p.short ? `Bring the case back: ${p.again ? 'the same algorithm once more' : 'the algorithm backwards'}${!p.spin ? '' : n > turns(c.alg) ? ', then the top' : ', with another turn of the top at the end'}. ${plural(n, 'turn')}.`
          : `Follow the arrows: ${plural(n, 'turn')} put ${blind ? name : 'the case'} on your cube.`].filter(Boolean).join(' ');
      body = movesHtml(g, p.setup);
      fix = g.fixes().join(' ');
      arrow = g.hint();
      basis = g.basis();
    } else if (p.phase === 'hold') {
      const stray = p.strays.fixes(), told = p.holdHelp();
      label = p.shown ? `Hold it · ${c.name}` : 'Which case is it?';
      status = stray.length ? 'The top is not in place yet. Turn that back first.' : (blind && this.lastLine()) || `Keep ${HELD}. Only the top layer turns now.`;
      body = p.shown ? `<div class="hold-check">${casePicture(c, h)}<div><b>Hold it like the picture</b>${p.stage === 'picture' && !told ? '' : `<p>${h.hold}</p>`}
        <p class="turn">${told ? holdSay(p.turn) : 'Turn the top until it sits like the picture.'}</p></div></div>`
        : unseen('Look at the top of your cube', 'Find the case. Then turn the top until you hold it the way its algorithm starts.');
      bodyClass.push('plain');
      fix = flipNames(stray.join(' '));
      arrow = stray[0] ?? (told ? flipNames(p.turn) : null);
      if (!told) buttons.push(['hint', p.shown ? 'Hint' : 'Show me']);
    } else if (p.phase === 'hands') {
      label = `${c.name} is in your hands`;
      status = 'Five clean runs in a row, from the picture alone. Well done.';
      body = `<div class="hold-check">${casePicture(c, h)}<div><b>In the hands</b>${pipsHtml(5, 5)}<p>${this.handsNote()}</p></div></div>`;
      bodyClass.push('plain');
      buttons = this.handsButtons();
    } else { // run
      const help = p.help(), fixing = g.stack.length > 0, at = g.index + 1;
      // A tilt of the whole cube is said wherever the moves are shown or named; from the picture alone it is part of what is remembered.
      const tilt = tiltWords(g), lead = tilt && (help.arrows || p.stage === 'names') ? `${tilt} ` : '';
      const good = `${p.ticked ? 'Good hold. ' : ''}${lead}`;
      if (p.inParts()) {
        const seg = p.seg(), ch = h.chunks[seg.part], done = g.index - seg.from;
        const start = h.chunks.slice(0, seg.part).reduce((n, x) => n + turns(x.moves), 0);
        label = `Part ${seg.part + 1} of ${h.chunks.length} · ${ch.name}${seg.rounds > 1 ? ` · round ${seg.round} of ${seg.rounds}` : ''}`;
        status = fixing ? fixWords : good + (seg.back ? 'Now take it back, last turn first.'
          : seg.rounds === 1 ? (seg.count === 1 ? 'One turn. Then on to the next part.' : 'You know this part already. Once is enough.')
            : seg.round === 1 ? 'Do this part.' : seg.round < seg.rounds ? 'And again.' : 'Once more, then on to the next part.');
        // Going back, the lit move walks backwards through the part.
        body = `<div class="chunks">${chunksHtml(h.chunks, start + (seg.back ? seg.count - done : done + 1))}</div>
          ${seg.back ? `<div class="moves small back">${movesHtml({ hint: true, index: done, stack: g.stack, remaining: () => g.remaining() }, seg.moves)}</div>` : ''}`;
        bodyClass.push('plain');
      } else if (!p.shown) {
        label = 'From memory';
        status = (p.ticked && this.lastLine()) || 'From memory now. Stuck? Wait a moment, or press Hint.';
        body = unseen(p.ticked ? 'This hold is right' : 'Your cube is the picture', 'Do the algorithm of the case you see. Slow is fine.');
        bodyClass.push('plain');
      } else if (p.stage === 'picture') {
        const [n, of] = p.count();
        label = blind ? `${c.name} · from the picture` : p.inHands ? 'From the picture · in your hands' : `From the picture · ${n} of ${of} clean runs`;
        status = fixing ? fixWords : help.arrows ? `${lead}Here is this part. It hides again when the part is done.`
          : `${good}Nothing but the picture now. Stuck? Wait a moment, or press Hint.`;
        body = `<div class="hold-check">${casePicture(c, h)}<div>${blind ? `<b>${c.name}</b>` : pipsHtml(n, of)}
          <div class="chunks">${chunksHtml(h.chunks, at, { only: (i) => i === help.letters })}</div></div></div>`;
        bodyClass.push('plain');
      } else if (p.stage === 'names') {
        const [n, of] = p.count();
        label = `Names only · ${n} of ${of} clean runs`;
        status = fixing ? fixWords : help.arrows ? `${lead}Here are the letters of this part. They hide again when the part is done.`
          : `${good}The letters are hidden. Go by the names of the parts.`;
        body = chunksHtml(h.chunks, at, { letters: (i) => i === help.letters });
        bodyClass.push('chunks');
      } else {
        label = `${p.stage === 'parts' ? 'All of it in one go' : 'Follow'} · ${c.name}`;
        status = fixing ? fixWords : `${good}Follow the arrows, part by part. Slow is fine.`;
        body = chunksHtml(h.chunks, at);
        bodyClass.push('chunks');
      }
      fix = g.fixes().join(' ');
      arrow = help.arrows || fixing ? g.hint() : null;
      basis = g.basis();
      if (p.fading() && !help.arrows) buttons.push(['hint', 'Hint']);
    }
    if (p.inHands && p.phase !== 'hands' && p.stage !== 'watch' && this.offersTiming()) buttons.push(['time', 'Time it in Training']);

    this.$('label').textContent = label;
    this.setStatus(status);
    const moves = this.$('moves');
    moves.className = bodyClass.join(' ');
    if (moves.innerHTML !== body) moves.innerHTML = body;
    this.$('fixes').className = 'fixes soft';
    this.$('fixes').textContent = fix ? `Turn it back: ${fix}` : '';
    this.view.setHint(arrow || null);
    this.view.orient(basis);
    this.buttons(buttons);

    const side = this.side();
    if (this.sideHtml !== side) this.$('side').innerHTML = this.sideHtml = side;
  }

  /** The panel on the right: the case, and the five steps. */
  side() {
    const p = this.p, c = this.case, h = this.help;
    const at = STAGES.findIndex((s) => s.id === p.stage);
    const rung = (s, i) => {
      const done = p.met(s.id), counted = s.id === 'names' || s.id === 'picture', [n, of] = counted ? p.count(s.id) : [];
      const note = s.id === 'picture' && p.inHands ? 'In the hands' : counted && !done && n ? `${n} of ${of} clean runs` : s.about;
      return `<li><button type="button" data-stage="${s.id}" class="${done ? 'done' : ''} ${i === at ? 'here' : ''}">
        <i>${done ? '✓' : i + 1}</i><span><b>${s.name}</b><small>${note}</small></span></button></li>`;
    };
    return `
      <div class="card ladder-case">${casePicture(c, h)}
        ${p.stage === 'picture' && !p.holdShown && p.phase !== 'hands' ? '<p class="rungs-note">From here on, the picture is all you get.</p>' : `<dl><dt>Spot it</dt><dd>${h.spot}</dd><dt>Hold it</dt><dd>${h.hold}</dd></dl>`}</div>
      <div class="card"><h3>Five steps</h3><ol class="rungs">${STAGES.map(rung).join('')}</ol>
        <p class="rungs-note">${p.inHands ? `${c.name} is in your hands.` : 'It moves on by itself. Press a step to go back to it, or to jump ahead.'}</p></div>
      <div class="card tip"><h3>Good to know</h3><p>The app follows every turn, but it cannot see your hands. It takes it that you hold the cube ${HELD}.</p></div>`;
  }
}
