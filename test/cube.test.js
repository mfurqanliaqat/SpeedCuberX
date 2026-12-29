import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Solver from '../src/vendor/cubejs.js';
const { toKociembaFacelets } = createRequire(import.meta.url)('gan-web-bluetooth');
import { Cube, SOLVED, SLOTS, invertAlg, parseAlg, formatMove } from '../src/cube.js';
import { allSets, casesOf } from '../src/methods.js';
import { caseHelp } from '../src/caseHelp.js';
import { SECTIONS, TRIGGERS } from '../src/algs.js';
import { trainingScramble } from '../src/training.js';
import { bestWhiteCross } from '../src/cross.js';
import { AlgGuide } from '../src/guide.js';
import { caseTarget, stepDone, recognise } from '../src/algCase.js';
import { randomScramble, ScrambleTracker, simplify } from '../src/scramble.js';
import { spokenMove, parseMove, MoveVoice } from '../src/speech.js';
import { hold, frame, frontsFor, held, cubeNames, restView, solveView, validHold } from '../src/hold.js';

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n    ', e.message); }
};

test('sexy move has order 6', () => {
  assert.equal(new Cube().apply("R U R' U' ".repeat(6)).toString(), SOLVED);
});

test('facelet order matches GAN library (F R example)', () => {
  const lib = toKociembaFacelets([0, 5, 2, 1, 7, 4, 6, 3], [1, 2, 0, 2, 1, 1, 0, 2],
    [1, 9, 2, 3, 11, 8, 6, 7, 4, 5, 10, 0], [1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0]);
  assert.equal(new Cube().apply('F R').toString(), lib);
});

test('every face move has order 4 and inverse undoes', () => {
  for (const f of 'URFDLBMESxyzurfdlb') {
    assert.equal(new Cube().apply(`${f} ${f} ${f} ${f}`).toString(), SOLVED, f);
    assert.equal(new Cube().apply(`${f} ${f}'`).toString(), SOLVED, f);
  }
});

test('wide move = face + slice', () => {
  assert.equal(new Cube().apply('r').toString(), new Cube().apply("R M'").toString());
  assert.equal(new Cube().apply('x').toString(), new Cube().apply("R M' L'").toString());
});

test('phase detection', () => {
  const c = new Cube().apply("R U R' U'");
  assert.deepEqual(c.phases('D'), { cross: true, layer1: false, f2l: false, oll: false, solved: false });
  const top = new Cube().apply("R U R' U R U2 R'");
  assert.deepEqual(top.phases('D'), { cross: true, layer1: true, f2l: true, oll: false, solved: false });
  const pll = new Cube().apply("R U' R U R U R U' R' U' R2");
  assert.deepEqual(pll.phases('D'), { cross: true, layer1: true, f2l: true, oll: true, solved: false });
  assert.equal(new Cube().apply("F2").findCross(), 'B'); // F2 breaks D, U, R, L crosses
});

for (const section of SECTIONS) {
  for (const a of section.algs) {
    test(`${a.name}: keeps F2L, solves its case`, () => {
      const setup = new Cube().apply(invertAlg(a.alg));
      const p = setup.phases('D');
      assert.ok(p.f2l, 'setup breaks F2L');
      if (section.kind === 'pll') assert.ok(p.oll && !p.solved, 'not a PLL case');
      else assert.ok(!p.oll, 'not an OLL case');
      assert.equal(setup.apply(a.alg).toString(), SOLVED);
    });
  }
}

test('finger-trick drills return to the start after their reps', () => {
  for (const t of TRIGGERS) assert.equal(new Cube().apply(`${t.alg} `.repeat(t.reps)).toString(), SOLVED, t.name);
});

test('algorithm-trainer case states: GAN orientation, white bottom', () => {
  for (const section of SECTIONS) for (const a of section.algs) {
    const c = new Cube().apply(`z2 ${invertAlg(a.alg)} U z2`); // yellow on top while setting up
    const p = c.phases('U'); // white (GAN U) is the bottom
    assert.ok(p.f2l, a.name);
    assert.ok(section.kind === 'pll' ? p.oll && !p.solved : !p.oll, a.name);
    assert.equal(c.clone().apply(`z2 U' ${a.alg} z2`).toString(), SOLVED, a.name);
  }
});

test('random scramble has no repeated face', () => {
  for (let i = 0; i < 200; i++) {
    const s = randomScramble().split(' ');
    assert.equal(s.length, 20);
    for (let j = 1; j < s.length; j++) assert.notEqual(s[j][0], s[j - 1][0]);
  }
});

test('scramble tracker: follows moves, accepts R2 either way, handles mistakes', () => {
  const t = new ScrambleTracker("R2 U F'");
  t.push('R', 3); t.push('R', 3);
  assert.equal(t.index, 1);
  t.push('L', 1); // mistake
  assert.deepEqual(t.fixes(), ["L'"]);
  assert.equal(t.mistakes, 1);
  t.push('L', 3);
  assert.deepEqual(t.fixes(), []);
  t.push('U', 1);
  t.push('F', 1); // wrong direction: now need F2
  assert.equal(t.remaining(), 'F2');
  assert.equal(t.mistakes, 2);
  t.push('F', 1); t.push('F', 1);
  assert.ok(t.done());
});

test('trace back and solver both return to the start', () => {
  Solver.initSolver();
  const hist = "R U R' F2 D L' B U2 R R' L".split(' ');
  const rel = new Cube().apply(hist.join(' '));
  const back = simplify(parseAlg(hist.join(' ')).reverse().map((m) => ({ base: m.base, amount: 4 - m.amount })));
  assert.equal(rel.clone().apply(back.map(formatMove).join(' ')).toString(), SOLVED);
  const short = Solver.fromString(rel.toString()).solve();
  assert.ok(short.split(' ').length <= 22);
  assert.equal(rel.clone().apply(short).toString(), SOLVED);
});

test('training scrambles reach the right practice state from any cube', () => {
  Solver.initSolver();
  for (const mode of ['f2l', 'oll', 'pll']) {
    for (let k = 0; k < 5; k++) {
      const from = new Cube().apply(randomScramble()).toString();
      const { scramble, target } = trainingScramble(Solver, mode, from);
      assert.equal(new Cube(from).apply(scramble).toString(), target, mode);
      const p = new Cube(target).phases('U');
      if (mode === 'f2l') assert.ok(p.cross && !p.f2l, 'f2l: cross only');
      if (mode === 'oll') assert.ok(p.f2l && !p.oll, 'oll: F2L done, LL not oriented');
      if (mode === 'pll') assert.ok(p.oll && !p.solved, 'pll: oriented, not solved');
    }
  }
});

test('best white cross: solves the cross and is never beaten by a shorter search', () => {
  assert.equal(bestWhiteCross(SOLVED), '');
  assert.equal(bestWhiteCross(new Cube().apply('F').toString()), "F'");
  for (let k = 0; k < 30; k++) {
    const st = new Cube().apply(randomScramble()).toString();
    const sol = bestWhiteCross(st);
    const n = sol.split(' ').filter(Boolean).length;
    assert.ok(n <= 8, 'at most 8 moves');
    assert.ok(new Cube(st).apply(sol).phases('U').cross, 'white cross solved');
  }
  // Known short case: a cross broken by a few moves can't need more than that.
  const st = new Cube().apply("R U F' L2").toString();
  assert.ok(bestWhiteCross(st).split(' ').length <= 4);
});

test('wide moves, slices and rotations as the face turns a cube reports', () => {
  const same = (a, b) => assert.equal(new Cube().apply(a).toString(), new Cube().apply(b).toString(), `${a} = ${b}`);
  same('r', 'L x'); same('l', "R x'"); same('u', 'D y'); same('d', "U y'"); same('f', 'B z'); same('b', "F z'");
  same('M', "R L' x'"); same('E', "U D' y'"); same('S', "F' B z");
});

/** The same cube turned so its U and F centres are back home. */
function home(cube) {
  for (const a of ['', 'x', 'x2', "x'", 'z', "z'"]) for (const b of ['', 'y', 'y2', "y'"]) {
    const c = cube.clone().apply(`${a} ${b}`);
    if (c.center('U') === 'U' && c.center('F') === 'F') return c.toString();
  }
}

test('algorithm guide: the reported face turns perform every written algorithm', () => {
  const quarters = (a) => (a === 2 ? [1, 1] : a ? [a] : []);
  for (const { kind, algs } of SECTIONS) for (const a of algs) {
    for (const order of ['forward', 'reverse', 'interleaved']) {
      // The case as the cube reports it: centres fixed, white on U, held yellow up.
      const cube = new Cube().apply(`z2 ${invertAlg(a.alg)} z2`);
      assert.equal(cube.center('U') + cube.center('F'), 'UF', `${a.name}: no net rotation`);
      const g = new AlgGuide(a.alg);
      let guard = 0;
      while (!g.done() && guard++ < 50) {
        const shown = cube.clone().apply(g.hint()); // what the arrows on the 3D cube ask for
        const step = g.steps[g.index];
        let turns = Object.entries(step.owed).flatMap(([f, n]) => quarters(n).map((q) => [f, q]));
        if (order === 'reverse') turns.reverse();
        if (order === 'interleaved' && turns.length === 4) turns = [turns[0], turns[2], turns[1], turns[3]];
        for (const [f, q] of turns) { cube.turn(f, q); g.push(f, q); }
        assert.equal(home(shown), cube.toString(), `${a.name}: arrows for ${step.label} match the reported turns`);
      }
      assert.ok(g.done(), `${a.name}: finished`);
      assert.equal(g.mistakes, 0, `${a.name}: no turn counted as wrong (${order})`);
      assert.equal(cube.toString(), SOLVED, `${a.name}: reported turns solve the case`);
      assert.ok(kind === 'pll' ? cube.phases('U').solved : cube.phases('U').oll);
    }
  }
});

test('algorithm guide: hold, wrong turns and half-done moves', () => {
  const g = new AlgGuide("x R' U R' D2 R U' R' D2 R2 x'"); // Aa: starts by tilting the cube
  assert.equal(g.index, 1);
  assert.equal(g.wholeCube(), 'x');
  assert.deepEqual(new AlgGuide("R U R'").basis(), { R: 'L', U: 'D', F: 'F' }); // z2
  const s = new AlgGuide("R U2 R'"); // held yellow up, the cube's L face is on the right
  assert.equal(s.hint(), 'L');
  s.push('F', 1);
  assert.deepEqual(s.fixes(), ["F'"]);
  assert.equal(s.hint(), "F'");
  s.push('F', 3);
  s.push('L', 1);
  s.push('D', 1);
  assert.equal(s.remaining(), 'U');
  assert.equal(s.hint(), 'D');
  const w = new AlgGuide("r U R' U' r' F R F'"); // T: r is reported as the left face (the cube's R)
  assert.equal(w.hint(), 'l');
  w.push('R', 1);
  assert.equal(w.index, 1);
  assert.equal(new AlgGuide('M2 U M2 U2 M2 U M2').hint(), 'M2');
  // Undoing the move just made goes back a step instead of asking for an undo.
  const b = new AlgGuide("R U R' U R U2 R'"); // Sune; held yellow up: R is the cube's L, U its D
  b.push('L', 1); b.push('D', 1);
  assert.equal(b.index, 2);
  b.push('D', 3);
  assert.deepEqual([b.index, b.stack.length, b.mistakes, b.remaining()], [1, 0, 0, 'U']);
  b.push('L', 3);
  assert.deepEqual([b.index, b.stack.length, b.mistakes, b.remaining()], [0, 0, 0, 'R']);
  b.push('L', 1); b.push('D', 1);
  b.push('D', 1); // the same way again is a wrong turn, not an undo
  assert.deepEqual([b.index, b.stack.length, b.mistakes], [2, 1, 1]);
  const m = new AlgGuide('M2 U M2 U2 M2 U M2'); // a slice is two faces: take one back, then the other
  for (const f of Object.keys(m.steps[0].owed)) { m.push(f, 1); m.push(f, 1); }
  assert.equal(m.index, 1);
  const [f1, f2] = Object.keys(m.steps[0].owed);
  m.push(f1, 1);
  assert.deepEqual([m.index, m.stack.length], [0, 0]);
  m.push(f2, 3); m.push(f1, 1); m.push(f2, 3);
  assert.deepEqual([m.index, m.mistakes, m.remaining()], [0, 0, 'M2']);
});

test('algorithm cases finish their own step and leave the later ones undone', () => {
  SECTIONS.forEach((sec, step) => {
    for (const a of sec.algs) {
      for (let n = 0; n < 40; n++) {
        const auf = n % 4, start = new Cube(caseTarget(step, a.alg, auf));
        assert.equal(start.center('U'), 'U', `${a.name}: white stays the cube's U face`);
        assert.ok(start.phases('U').f2l, `${a.name}: first two layers stay solved`);
        assert.ok(!stepDone(start, step), `${a.name}: the case is not already done`);
        // Yellow on top: undo the U turns, then the algorithm.
        const end = start.clone().apply(`z2 ${"U' ".repeat(auf)}${a.alg} z2`);
        assert.ok(stepDone(end, step), `${a.name}: the algorithm finishes its step`);
        if (step < 3) assert.ok(!end.isSolved(), `${a.name}: the later steps are left to do`);
        // A guided run (no U turn first) ends on the same state.
        if (!auf) {
          const g = new AlgGuide(a.alg), cube = start.clone();
          const feed = (face, amount) => { g.push(face, amount); cube.turn(face, amount); };
          while (!g.done()) {
            const st = g.steps[g.index];
            for (const [f, owed] of Object.entries({ ...st.owed })) {
              if (owed === 3) feed(f, 3);
              else for (let k = 0; k < owed; k++) feed(f, 1);
            }
          }
          assert.equal(g.mistakes, 0);
          assert.ok(stepDone(cube, step), `${a.name}: the guided turns finish the step`);
        }
      }
    }
  });
});

test('recognise: finds the case on the cube and the turns that finish its step', () => {
  const run = (cube, moves) => cube.clone().apply(`z2 ${moves} z2`);
  const doneUpToU = (cube, step) => ['', 'U', 'U2', "U'"].some((u) => stepDone(run(cube, u), step));
  SECTIONS.forEach((sec, step) => {
    for (const a of sec.algs) {
      for (let n = 0; n < 24; n++) {
        const start = new Cube(caseTarget(step, a.alg, n % 4)), found = recognise(start.toString());
        assert.equal(found.step, step, `${a.name}: step`);
        assert.ok(!found.more, `${a.name}: one algorithm is enough`);
        const end = run(start, found.moves);
        assert.ok(doneUpToU(end, step), `${a.name}: ${found.moves} finishes the step`);
        if (step === 3) assert.ok(end.isSolved(), `${a.name}: ${found.moves} solves the cube`);
        if (step < 2) assert.equal(found.alg.id, a.id, `${a.name}: named correctly`);
      }
    }
  });
  // The other corner cycle (Ab) is the A perm from another side.
  const aa = SECTIONS[2].algs[0].alg, ab = new Cube().apply(`z2 ${aa} z2`);
  const other = recognise(ab.toString());
  assert.ok(other.alg.id === 'pll-a' && !other.more, 'Ab is recognised as the A perm');
  assert.ok(doneUpToU(run(ab, other.moves), 2), `Ab: ${other.moves} puts the corners in place`);
  assert.equal(recognise(SOLVED).error, 'solved');
  assert.equal(recognise(new Cube().apply('R').toString()).error, 'f2l');
  assert.equal(recognise(new Cube().apply('D').toString()).error, 'turn'); // yellow layer turned
});

test('hold: any top and front is a real way to hold the cube', () => {
  // Every whole-cube turn, as position → cube face (centre "colours" are the face names).
  const turns = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap((a) => ['', 'y', 'y2', "y'"].map((b) => `${a} ${b}`.trim()));
  const real = new Set(turns.map((t) => {
    const c = new Cube().apply(t);
    return JSON.stringify(Object.fromEntries(['U', 'D', 'F', 'B', 'R', 'L'].map((p) => [p, c.center(p)])));
  }));
  assert.equal(real.size, 24);
  const picked = new Set();
  for (const top of ['U', 'D', 'F', 'B', 'R', 'L']) {
    assert.equal(frontsFor(top).length, 4);
    for (const front of frontsFor(top)) {
      const at = frame(top, front);
      assert.ok(real.has(JSON.stringify(at)), `${top} on top, ${front} in front is a turn of the cube, not a mirror image`);
      picked.add(JSON.stringify(at));
      Object.assign(hold, { top, front });
      assert.equal(cubeNames(held("R U R' U' F2 D L B'")), "R U R' U' F2 D L B'", 'renaming goes both ways');
    }
  }
  assert.equal(picked.size, 24);
  // Yellow on top, green in front is the cube turned over sideways (z2).
  Object.assign(hold, { top: 'D', front: 'F', flip: false });
  assert.equal(held("U R F' L2 D B"), "D L F' R2 U B");
  assert.deepEqual(restView(), { R: 'L', U: 'D', F: 'F' });
  assert.deepEqual(solveView(), restView());
  // White on top, turned over for solving: yellow on top, green still in front.
  Object.assign(hold, { top: 'U', front: 'F', flip: true });
  assert.equal(held("U R F'"), "U R F'");
  assert.deepEqual(restView(), { R: 'R', U: 'U', F: 'F' });
  assert.deepEqual(solveView(), { R: 'L', U: 'D', F: 'F' });
  assert.deepEqual(validHold('R', 'L'), { top: 'R', front: 'F' });
  assert.deepEqual(validHold('F', 'F'), { top: 'F', front: 'U' });
  assert.deepEqual(validHold(undefined, undefined), { top: 'U', front: 'F' });
});

test('every case of every set: set up, done by its algorithm, and by the guided turns', () => {
  for (const set of allSets()) for (const a of casesOf(set)) {
    for (let auf = 0; auf < 4; auf++) {
      const start = new Cube(caseTarget(a.goal, a.alg, auf));
      assert.equal(start.center('U'), 'U', `${a.id}: white stays the cube's U face`);
      assert.ok(!stepDone(start, a.goal), `${a.id}: the case is not already done`);
      if (a.goal === 'f2l') assert.ok(start.phases('U').cross, `${a.id}: the cross stays solved`);
      else assert.ok(start.phases('U').f2l, `${a.id}: first two layers stay solved`);
      assert.ok(stepDone(start.clone().apply(`z2 ${"U' ".repeat(auf)}${a.alg} z2`), a.goal), `${a.id}: the algorithm reaches its goal`);
      if (auf) continue;
      const g = new AlgGuide(a.alg), cube = start.clone();
      const feed = (face, amount) => { g.push(face, amount); cube.turn(face, amount); };
      while (!g.done()) {
        const st = g.steps[g.index];
        for (const [f, owed] of Object.entries({ ...st.owed })) {
          if (owed === 3) feed(f, 3);
          else for (let k = 0; k < owed; k++) feed(f, 1);
        }
      }
      assert.equal(g.mistakes, 0, a.id);
      assert.ok(stepDone(cube, a.goal), `${a.id}: the guided turns reach the goal`);
    }
  }
});

test('recognise: with the full sets picked, finds full OLL and PLL cases', () => {
  const full = allSets().filter((x) => x.level === 'full' && x.kind !== 'f2l').flatMap(casesOf);
  for (const a of full) for (let auf = 0; auf < 4; auf++) {
    const start = new Cube(caseTarget(a.goal, a.alg, auf)), found = recognise(start.toString(), full);
    assert.ok(!found.error, `${a.id}: ${found.error}`);
    assert.equal(found.goal, a.goal, a.id);
    const end = start.clone().apply(`z2 ${found.moves} z2`);
    assert.ok(['', 'U', 'U2', "U'"].some((u) => stepDone(end.clone().apply(`z2 ${u} z2`), a.goal)), `${a.id}: the moves reach the goal`);
  }
});

// ---- Full CFOP: every algorithm does its job, and each set is complete ----
{
  const dotP = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const all = SLOTS.map((_, i) => i), up = SLOTS[all.find((i) => SLOTS[i].face === 'U')].n;
  const top = all.filter((i) => dotP(SLOTS[i].pos, up) === 1), below = all.filter((i) => !top.includes(i));
  const topFace = all.filter((i) => SLOTS[i].face === 'U'), topSides = top.filter((i) => !topFace.includes(i));
  const fine = (c, slots) => slots.every((i) => c.s[i] === c.center(SLOTS[i].face));
  const U4 = ['', 'U', 'U2', "U'"];
  const caseOf = (pre, alg, post) => new Cube().apply(`${pre} ${invertAlg(alg)} ${post}`);
  const least = (list) => (list.includes(null) ? null : list.sort()[0]);
  // The pieces of the front-right pair, and what a case looks like for each step.
  const byPiece = {};
  all.forEach((i) => { (byPiece[SLOTS[i].pos.join()] ??= []).push(i); });
  const isPair = (colours) => ['DFR', 'FR'].includes(colours.slice().sort().join(''));
  const pair = Object.values(byPiece).filter((p) => isPair(p.map((i) => SOLVED[i])));
  const others = below.filter((i) => !pair.flat().includes(i));
  const look = {
    oll: (alg) => least(U4.map((u) => { const c = caseOf('', alg, u); return fine(c, below) ? top.map((i) => +(c.s[i] === 'U')).join('') : null; })),
    pll: (alg) => least(U4.flatMap((a) => U4.map((b) => { const c = caseOf(a, alg, b); return fine(c, below) && fine(c, topFace) ? topSides.map((i) => c.s[i]).join('') : null; }))),
    f2l: (alg) => least(U4.map((u) => {
      const c = caseOf('', alg, u);
      if (!fine(c, others)) return null;
      return Object.values(byPiece).filter((p) => isPair(p.map((i) => c.s[i]))).map((p) => p.map((i) => i + c.s[i]).join('.')).sort().join('|');
    })),
  };
  const full = Object.fromEntries(allSets().filter((s) => s.level === 'full').map((s) => [s.kind, s]));
  for (const [kind, count] of [['f2l', 41], ['oll', 57], ['pll', 21]]) {
    test(`full ${kind.toUpperCase()}: ${count} different cases, each algorithm solves its own`, () => {
      const seen = new Map(), cases = casesOf(full[kind]);
      for (const a of cases) {
        const sig = look[kind](a.alg);
        assert.ok(sig, `${a.id} breaks pieces it must leave alone`);
        assert.notEqual(sig, look[kind](''), `${a.id} does nothing`);
        assert.ok(!seen.has(sig), `${a.id} is the same case as ${seen.get(sig)}`);
        seen.set(sig, a.id);
      }
      assert.equal(cases.length, count);
      assert.equal(new Set(cases.map((a) => a.id)).size, count, 'ids are unique');
    });
  }
  test('cases shared by a beginner set and a full set are the same case', () => {
    for (const kind of ['oll', 'pll']) {
      const sigs = new Map(casesOf(full[kind]).map((a) => [a.id, look[kind](a.alg)]));
      const short = allSets().find((s) => s.kind === kind && s.level === 'beginner');
      for (const a of casesOf(short)) if (sigs.has(a.id)) assert.equal(look[kind](a.alg), sigs.get(a.id), a.id);
    }
  });
}

test('help card: every case has its texts, and the holding hints match the cube model', () => {
  const all = allSets().flatMap(casesOf);
  for (const c of all) {
    const h = caseHelp(c);
    assert.ok(h.spot && h.hold && h.when && h.turns > 0, `${c.id} has help`);
  }
  // Top face as seen from above (row 1 = back), then the top row of each side. 'U' is the top colour.
  const look = (id) => {
    const f = new Cube().apply(invertAlg(all.find((c) => c.id === id).alg)).toString();
    const side = (x) => f.slice('URFDLB'.indexOf(x) * 9, 'URFDLB'.indexOf(x) * 9 + 3);
    return { top: f.slice(0, 9), F: side('F'), R: side('R'), B: side('B'), L: side('L') };
  };
  const up = (id, ...at) => at.every((i) => look(id).top[i] === 'U');
  assert.ok(up('oll-line', 3, 5) && !up('oll-line', 1) && !up('oll-line', 7), 'line lies left to right');
  assert.ok(up('oll-l', 5, 7) && !up('oll-l', 1) && !up('oll-l', 3), 'L at the front and right');
  assert.ok(up('oll-sune', 6) && look('oll-sune').F[2] === 'U', 'Sune: corner front left, front right faces you');
  assert.ok(up('oll-antisune', 2) && look('oll-antisune').F[0] === 'U', 'Antisune: corner back right, front left faces you');
  assert.ok(look('oll-h').L[0] + look('oll-h').L[2] + look('oll-h').R[0] + look('oll-h').R[2] === 'UUUU', 'H: pairs left and right');
  assert.ok(look('oll-pi').L[0] + look('oll-pi').L[2] === 'UU', 'Pi: pair on the left');
  assert.ok(up('oll-headlights', 0, 2) && look('oll-headlights').F === 'UFU', 'Headlights: corners at the back, pair facing you');
  assert.ok(up('oll-t', 2, 8) && look('oll-t').F[0] === 'U' && look('oll-t').B[2] === 'U', 'T: corners on the right');
  assert.ok(up('oll-bowtie', 2, 6) && look('oll-bowtie').F[2] === 'U', 'Bowtie: front left and back right');
  assert.ok(look('pll-a').B[0] === look('pll-a').B[2] && look('pll-a').F[0] !== look('pll-a').F[2], 'Aa: headlights at the back');
  for (const x of 'FRBL') assert.notEqual(look('pll-y')[x][0], look('pll-y')[x][2], 'Y: no headlights');
  assert.ok(look('pll-ua').B === 'BBB' && look('pll-ua').F[1] === 'R', 'Ua: bar at the back, front edge belongs right');
  assert.ok(look('pll-ub').B === 'BBB' && look('pll-ub').F[1] === 'L', 'Ub: bar at the back, front edge belongs left');
  assert.ok(look('pll-h').F[1] === 'B' && look('pll-h').R[1] === 'L', 'H: edges belong opposite');
  assert.ok(look('pll-z').F[1] === 'R' && look('pll-z').R[1] === 'F', 'Z: front edge belongs right');
});

test('spoken moves: plain, prime and double turns', () => {
  // Small letters: the Mac reads a lone capital as "capital R".
  assert.equal(spokenMove('R'), 'r');
  assert.equal(spokenMove("R'"), 'r prime');
  assert.equal(spokenMove('U2'), 'u two');
  assert.equal(spokenMove("U2'"), 'u two');
  assert.equal(spokenMove("D3"), 'd prime');
  for (const f of 'URFDLB') assert.equal(spokenMove(f + "'"), f.toLowerCase() + ' prime');
});

test('spoken moves: wide turns, slices and rotations', () => {
  assert.equal(spokenMove('r'), 'wide r');
  assert.equal(spokenMove("Rw'"), 'wide r prime');
  assert.equal(spokenMove('f2'), 'wide f two');
  assert.equal(spokenMove("M'"), 'm prime');
  assert.equal(spokenMove('E2'), 'e two');
  assert.equal(spokenMove('S'), 's');
  assert.equal(spokenMove('x'), 'x');
  assert.equal(spokenMove("y'"), 'y prime');
  assert.equal(spokenMove('z2'), 'z two');
});

test('spoken moves: every move the app can write has words, anything else has none', () => {
  for (const f of 'URFDLBMESxyzurfdlb') {
    for (const amount of [1, 2, 3]) assert.ok(spokenMove(formatMove({ base: f, amount })), f + amount);
    assert.equal(spokenMove({ base: f, amount: 3 }), spokenMove(f + "'"));
  }
  for (const junk of ['', 'Q', 'R4', 'RU', "R''", null, undefined]) assert.equal(spokenMove(junk), '', String(junk));
  assert.deepEqual(parseMove("R'"), { base: 'R', amount: 3 });
  assert.equal(parseMove('R4'), null);
});

test('voice keeps up with fast turning: one move waits at most, same face joins', () => {
  const said = [];
  const synth = { speak: (u) => said.push(u), cancel() { this.cancelled = true; }, getVoices: () => [] };
  class Utterance { constructor(text) { this.text = text; } }
  let now = 0;
  const voice = new MoveVoice({ synth, Utterance, clock: () => now });
  const finish = () => said[said.length - 1].onend();
  const texts = () => said.map((u) => u.text);

  voice.say('R'); // spoken at once
  now = 1000;
  for (const m of ['U', "R'", 'F', "L'"]) voice.say(m); // turned while "R" is still being said
  assert.deepEqual(texts(), ['r']);
  finish();
  assert.deepEqual(texts(), ['r', 'l prime'], 'only the newest move is said next');
  assert.ok(said[1].rate > 1 && said[1].lang === 'en-US');
  voice.say('U'); voice.say('U'); // a double turn while the voice is busy
  finish();
  assert.deepEqual(texts().slice(2), ['u two']);
  voice.say('D'); voice.say("D'"); // turned and turned back: nothing to say
  finish();
  assert.equal(said.length, 3);
  finish(); // a late second "finished" from the voice changes nothing
  voice.say("B'");
  assert.deepEqual(texts().slice(3), ['b prime'], 'idle again: the next move is said at once');
  voice.say('F');
  voice.stop();
  assert.ok(synth.cancelled);
  voice.say('L2');
  assert.deepEqual(texts().slice(4), ['l two'], 'after stopping, nothing old is said');
  finish();

  // A double turn from rest: the second quarter turn comes right after the first.
  now = 5000; voice.say("U'");
  synth.cancelled = false;
  now = 5080; voice.say("U'");
  assert.ok(synth.cancelled, 'the first word is cut short');
  said[5].onerror(); // the voice reports that it stopped
  assert.deepEqual(texts().slice(5), ['u prime', 'u two'], 'starts over as a double turn');
  voice.say('R');
  finish();
  assert.deepEqual(texts().slice(7), ['r']);
  finish();
  now = 6000; voice.say('F');
  now = 6500; voice.say('F'); // too late to start over: said as it comes
  finish();
  assert.deepEqual(texts().slice(8), ['f', 'f']);
  clearTimeout(voice.guard);
});

test('voice does nothing where the Mac cannot speak', () => {
  const voice = new MoveVoice({ synth: undefined, Utterance: undefined });
  voice.say('R');
  voice.stop();
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
