import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Solver from '../src/vendor/cubejs.js';
const { toKociembaFacelets } = createRequire(import.meta.url)('gan-web-bluetooth');
import { Cube, SOLVED, SLOTS, invertAlg, parseAlg, formatMove } from '../src/cube.js';
import { allSets, casesOf } from '../src/methods.js';
import { caseHelp, groupHelp, tricksIn, trickName } from '../src/caseHelp.js';
import { SECTIONS, TRIGGERS } from '../src/algs.js';
import { trainingScramble } from '../src/training.js';
import { bestWhiteCross } from '../src/cross.js';
import { AlgGuide } from '../src/guide.js';
import { caseTarget, stepDone, recognise, LL_GOALS } from '../src/algCase.js';
import { randomScramble, ScrambleTracker, simplify } from '../src/scramble.js';
import { spokenMove, parseMove, MoveVoice } from '../src/speech.js';
import { hold, frame, frontsFor, held, cubeNames, restView, solveView, validHold } from '../src/hold.js';
import { scrambleTo } from '../src/training.js';
import { Practice, STAGES, CLEAN_RUNS, NAMES_RUNS, PART_ROUNDS, STALL_MS, holdTurn, holdsOf, holdSay, setupAlg, ownSetup, flows, partPlan, flipNames } from '../src/ladder.js';
import { chunksHtml, sheetHtml } from '../src/caseSheet.js';
import { GAPS, reviewed, dueDay, isDue, nudged, addDays, daysBetween, dayOf } from '../src/due.js';
import { PATH as LEARN_PATH, pathState } from '../src/path.js';
import { Daily, planDay, chainOf, chainSpins, chainState, chainAlg, onCube, FRESH_SHARE } from '../src/daily.js';
import { ROUND, TURNS, turnWords, quizPool, question, turned, buildRound, caseFeedback, holdFeedback, roundResult } from '../src/quiz.js';
import { holdTurns } from '../src/ladder.js';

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
  // Both corner cycles (the A perms) show headlights: one T perm from the right side does either.
  const full = allSets().flatMap(casesOf);
  for (const id of ['pll-a', 'pll-ab']) {
    const cycle = new Cube().apply(`z2 ${full.find((c) => c.id === id).alg} z2`), found = recognise(cycle.toString());
    assert.ok(found.alg.id === 'pll-t' && !found.more, `${id} is recognised as headlights`);
    assert.ok(doneUpToU(run(cycle, found.moves), 2), `${id}: ${found.moves} puts the corners in place`);
  }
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

// ---- Explanations of the 2-look cases: every statement is checked on the cube model ----
{
  const sets = allSets(), all = sets.flatMap(casesOf);
  const beginner = sets.filter((x) => x.level === 'beginner').flatMap(casesOf);
  const by = (id) => beginner.find((c) => c.id === id);
  const PATH = ['oll-line', 'oll-l', 'oll-dot', 'oll-sune', 'oll-antisune', 'oll-h', 'oll-pi', 'oll-headlights', 'oll-t', 'oll-bowtie',
    'pll-y', 'pll-t', 'pll-ua', 'pll-ub', 'pll-h', 'pll-z'];
  // The case as held: top face from above (row 1 = back), then the top row of each side as seen from outside.
  // 'U' is yellow; a side letter is that side's colour. `turn` turns the top first.
  const look = (id, turn = '') => {
    const f = new Cube().apply(`${invertAlg(by(id).alg)} ${turn}`).toString();
    const side = (x) => f.slice('URFDLB'.indexOf(x) * 9, 'URFDLB'.indexOf(x) * 9 + 3);
    return { U: f.slice(0, 9), F: side('F'), R: side('R'), B: side('B'), L: side('L') };
  };
  const at = (id, mark, turn) => look(id, turn)[mark[0]][mark[1]]; // the sticker a mark like 'F2' points at
  const up = (id, ...marks) => marks.every((m) => at(id, m) === 'U');
  const same = (a, b) => new Cube().apply(a).toString() === new Cube().apply(b).toString();
  const moves = (id) => by(id).alg.split(' ');
  // Does the algorithm finish its step when the top is turned `auf` times away from the picture?
  const worksFrom = (id, auf) => {
    const c = by(id), end = new Cube(caseTarget(c.goal, c.alg, auf)).apply(`z2 ${c.alg} z2`);
    return ['', 'U', 'U2', "U'"].some((u) => stepDone(end.clone().apply(`z2 ${u} z2`), c.goal));
  };

  test('help card: every case of every set has its texts', () => {
    for (const c of all) {
      const h = caseHelp(c);
      assert.ok(h.spot && h.hold && h.when && h.turns > 0, `${c.id} has help`);
    }
  });

  test('explanations: the 16 beginner cases, in learning order, each fully explained', () => {
    assert.deepEqual(beginner.map((c) => c.id), PATH);
    for (const c of beginner) {
      const h = caseHelp(c);
      assert.ok(h.own, `${c.id} has texts written for its algorithm`);
      for (const k of ['spot', 'hold', 'story']) assert.ok(h[k].length > 10, `${c.id}: ${k}`);
      assert.ok(h.mark.length && h.mark.every((m) => /^(U[0-8]|[FRBL][0-2])$/.test(m)), `${c.id}: marked stickers`);
      for (const text of [h.spot, h.twin, h.hold, h.story, h.from, h.tip]) assert.ok(!/[—–;]/.test(text), `${c.id}: plain wording`);
    }
  });

  test('explanations: the parts join back to exactly the algorithm, and every part has a name', () => {
    for (const c of beginner) {
      const h = caseHelp(c);
      assert.equal(h.chunks.map((p) => p.moves).join(' '), c.alg, c.id);
      assert.ok(h.chunks.length >= 2 && h.chunks.every((p) => p.name), `${c.id}: parts are named`);
    }
    // A set that solves the same case with another algorithm gets no hold or parts written for this one.
    const other = all.find((c) => c.id === 'oll-h' && c.alg !== by('oll-h').alg), h = caseHelp(other);
    assert.ok(!h.own && !h.chunks && !h.story && !h.mark && h.spot && h.hold, 'full OLL H keeps the spot text only');
    for (const c of all) if (caseHelp(c).own) assert.equal(caseHelp(c).chunks.map((p) => p.moves).join(' '), c.alg, c.id);
  });

  test('explanations: finger tricks are found by their moves, two-layer variants too', () => {
    assert.equal(trickName("R U R' U'"), 'Sexy move');
    assert.equal(trickName("r U R' U'"), 'Wide sexy move');
    assert.equal(trickName("r' F R F'"), 'Wide sledgehammer');
    assert.equal(trickName("R U R' F'"), '');
    assert.deepEqual(tricksIn("r U R' U' r' F R F'").map((t) => [t.id, !!t.wide]), [['sexy', true], ['sledge', true]]);
    assert.deepEqual(tricksIn("F R U R' U' F'").map((t) => [t.id, !!t.wide]), [['sexy', false]]);
    assert.deepEqual(tricksIn("f R U R' U' f'").map((t) => [t.id, !!t.wide]), [['sexy', false]]);
    assert.deepEqual(tricksIn("R U R' U R U2 R'"), [], 'an algorithm is not a trick inside itself');
    const named = (id) => caseHelp(by(id)).chunks.filter((p) => p.trick).map((p) => p.name);
    assert.deepEqual(named('oll-h'), ['Sexy move', 'Sexy move', 'Sexy move']);
    assert.deepEqual(named('oll-t'), ['Wide sexy move', 'Wide sledgehammer']);
    assert.deepEqual(named('pll-y'), ['Sexy move', 'Sledgehammer']);
  });

  test('explanations: marked stickers are the ones the texts talk about', () => {
    for (const c of beginner.filter((x) => x.kind === 'oll')) {
      for (const m of caseHelp(c).mark) assert.equal(at(c.id, m), 'U', `${c.id}: ${m} is yellow`);
    }
    const mark = (id) => caseHelp(by(id)).mark.map((m) => at(id, m)).join('');
    assert.equal(mark('pll-t'), 'LL', 'T perm: the headlights');
    assert.equal(mark('pll-ua'), 'BBBR', 'Ua: the done side and the front edge');
    assert.equal(mark('pll-ub'), 'BBBL', 'Ub: the done side and the front edge');
    assert.equal(mark('pll-h'), 'BLFR', 'H: the four edges');
    assert.equal(mark('pll-z'), 'RFLB', 'Z: the four edges');
    assert.equal(caseHelp(by('pll-y')).mark.length, 8, 'Diagonal: every corner sticker on the sides');
  });

  test('explanations: every "hold it like this" is true for the algorithm as stored', () => {
    // Yellow cross step: where the yellow edges are.
    assert.ok(up('oll-line', 'U3', 'U5') && !up('oll-line', 'U1') && !up('oll-line', 'U7'), 'Line: flat, from left to right');
    assert.ok(up('oll-l', 'U5', 'U7') && !up('oll-l', 'U1') && !up('oll-l', 'U3'), 'L: edges at the front and on the right');
    assert.ok(!up('oll-dot', 'U1') && !up('oll-dot', 'U3') && !up('oll-dot', 'U5') && !up('oll-dot', 'U7'), 'Dot: no yellow edge');
    // Yellow face step: which corners are yellow on top, and where the others show their yellow.
    const corners = (id) => [0, 2, 6, 8].filter((i) => look(id).U[i] === 'U').join('');
    assert.ok(corners('oll-sune') === '6' && up('oll-sune', 'F2'), 'Sune: corner front left, front right faces you');
    assert.ok(corners('oll-antisune') === '2' && up('oll-antisune', 'F0'), 'Antisune: corner back right, front left faces you');
    assert.ok(corners('oll-h') === '' && up('oll-h', 'F0', 'F2', 'B0', 'B2'), 'H: pairs at the front and the back');
    assert.ok(corners('oll-pi') === '' && up('oll-pi', 'L0', 'L2', 'F2', 'B0'), 'Pi: pair on the left, right corners face front and back');
    assert.ok(corners('oll-headlights') === '02' && up('oll-headlights', 'F0', 'F2'), 'Headlights: corners at the back, pair facing you');
    assert.ok(corners('oll-t') === '28' && up('oll-t', 'F0', 'B2'), 'T: corners on the right, left ones face front and back');
    assert.ok(corners('oll-bowtie') === '26' && up('oll-bowtie', 'F2'), 'Bowtie: front left and back right, front right faces you');
    // Corner step: sides whose two corners match.
    const lights = (id) => [...'FRBL'].filter((x) => look(id)[x][0] === look(id)[x][2]).join('');
    assert.equal(lights('pll-y'), '', 'Diagonal: no headlights');
    assert.equal(lights('pll-t'), 'L', 'T perm: headlights on the left, nowhere else');
    // Edge step: the done side, and where the edges belong.
    assert.ok(look('pll-ua').B === 'BBB' && look('pll-ua').F[1] === 'R', 'Ua: done side at the back, front edge has the right colour');
    assert.ok(look('pll-ub').B === 'BBB' && look('pll-ub').F[1] === 'L', 'Ub: done side at the back, front edge has the left colour');
    assert.ok(look('pll-z').F[1] === 'R', 'Z: front edge has the right colour');
    // Which holds work: "any way round" means all four, a named hold means the picture and nothing the text rules out.
    const holds = (id) => [0, 1, 2, 3].filter((auf) => worksFrom(id, auf)).join('');
    for (const id of ['oll-dot', 'pll-y', 'pll-h']) {
      assert.ok(/^Any way round/.test(caseHelp(by(id)).hold), id);
      assert.equal(holds(id), '0123', `${id}: every hold works`);
    }
    for (const id of PATH) assert.ok(worksFrom(id, 0), `${id}: works as held in the picture`);
    assert.equal(holds('oll-line'), '02', 'Line: flat either way, never front to back');
    assert.equal(holds('oll-l'), '0', 'L: one hold only');
    assert.equal(holds('oll-h'), '02', 'H: pairs front and back, never left and right');
    assert.equal(holds('pll-t'), '0', 'T perm: headlights on the left only');
    assert.equal(holds('pll-z'), '02', 'Z: front edge matching the right or (turned round) the same again');
  });

  test('explanations: telling look-alikes apart', () => {
    // Antisune turned so its yellow corner is at the front left: the front-right corner shows yellow to the right.
    assert.ok(at('oll-antisune', 'U6', 'U2') === 'U' && at('oll-antisune', 'R0', 'U2') === 'U' && at('oll-antisune', 'F2', 'U2') !== 'U');
    // Sune turned so its yellow corner is at the back right: the front-left corner shows yellow to the left.
    assert.ok(at('oll-sune', 'U2', 'U2') === 'U' && at('oll-sune', 'L2', 'U2') === 'U' && at('oll-sune', 'F0', 'U2') !== 'U');
    // Sides showing a pair of yellow: H two (opposite), Pi one, Headlights one, T none.
    const pairs = (id) => [...'FRBL'].filter((x) => look(id)[x][0] === 'U' && look(id)[x][2] === 'U').join('');
    assert.equal(pairs('oll-h'), 'FB');
    assert.equal(pairs('oll-pi'), 'L');
    assert.equal(pairs('oll-headlights'), 'F');
    assert.equal(pairs('oll-t'), '');
    // Edge step: Ua and Ub have one done side, H and Z none. H edges match the opposite side, Z a side next to them.
    const doneSides = (id) => [...'FRBL'].filter((x) => look(id)[x] === x.repeat(3)).join('');
    assert.deepEqual(['pll-ua', 'pll-ub', 'pll-h', 'pll-z'].map(doneSides), ['B', 'B', '', '']);
    assert.equal([...'FRBL'].map((x) => look('pll-h')[x][1]).join(''), 'BLFR');
    assert.equal([...'FRBL'].map((x) => look('pll-z')[x][1]).join(''), 'RFLB');
  });

  test('explanations: what the stories say the pieces do', () => {
    // Sune: R U R' parks the front-right pair on top at the front left; before the last turn it is back over its slot.
    const pieces = (alg, ...slots) => { const f = new Cube().apply(alg).toString(); return slots.map((i) => f[i]).sort().join(''); };
    const U = 0, R = 9, F = 18, L = 36;
    assert.equal(pieces("R U R'", U + 6, F + 0, L + 2), 'DFR', 'corner of the pair at the top front left');
    assert.equal(pieces("R U R'", U + 7, F + 1), 'FR', 'edge of the pair at the top front');
    assert.equal(pieces("R U R' U R U2", U + 8, F + 2, R + 0), 'DFR', 'corner back over the slot');
    assert.equal(pieces("R U R' U R U2", U + 5, R + 1), 'FR', 'edge back over the slot');
    // Ua: front to right, right to left, left to front. Ub: front to left, left to right, right to front.
    assert.equal(['F', 'R', 'L'].map((x) => look('pll-ua')[x][1]).join(''), 'RLF');
    assert.equal(['F', 'L', 'R'].map((x) => look('pll-ub')[x][1]).join(''), 'LRF');
    assert.equal(moves('pll-ua').filter((m) => m[0] === 'U').slice(0, 4).join(' '), "U' U U U'", 'Ua: the top goes right, left, left, right');
    assert.deepEqual(moves('pll-ua').filter((m, i) => i % 2 === 0).slice(0, 4), ['R', 'R', 'R', 'R'], 'Ua: the right side goes up four times');
    // H: front and back swap, left and right swap. Z: front with right, back with left.
    assert.ok(look('pll-h').F[1] === 'B' && look('pll-h').B[1] === 'F' && look('pll-h').L[1] === 'R' && look('pll-h').R[1] === 'L');
    assert.ok(look('pll-z').F[1] === 'R' && look('pll-z').R[1] === 'F' && look('pll-z').B[1] === 'L' && look('pll-z').L[1] === 'B');
    // Diagonal: the corners at the front right and back left swap. T perm: the two corners on the right swap.
    const y = look('pll-y'), t = look('pll-t');
    assert.ok(y.F[2] + y.R[0] === 'BL' && y.B[2] + y.L[0] === 'FR', 'Diagonal swaps front right with back left');
    assert.ok(t.F[2] + t.R[0] === 'RB' && t.B[0] + t.R[2] === 'RF' && t.F[0] + t.L[2] === 'FL' && t.B[2] + t.L[0] === 'BL', 'T perm swaps the right corners only');
    // Pi: three half turns of the right side with a top turn to the right between them, and it reads the same backwards.
    assert.deepEqual(moves('oll-pi').slice(2, 7), ['R2', "U'", 'R2', "U'", 'R2']);
    assert.deepEqual(moves('oll-pi').slice().reverse(), moves('oll-pi'));
  });

  test('explanations: what each case is built from', () => {
    const line = by('oll-line').alg, sexy = "R U R' U'", sledge = "R' F R F'";
    assert.equal(line, `F ${sexy} F'`);
    assert.equal(by('oll-l').alg, line.replace(/F/g, 'f'), 'L: the Line with two-layer front turns');
    assert.equal(by('oll-dot').alg, `${line} ${by('oll-l').alg}`, 'Dot: Line, then L');
    assert.ok(same(invertAlg(by('oll-dot').alg) + ' ' + line, invertAlg(by('oll-l').alg)), 'Dot: after the Line the L sits as the L is held');
    assert.equal(by('oll-h').alg, `F ${sexy} ${sexy} ${sexy} F'`, 'H: the Line with the sexy move three times');
    assert.ok(same(`${by('oll-sune').alg} ${by('oll-antisune').alg}`, ''), 'Antisune: Sune backwards');
    assert.deepEqual(moves('oll-antisune').slice().reverse().map((m) => formatMove({ ...parseAlg(m)[0], amount: 4 - parseAlg(m)[0].amount })), moves('oll-sune'));
    assert.equal(by('oll-t').alg, `${sexy.replace('R', 'r')} ${sledge.replace('R', 'r')}`, 'T: sexy move and sledgehammer with a two-layer start');
    assert.deepEqual(moves('oll-bowtie'), [moves('oll-t').at(-1), ...moves('oll-t').slice(0, -1)], 'Bowtie: T with its last turn first');
    // The Diagonal's halves; the T perm is the same two in the other order, with F' F gone and R R joined.
    const first = "F R U' R' U' R U R' F'", second = `${sexy} ${sledge}`;
    assert.equal(by('pll-y').alg, `${first} ${second}`);
    assert.equal(by('pll-t').alg, `${second} ${first}`.replace("F' F ", '').replace('R R ', 'R2 '));
    assert.ok(same(by('pll-t').alg, `${second} ${first}`));
    assert.ok(same(`${by('pll-ua').alg} ${by('pll-ub').alg}`, ''), 'Ub: Ua backwards');
    assert.deepEqual(moves('pll-ub').slice().reverse().map((m) => formatMove({ ...parseAlg(m)[0], amount: 4 - parseAlg(m)[0].amount })), moves('pll-ua'));
    // Whatever a case is built from comes earlier on the path.
    const before = (a, b) => PATH.indexOf(a) < PATH.indexOf(b);
    for (const [a, b] of [['oll-line', 'oll-l'], ['oll-l', 'oll-dot'], ['oll-line', 'oll-h'], ['oll-sune', 'oll-antisune'], ['oll-t', 'oll-bowtie'], ['pll-y', 'pll-t'], ['pll-ua', 'pll-ub']]) {
      assert.ok(before(a, b) && caseHelp(by(b)).from, `${b} comes after ${a} and says what it is built from`);
    }
  });

  test('explanations: each group says how to tell its cases apart', () => {
    const groups = sets.filter((x) => x.level === 'beginner').flatMap((x) => x.groups);
    assert.deepEqual(groups.map((g) => g.id), ['oll-2look-edges', 'oll-2look-corners', 'pll-2look-corners', 'pll-2look-edges']);
    for (const g of groups) assert.ok(groupHelp(g).tell, `${g.id} has its one line`);
    // Yellow-face cases are sorted by the number of yellow corners on top.
    const corners = groups[1], subs = groupHelp(corners).subs, count = { none: 0, one: 1, two: 2 };
    for (const a of corners.algs) {
      assert.ok(subs[a.sub]?.title && subs[a.sub].tell, `${a.id}: its heading has texts`);
      assert.equal([0, 2, 6, 8].filter((i) => look(a.id).U[i] === 'U').length, count[a.sub], `${a.id}: yellow corners on top`);
    }
    assert.deepEqual(Object.keys(subs).sort(), [...new Set(corners.algs.map((a) => a.sub))].sort());
  });

  test('alternatives: every stored second algorithm does the same job', () => {
    const fullById = new Map(sets.filter((x) => x.level === 'full').flatMap(casesOf).map((c) => [c.id, c]));
    const U4 = ['', 'U', 'U2', "U'"];
    const withAlts = beginner.filter((c) => c.alts);
    assert.deepEqual(withAlts.map((c) => [c.id, c.alts.map((x) => x.label).join()]), [['oll-antisune', 'Left-hand mirror'], ['oll-h', 'Faster'], ['pll-t', 'Faster']]);
    for (const c of withAlts) for (const alt of c.alts) {
      assert.ok(alt.alg !== c.alg && alt.label, c.id);
      // From the case as the main algorithm leaves it open (later steps scrambled), the alternative finishes the same step from some side.
      for (let n = 0; n < 12; n++) {
        const start = new Cube(caseTarget(c.goal, c.alg, n % 4));
        const ends = U4.map((pre) => start.clone().apply(`z2 ${pre} ${alt.alg} z2`));
        assert.ok(ends.some((end) => U4.some((u) => stepDone(end.clone().apply(`z2 ${u} z2`), c.goal))), `${c.id}: ${alt.label} reaches the goal`);
        assert.ok(ends.every((end) => end.phases('U').f2l), `${c.id}: ${alt.label} keeps the first two layers`);
      }
      if (c.kind === 'oll') { // the very same case: same yellow pattern, up to a turn of the top
        const pattern = (alg) => U4.map((u) => { const f = new Cube().apply(`${invertAlg(alg)} ${u}`).toString(); return [...f].map((x) => +(x === 'U')).join(''); }).sort()[0];
        assert.equal(pattern(alt.alg), pattern(c.alg), `${c.id}: ${alt.label} is the same case`);
        assert.ok(!alt.id, `${c.id}: same case, same id`);
      } else { // another case that finishes the same step: it must be the full set's case of that id, move for move
        assert.equal(fullById.get(alt.id)?.alg, alt.alg, `${c.id}: ${alt.label} is the full set's ${alt.id}`);
      }
    }
    // The old headlights id still names the A perm, so marks and times kept under it stay true.
    assert.equal(fullById.get('pll-a').name, 'Aa perm');
    assert.ok(!beginner.some((c) => c.id === 'pll-a'));
    assert.equal(by('pll-t').alg, fullById.get('pll-t').alg);
  });

  // ---- The practice ladder: every instruction is true for the cube, and the counting is right ----
  const U4 = ['', 'U', 'U2', "U'"];
  const heldRun = (cube, moves) => cube.clone().apply(`z2 ${moves} z2`);
  const reached = (cube, goal) => U4.some((u) => stepDone(heldRun(cube, u), goal));
  /** The face turns a cube reports for moves written as held, quarter by quarter. */
  const reported = (alg) => new AlgGuide(alg).steps.flatMap((st) => Object.entries(st.owed).flatMap(([f, n]) => (n === 3 ? [[f, 3]] : Array.from({ length: n }, () => [f, 1]))));

  test('ladder: the hold check says how to turn the top, truly, for all 16 cases at all four positions', () => {
    // What the words mean: "to the left" is where the front of the top layer goes.
    const frontGoesTo = (turn) => [...'LRB'].find((x) => new Cube().apply(turn).toString().slice('URFDLB'.indexOf(x) * 9, 'URFDLB'.indexOf(x) * 9 + 3) === 'FFF');
    assert.ok(frontGoesTo('U') === 'L' && /once to the left/.test(holdSay('U')));
    assert.ok(frontGoesTo("U'") === 'R' && /once to the right/.test(holdSay("U'")));
    assert.ok(frontGoesTo('U2') === 'B' && /half way round/.test(holdSay('U2')));
    assert.equal(holdSay(''), '');
    // The arrow on the 3D cube is the same turn in the cube's own names: yellow is its D face.
    for (const u of U4.slice(1)) assert.equal(heldRun(new Cube(), u).toString(), new Cube().apply(flipNames(u)).toString(), u);
    for (const c of beginner) {
      // The correct holds are the ones the hold texts were checked against above: one source, the cube model.
      assert.equal(holdsOf(c).join(''), [0, 1, 2, 3].filter((auf) => worksFrom(c.id, auf)).join(''), `${c.id}: which holds are correct`);
      for (let n = 0; n < 12; n++) {
        const auf = n % 4, start = new Cube(caseTarget(c.goal, c.alg, auf)), turn = holdTurn(start.toString(), c);
        assert.ok(U4.includes(turn), `${c.id} at ${auf}: the case is found`);
        assert.equal(turn === '', holdsOf(c).includes(auf), `${c.id} at ${auf}: a tick exactly when the hold is correct`);
        assert.ok(reached(heldRun(start, `${turn} ${c.alg}`), c.goal), `${c.id} at ${auf}: after "${holdSay(turn)}" the algorithm finishes the step`);
        if (turn === 'U2') for (const u of ['U', "U'"]) assert.ok(!reached(heldRun(start, `${u} ${c.alg}`), c.goal), `${c.id} at ${auf}: half way round only when one turn is not enough`);
        if (turn) assert.ok(!reached(heldRun(start, c.alg), c.goal), `${c.id} at ${auf}: no turn asked for when none is needed`);
      }
      assert.equal(holdTurn(SOLVED, c), null, `${c.id}: not on a solved cube`);
      assert.equal(holdTurn(new Cube().apply('R U F').toString(), c), null, `${c.id}: not on a scrambled cube`);
    }
  });

  test('ladder: the short setup brings the case back, the asked way round, in no more turns than the algorithm plus one', () => {
    assert.deepEqual(beginner.filter((c) => ownSetup(c.alg)).map((c) => c.id), ['oll-h', 'pll-y', 'pll-t', 'pll-h', 'pll-z'], 'cases whose algorithm is its own setup');
    for (const c of beginner) {
      const count = (alg) => parseAlg(alg).length;
      for (let n = 0; n < 8; n++) {
        // The cube as a finished run leaves it, with whatever the later steps still have to do.
        const done = heldRun(new Cube(caseTarget(c.goal, c.alg, 0)), `${c.alg} ${U4[c.goal === 'solved' ? n % 4 : 0]}`);
        assert.ok(flows(done.toString(), c) && holdTurn(done.toString(), c) === null, `${c.id}: step finished, case gone`);
        for (let spin = 0; spin < 4; spin++) {
          const setup = setupAlg(c, spin), back = heldRun(done, setup), turn = holdTurn(back.toString(), c);
          assert.ok(count(setup) <= count(c.alg) + 1, `${c.id}: ${setup}`);
          assert.ok(!/U\S* U\S*$/.test(setup), `${c.id}: no two turns of the top in a row at the end`);
          assert.ok(!flows(back.toString(), c) && turn !== null, `${c.id}: the case is back`);
          assert.equal(turn === '', holdsOf(c).includes(spin), `${c.id}: it sits ${spin} turns from the picture`);
          assert.ok(reached(heldRun(back, `${turn} ${c.alg}`), c.goal), `${c.id}: and the algorithm finishes it again`);
          // The guided turns do the setup, wide moves and middle layers included.
          const cube = done.clone(), g = new AlgGuide(setup);
          for (const [f, q] of reported(setup)) { cube.turn(f, q); g.push(f, q); }
          assert.ok(g.done() && !g.mistakes && cube.toString() === back.toString(), `${c.id}: guided setup`);
        }
      }
    }
  });

  test('ladder: part by part does the algorithm exactly once, each new part three times', () => {
    for (const c of beginner) {
      const h = caseHelp(c), plan = partPlan(h.chunks), start = new Cube().apply(`z2 ${invertAlg(c.alg)} z2`);
      assert.equal(heldRun(start, plan.alg).toString(), heldRun(start, c.alg).toString(), `${c.id}: the cube ends where the algorithm ends`);
      assert.equal(plan.turns, parseAlg(plan.alg).length);
      const seen = new Set();
      h.chunks.forEach((ch, i) => {
        const segs = plan.segs.filter((x) => x.part === i), n = parseAlg(ch.moves).length, rounds = n < 2 || seen.has(ch.moves) ? 1 : PART_ROUNDS;
        seen.add(ch.moves);
        assert.equal(segs.filter((x) => !x.back).length, rounds, `${c.id} part ${i + 1}: done ${rounds} times`);
        assert.equal(segs.filter((x) => x.back).length, rounds - 1, `${c.id} part ${i + 1}: taken back in between`);
        for (const x of segs) assert.equal(x.moves, x.back ? invertAlg(ch.moves) : ch.moves);
        assert.ok(!segs.at(-1).back, 'a part ends done, never taken back');
      });
      let at = 0;
      for (const x of plan.segs) { assert.equal(x.from, at, `${c.id}: segments follow each other`); at += x.count; }
      const g = new AlgGuide(plan.alg), live = start.clone();
      for (const [f, q] of reported(plan.alg)) { live.turn(f, q); g.push(f, q); }
      assert.ok(g.done() && !g.mistakes, `${c.id}: the guided turns follow it, going back included`);
      assert.ok(reached(live, c.goal), `${c.id}: the step is finished at the end`);
    }
    const sune = partPlan(caseHelp(by('oll-sune')).chunks);
    assert.equal(sune.alg, "R U R' R U' R' R U R' R U' R' R U R' U R R' U' U R R' U' U R U2 R' R U2 U2 R' R U2 U2 R'");
    assert.deepEqual(partPlan(caseHelp(by('oll-h')).chunks).segs.map((x) => x.rounds), [1, 3, 3, 3, 3, 3, 1, 1, 1], 'H: the sexy move is practised once, not three times over');
  });

  test('ladder: the demo twin and the hidden letters', () => {
    assert.equal(flipNames("R U' F2 r M E' S x y' z"), "L D' F2 l M' E S x' y z");
    for (const c of beginner) {
      assert.equal(flipNames(flipNames(c.alg)), c.alg, c.id);
      assert.equal(new Cube().apply(`z2 ${invertAlg(c.alg)} z2`).apply(flipNames(c.alg)).toString(), SOLVED, `${c.id}: the demo's moves in the cube's own names solve its case`);
    }
    const chunks = caseHelp(by('oll-sune')).chunks, text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    assert.equal(text(chunksHtml(chunks, 1)), "R U R' Pair out U R Top on, right up U2 R' Half turn, pair in");
    assert.equal(text(chunksHtml(chunks, 1, { letters: () => false })), '• • • Pair out • • Top on, right up • • Half turn, pair in', 'names only: no letter anywhere');
    assert.equal(text(chunksHtml(chunks, 4, { letters: (i) => i === 1 })), '• • • Pair out U R Top on, right up • • Half turn, pair in', 'a hint shows one part');
    assert.equal(text(chunksHtml(chunks, 4, { only: (i) => i === 1 })), 'U R Top on, right up');
    assert.equal(chunksHtml(chunks, 4, { only: () => false }), '', 'picture only: nothing');
  });

  /** A Practice with a model cube under it. `spin` is the top position every setup of a fading stage ends on. */
  const rig = (id, progress, spin = 1) => {
    const c = by(id), saved = [];
    const p = new Practice(c, caseHelp(c), { progress, random: () => spin / 4, today: () => '2026-01-02', onSave: (x) => saved.push(JSON.parse(JSON.stringify(x))) });
    const cube = new Cube();
    let now = 1000;
    const turn = (f, q) => { cube.turn(f, q); now += 100; p.move(f, q, cube.toString(), now); };
    const r = {
      p, c, cube, saved,
      get now() { return now; },
      wait(ms) { now += ms; return p.tick(now); },
      held(alg) { for (const [f, q] of reported(alg)) turn(f, q); },
      begin() { p.prepare(cube.toString(), now); },
      /** Set the case up and put it in a correct hold: ready for the first turn. */
      ready() {
        if (p.phase === 'setup') r.held(p.setup);
        if (p.phase === 'hold') r.held(p.turn);
        assert.equal(p.phase, 'run');
      },
      run() { r.ready(); r.held(p.inParts() ? p.plan.alg : c.alg); },
    };
    return r;
  };
  const FADED = { done: ['watch', 'follow', 'parts', 'names'] };

  test('ladder: five clean runs in a row from the picture put the case in the hands', () => {
    const r = rig('oll-sune', FADED), p = r.p;
    assert.equal(p.stage, 'picture');
    r.begin();
    assert.ok(p.phase === 'setup' && p.short && p.setup === "R U2 R' U' R U' R' U", 'from a solved cube: the algorithm backwards, then the top');
    r.held(p.setup);
    assert.ok(p.phase === 'hold' && p.turn === "U'" && !p.holdHelp(), 'the case sits one turn off, and the last stage does not say which way');
    r.held("U'");
    assert.ok(p.phase === 'run' && p.ticked, 'the right hold starts the run');
    assert.deepEqual(p.help(), { letters: -1, names: false, arrows: false }, 'nothing but the picture');
    for (let n = 1; n < CLEAN_RUNS; n++) {
      r.run();
      assert.deepEqual([p.progress.picture, p.inHands, p.phase, p.last.clean], [n, false, 'setup', true], `clean run ${n}`);
      assert.deepEqual(p.count(), [n, CLEAN_RUNS]);
    }
    r.run();
    assert.deepEqual([p.progress.picture, p.progress.hands, p.phase, p.earned], [CLEAN_RUNS, '2026-01-02', 'hands', true]);
    assert.ok(p.met('picture') && p.inHands);
    assert.deepEqual(r.saved.at(-1), p.progress, 'and it is saved');
    assert.ok(r.cube.phases('U').oll, 'the cube is left with its step finished');
    // Carrying on keeps the mark, whatever happens next.
    p.choose('picture'); r.begin(); r.ready(); r.held('R F');
    assert.ok(p.progress.picture === 0 && p.inHands && p.progress.hands === '2026-01-02');
  });

  test('ladder: a wrong turn, a stall, a hint or a turn of another side resets the count', () => {
    const r = rig('oll-sune', { ...FADED, picture: 3 }), p = r.p;
    const fresh = () => { p.progress.picture = 3; r.ready(); };
    r.begin();
    // A wrong turn: the count drops at once, the way back is shown, and the part's letters stay until the part is done.
    fresh(); r.held('R U'); r.held('F');
    assert.deepEqual([p.progress.picture, p.clean, p.note, p.guide.fixes().join()], [0, false, 'wrong', "F'"]);
    assert.deepEqual(p.help(), { letters: 0, names: false, arrows: true });
    r.held("F'");
    assert.ok(p.hinted && !p.guide.stack.length, 'taken back: the hint stays for this part');
    r.held("R'");
    assert.deepEqual(p.help(), { letters: -1, names: false, arrows: false }, 'part done: the help fades again');
    r.held("U R U2 R'");
    assert.deepEqual([p.phase, p.progress.picture, p.last.clean], ['setup', 0, false], 'the run is finished, but it does not count');
    // A stall in the middle of a run, never before the first turn.
    fresh();
    assert.equal(r.wait(60000), false, 'looking at the case for a long time is not a stall');
    r.held('R');
    assert.equal(r.wait(STALL_MS - 200), false);
    assert.equal(r.wait(200), true);
    assert.deepEqual([p.progress.picture, p.note, p.help().letters, p.help().arrows], [0, 'stall', 0, true]);
    assert.equal(r.wait(60000), false, 'only once');
    r.held("U R' U R U2 R'");
    assert.equal(p.progress.picture, 0);
    // The Hint button.
    fresh(); r.held("R U R' U"); p.hint();
    assert.deepEqual([p.progress.picture, p.note, p.help().letters], [0, 'hint', 1]);
    r.held("R U2 R'");
    // Turning the top to find the hold is free. Turning another side before the hold is right is not.
    p.progress.picture = 3;
    r.held(p.setup);
    assert.ok(p.phase === 'hold' && p.turn === "U'");
    r.held('U');
    assert.ok(p.phase === 'hold' && p.turn === 'U2' && p.progress.picture === 3 && p.clean, 'the wrong way round: just a new instruction');
    r.held('R');
    assert.deepEqual([p.phase, p.progress.picture, p.clean, p.holdHelp(), flipNames(p.strays.fixes().join())], ['hold', 0, false, true, "R'"]);
    r.held("R'"); r.held('U2');
    assert.equal(p.phase, 'run');
    // The hold is right and the top is turned again before the first move: back to the hold check, no harm done.
    r.held(p.c.alg); // finish this one
    p.progress.picture = 3; r.ready(); r.held('U');
    assert.ok(p.phase === 'hold' && p.turn === "U'" && p.clean && p.progress.picture === 3);
    r.held("U'"); r.held(p.c.alg);
    assert.equal(p.progress.picture, 4);
    // In the first stages nothing is counted and help is always there.
    const f = rig('oll-sune', { done: ['watch'] });
    assert.equal(f.p.stage, 'follow');
    f.begin(); f.ready(); f.held('R F'); f.p.hint();
    assert.deepEqual(f.p.help(), { letters: 'all', names: true, arrows: true });
    assert.equal(f.wait(60000), false);
  });

  test('ladder: the steps follow each other by themselves, and a step can be picked freely', () => {
    const r = rig('pll-z'), p = r.p; // Z: middle-layer turns, two correct holds, its own setup
    assert.deepEqual([p.stage, p.phase], ['watch', 'watch']);
    p.watched();
    assert.deepEqual(r.saved.at(-1).done, ['watch']);
    p.choose('follow'); r.begin();
    assert.ok(p.again && p.setup === by('pll-z').alg, 'the algorithm sets its own case up');
    r.run();
    assert.deepEqual([p.stage, p.last.next, p.phase], ['parts', 'parts', 'setup'], 'follow: one run');
    r.ready();
    assert.ok(p.inParts() && p.seg().part === 0 && p.seg().round === 1);
    r.held(p.plan.segs[0].moves);
    assert.ok(p.seg().back && p.part() === 0, 'then the part is taken back');
    r.held(p.plan.alg.split(' ').slice(p.plan.segs[0].count).join(' '));
    assert.deepEqual([p.stage, p.joined, p.phase, p.last.parts], ['parts', true, 'setup', true], 'after the parts: all of it in one go');
    r.run();
    assert.deepEqual([p.stage, p.progress.done.join()], ['names', 'watch,follow,parts']);
    assert.deepEqual(p.help(), { letters: -1, names: true, arrows: false });
    for (let n = 0; n < NAMES_RUNS; n++) r.run();
    assert.deepEqual([p.stage, p.progress.names, p.progress.picture], ['picture', NAMES_RUNS, 0]);
    for (let n = 0; n < CLEAN_RUNS; n++) r.run();
    assert.ok(p.inHands && p.phase === 'hands');
    assert.ok(r.cube.isSolved() || U4.some((u) => heldRun(r.cube, u).isSolved()), 'Z leaves the cube solved');
    // Every case climbs the whole ladder on the model cube, whichever way round its setups end.
    for (const c of beginner) for (const spin of [0, 1, 2, 3]) {
      const x = rig(c.id, { done: ['watch'] }, spin);
      x.begin();
      for (let n = 0; n < 2 + NAMES_RUNS + CLEAN_RUNS; n++) x.run();
      x.run(); // parts take two: the parts, then all of it
      assert.ok(x.p.inHands && x.p.progress.done.length === STAGES.length, `${c.id} (${spin})`);
      assert.ok(reached(x.cube, c.goal), `${c.id}: step finished at the end`);
    }
    // A later step can be picked first, and the ladder carries on after the furthest one passed.
    const j = rig('oll-line');
    j.p.choose('picture'); j.begin();
    for (let n = 0; n < CLEAN_RUNS; n++) j.run();
    assert.ok(j.p.inHands);
    assert.equal(new Practice(by('oll-line'), caseHelp(by('oll-line')), { progress: { done: ['names'] } }).stage, 'picture');
  });

  test('ladder: from any cube the case is set up, and a run started over goes back the way it came', () => {
    Solver.initSolver();
    const r = rig('oll-pi', { done: ['watch'] }), p = r.p;
    r.cube.apply("R U F' L2 D B R' U2");
    r.begin();
    assert.equal(p.phase, 'preparing');
    const setup = scrambleTo(Solver, p.from, p.target);
    r.cube.turn('F', 1); // turned while the setup was worked out: ask again
    p.solved(setup, r.cube.toString(), r.now);
    assert.ok(p.phase === 'preparing' && p.from === r.cube.toString());
    p.solved(scrambleTo(Solver, p.from, p.target), r.cube.toString(), r.now);
    assert.equal(p.phase, 'setup');
    r.held(p.setup);
    assert.ok(p.phase === 'run' && holdTurn(r.cube.toString(), by('oll-pi')) === '', 'the solver\'s moves, named as held, put the case on the cube');
    const start = r.cube.toString();
    r.held('R U2 R');
    r.begin(); // "Start this step again" in the middle of the run
    assert.ok(p.undo && p.setup === "R' U2 R'", 'the turns made, undone');
    r.held(p.setup);
    assert.ok(p.phase === 'run' && r.cube.toString() === start);
    r.run();
    assert.equal(p.stage, 'parts');
    // The case is on the cube already: no setup at all.
    const again = rig('oll-pi', { done: ['watch'] });
    again.cube.s = start.split('');
    again.begin();
    assert.equal(again.p.phase, 'run');
  });

  // ---- The path, the daily session and the quiz ----
  const seeded = (n) => () => (n = (n * 1103515245 + 12345) % 2147483648) / 2147483648;
  const HANDS = { done: STAGES.map((x) => x.id), hands: '2026-03-01' };
  const inHands = (...ids) => Object.fromEntries(ids.map((id) => [id, HANDS]));

  test('explanations: Line and L say that the corners look different afterwards', () => {
    for (const id of ['oll-line', 'oll-l']) {
      const h = caseHelp(by(id));
      assert.ok(/corners look different/.test(h.after) && /normal/.test(h.after) && !/[—–;]/.test(h.after), id);
      assert.ok(sheetHtml(h).includes(h.after), `${id}: shown on the sheet`);
      // True on the cube: the algorithm turns corners, so a top that had all four yellow no longer has.
      const top = new Cube().apply(by(id).alg).toString();
      assert.ok([0, 2, 6, 8].some((i) => top[i] !== 'U'), `${id}: the corners change`);
    }
    assert.equal(caseHelp(by('oll-sune')).after, '');
  });

  test('due rule: clean reviews come back later and later, one with help comes back tomorrow a level lower', () => {
    assert.deepEqual(GAPS, [1, 2, 4, 7, 14, 30]);
    assert.equal(addDays('2026-01-31', 1), '2026-02-01');
    assert.equal(addDays('2026-12-30', 2), '2027-01-01');
    assert.equal(daysBetween('2026-12-30', '2027-01-06'), 7);
    assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), '2026-01-05', 'the day on the user\'s calendar');
    // Newly in the hands: due the next day, with nothing kept yet.
    assert.equal(dueDay(null, '2026-03-01'), '2026-03-02');
    assert.ok(!isDue(null, '2026-03-01', '2026-03-01') && isDue(null, '2026-03-01', '2026-03-02') && isDue(null, '2026-03-01', '2026-04-01'));
    assert.ok(!isDue(null, undefined, '2026-03-02'), 'a case that is not in the hands is never due');
    // Always clean, always on the day: 2, 4, 7, 14, 30, 30 days apart.
    let entry = null, day = '2026-03-02';
    const gaps = [];
    for (let i = 0; i < 6; i++) {
      entry = reviewed(entry, true, day);
      assert.equal(entry.last, day);
      gaps.push(daysBetween(day, entry.due));
      day = entry.due;
    }
    assert.deepEqual(gaps, [2, 4, 7, 14, 30, 30]);
    assert.equal(entry.level, 5);
    // With help: tomorrow, one level down, never below the first.
    assert.deepEqual(reviewed({ level: 4, due: '2026-05-01' }, false, '2026-05-03'), { level: 3, due: '2026-05-04', last: '2026-05-03' });
    assert.deepEqual(reviewed(null, false, '2026-05-03'), { level: 0, due: '2026-05-04', last: '2026-05-03' });
    assert.deepEqual(reviewed({ level: 3 }, true, '2026-05-03'), { level: 4, due: '2026-05-17', last: '2026-05-03' });
    assert.ok(isDue({ level: 2, due: '2026-05-04' }, '2026-03-01', '2026-05-04') && !isDue({ level: 2, due: '2026-05-04' }, '2026-03-01', '2026-05-03'));
    // A wrong answer in the quiz: tomorrow at the latest, level kept, never later than it was.
    assert.deepEqual(nudged({ level: 4, due: '2026-06-01', last: '2026-05-01' }, '2026-03-01', '2026-05-03'), { level: 4, due: '2026-05-04', last: '2026-05-01' });
    assert.equal(nudged({ level: 2, due: '2026-05-02' }, '2026-03-01', '2026-05-03').due, '2026-05-02', 'already due: left as it is');
    assert.deepEqual(nudged(null, '2026-05-03', '2026-05-03'), { level: 0, due: '2026-05-04' });
  });

  test('path: the 16 cases in learning order, one of them next, nothing locked', () => {
    assert.deepEqual(LEARN_PATH.map((c) => c.id), PATH);
    const fresh = pathState({});
    assert.deepEqual([fresh.next.id, fresh.hands, fresh.total], ['oll-line', 0, 16]);
    assert.deepEqual(fresh.cases.map((x) => x.state), ['next', ...Array(15).fill('ahead')]);
    // The next case moves on when the current one is in the hands.
    const one = pathState(inHands('oll-line'));
    assert.deepEqual([one.next.id, one.hands, one.cases[0].state, one.cases[1].state, one.cases[2].state], ['oll-l', 1, 'hands', 'next', 'ahead']);
    // Jumping ahead is free: a later case can be started or even in the hands, and "next" stays the first one that is not.
    const jumped = pathState({ ...inHands('oll-line', 'oll-sune'), 'pll-y': { done: ['watch'] }, 'oll-l': { done: ['watch', 'follow'] } });
    assert.equal(jumped.next.id, 'oll-l');
    assert.deepEqual(['oll-l', 'oll-dot', 'oll-sune', 'pll-y'].map((id) => jumped.cases.find((x) => x.c.id === id).state), ['next', 'ahead', 'hands', 'started']);
    assert.equal(jumped.hands, 2);
    const all = pathState(inHands(...PATH));
    assert.deepEqual([all.next, all.hands], [null, 16]);
  });

  test('daily session: what is due today, the longest overdue first', () => {
    const rungs = { ...inHands('oll-line', 'oll-l', 'oll-sune', 'pll-y'), 'oll-dot': { done: ['watch'] } };
    const reviews = { 'oll-l': { level: 2, due: '2026-03-20' }, 'oll-sune': { level: 1, due: '2026-03-05' }, 'pll-y': { level: 1, due: '2026-03-08' } };
    const plan = (today) => { const x = planDay({ path: LEARN_PATH, rungs, reviews, today }); return [x.fresh?.id, x.due.map((c) => c.id).join()]; };
    assert.deepEqual(plan('2026-03-01'), ['oll-dot', '']);
    assert.deepEqual(plan('2026-03-02'), ['oll-dot', 'oll-line']);
    assert.deepEqual(plan('2026-03-10'), ['oll-dot', 'oll-line,oll-sune,pll-y']);
    assert.deepEqual(plan('2026-03-20'), ['oll-dot', 'oll-line,oll-sune,pll-y,oll-l']);
    assert.deepEqual(planDay({ path: LEARN_PATH, rungs, reviews, today: '2026-03-01' }).hands.map((c) => c.id), ['oll-line', 'oll-l', 'oll-sune', 'pll-y']);
    const done = planDay({ path: LEARN_PATH, rungs: inHands(...PATH), today: '2026-03-01' });
    assert.deepEqual([done.fresh, done.due.length, done.hands.length], [null, 0, 16], 'everything in the hands, nothing due: nothing to do');
  });

  test('daily session: the new case first, then the reviews, and it ends at its time after a run', () => {
    const min = 60000, due = ['oll-line', 'pll-ua'].map(by);
    // The very first session: nothing in the hands, so it is the new case and nothing else.
    const first = new Daily({ fresh: by('oll-line'), minutes: 5, now: 0 });
    assert.deepEqual(first.next(SOLVED, 0), { kind: 'new', c: by('oll-line'), ready: false });
    assert.equal(first.next(SOLVED, 4 * min).kind, 'new', 'no reviews waiting: the new case has all the time');
    assert.deepEqual([first.next(SOLVED, 5 * min), first.over], [null, 'time']);
    // The new case gets in the hands before the time is up, and nothing else is due: done.
    const quick = new Daily({ fresh: by('oll-line'), minutes: 5, now: 0 });
    quick.next(SOLVED, 0); quick.freshDone();
    assert.deepEqual([quick.next(SOLVED, min), quick.over], [null, 'all']);
    // With reviews waiting the new case has its share of the time, then the reviews, then the new case again.
    const d = new Daily({ fresh: by('oll-dot'), due, minutes: 5, now: 1000 });
    assert.equal(d.planned, 2);
    assert.equal(d.next(SOLVED, 1000).kind, 'new');
    assert.equal(d.next(SOLVED, 1000 + 5 * min * FRESH_SHARE - 1).kind, 'new');
    const r1 = d.next(SOLVED, 1000 + 5 * min * FRESH_SHARE);
    assert.deepEqual([r1.kind, r1.c.id, r1.ready], ['review', 'oll-line', false]);
    assert.deepEqual(d.record(r1.c, true, null, '2026-03-02'), { level: 1, due: '2026-03-04', last: '2026-03-02' });
    const r2 = d.next(SOLVED, 1000 + 4 * min);
    assert.deepEqual([r2.kind, r2.c.id], ['review', 'pll-ua'], 'once the reviews have begun they are finished first');
    assert.deepEqual(d.record(r2.c, false, { level: 3, due: '2026-03-01' }, '2026-03-02'), { level: 2, due: '2026-03-03', last: '2026-03-02' });
    assert.equal(d.next(SOLVED, 1000 + 4.5 * min).kind, 'new', 'time left: back to the new case');
    assert.deepEqual([d.next(SOLVED, 1000 + 5 * min), d.over], [null, 'time']);
    assert.deepEqual(d.done.map((x) => [x.c.id, x.clean]), [['oll-line', true], ['pll-ua', false]]);
    // Whatever the clock says, the first thing is done: a session never ends before it began.
    const late = new Daily({ due, minutes: 5, now: 0 });
    assert.equal(late.next(SOLVED, 60 * min).kind, 'review');
    assert.deepEqual([late.next(SOLVED, 61 * min), late.over], [null, 'time']);
    // Reviews only, all done before the time is up.
    const short = new Daily({ due, minutes: 5, now: 0 });
    for (let i = 0; i < 2; i++) { const x = short.next(SOLVED, i * 1000); short.record(x.c, true, null, '2026-03-02'); }
    assert.deepEqual([short.next(SOLVED, 3000), short.over, short.queue.length], [null, 'all', 0]);
    // Nothing due and no new case: over before it starts.
    const none = new Daily({ minutes: 5 });
    assert.deepEqual([none.next(SOLVED, 0), none.over], [null, 'all']);
    // Free practice keeps no review dates.
    const free = new Daily({ due, free: true, random: seeded(3) });
    const f = free.next(SOLVED, 0);
    assert.equal(free.record(f.c, false, { level: 3, due: '2026-06-01' }, '2026-03-02'), null);
    assert.deepEqual(free.done.map((x) => x.entry), [null]);
  });

  test('daily session: cases follow each other on the cube as in a solve, so most reviews need no setup', () => {
    // One case from each step, in the order of a solve.
    const ids = (cases) => cases.map((c) => c.id).join();
    assert.equal(ids(chainOf(['pll-ua', 'oll-sune', 'oll-pi', 'pll-t', 'oll-l', 'pll-z'].map(by))), 'oll-l,oll-sune,pll-t,pll-ua');
    assert.equal(ids(chainOf(['pll-h', 'oll-t', 'oll-h'].map(by))), 'oll-t,pll-h');
    // How they sit: any way round, except that a case with several right holds starts as its picture when another follows.
    for (let seed = 1; seed < 40; seed++) {
      const spins = chainSpins(['oll-line', 'oll-h', 'pll-y', 'pll-z'].map(by), seeded(seed));
      assert.deepEqual(spins.slice(0, 3), [0, 0, 0]);
      assert.ok(spins[3] >= 0 && spins[3] < 4);
      assert.equal(chainSpins(['pll-h'].map(by), seeded(seed))[0], 0, 'every hold is right: no turn to find');
    }
    assert.ok(new Set(Array.from({ length: 40 }, (_, i) => chainSpins(['oll-sune'].map(by), seeded(i + 1))[0])).size === 4, 'a case alone sits every way round');
    // Every chain of four (and every shorter one): doing each case from the hold the app points to leaves the next one, and at the end the cube is done.
    const groups = LL_GOALS.map((g) => beginner.filter((c) => c.goal === g));
    const walk = (cube, chain, note) => {
      chain.forEach((c, i) => {
        assert.equal(onCube(cube.toString(), beginner)?.id, c.id, `${note}: ${c.id} shows, and no other case`);
        cube.apply(`z2 ${holdTurn(cube.toString(), c)} ${c.alg} z2`);
        assert.ok(reached(cube, c.goal), `${note}: ${c.id} finishes its step`);
        if (i === chain.length - 1) assert.equal(onCube(cube.toString(), beginner), null, `${note}: nothing left of these steps`);
      });
    };
    const rnd = seeded(7);
    let chains = 0;
    for (const a of [null, ...groups[0]]) for (const b of [null, ...groups[1]]) for (const c of [null, ...groups[2]]) for (const d of [null, ...groups[3]]) {
      const chain = [a, b, c, d].filter(Boolean);
      if (!chain.length) continue;
      chains++;
      const spins = chainSpins(chain, rnd), note = ids(chain);
      walk(new Cube(chainState(chain, spins)), chain, note);
      assert.ok(new Cube(chainState(chain, spins)).apply(`z2 ${chain.map((x, i) => `${"U' ".repeat(spins[i])}${x.alg}`).join(' ')} z2`).isSolved(), `${note}: a full chain ends on the solved cube`);
      // Without the solver: the algorithms backwards, from a cube that is solved up to a turn of the top.
      const cube = new Cube().apply(`z2 ${'U '.repeat(chains % 4)} z2`);
      for (const [f, q] of reported(chainAlg(chain, spins))) cube.turn(f, q);
      walk(cube, chain, `${note}, backwards`);
    }
    assert.equal(chains, 4 * 8 * 3 * 5 - 1);
    assert.equal(chainAlg([by('oll-sune')], [1]), setupAlg(by('oll-sune'), 1), 'one case alone: the setup the ladder uses');
  });

  /** A whole session on the model cube, with the real solver. `help`: ids that get a hint. `otherHold`: take the last right hold, not the first. */
  const playDay = (due, { seed = 1, help = [], start = '', otherHold = false } = {}) => {
    const cube = new Cube().apply(start), random = seeded(seed), d = new Daily({ due, minutes: 5, random, now: 0 }), log = [], ladderWrites = [];
    for (let step; (step = d.next(cube.toString(), 0));) {
      const c = step.c, progress = { ...HANDS, names: 2, picture: 5 };
      const p = new Practice(c, caseHelp(c), { progress: { ...progress }, onSave: () => {}, once: true, blind: true, random, route: () => d.route() });
      const held = (alg) => { for (const [f, q] of reported(alg)) { cube.turn(f, q); p.move(f, q, cube.toString(), 0); } };
      assert.equal(p.stage, 'picture', 'a review is the last stage of the ladder');
      p.prepare(cube.toString(), 0);
      assert.equal(p.phase === 'preparing', !step.ready, `${c.id}: no setup when it is on the cube already`);
      if (p.phase === 'preparing') p.solved(p.targets.map((t) => scrambleTo(Solver, p.from, t)), cube.toString(), 0);
      const setup = p.phase === 'setup' ? parseAlg(p.setup).length : 0;
      if (setup) held(p.setup);
      assert.ok(!p.shown, `${c.id}: not named or pictured`);
      if (p.phase === 'hold') { assert.ok(!p.holdHelp()); held(otherHold ? holdTurns(cube.toString(), c).at(-1) : p.turn); }
      assert.equal(p.phase, 'run');
      if (help.includes(c.id)) { p.hint(); assert.ok(p.shown && p.help().arrows, 'the hint names the case and shows the part'); }
      held(c.alg);
      assert.equal(p.phase, 'done', `${c.id}: one run, then the session decides`);
      assert.equal(p.last.clean, !help.includes(c.id));
      assert.deepEqual({ ...p.progress, picture: 5 }, progress, 'the ladder progress keeps its marks');
      log.push({ id: c.id, setup, short: !!p.short, kept: d.record(c, p.last.clean, null, '2026-03-02') });
    }
    return { log, d, cube, turns: log.reduce((n, x) => n + x.setup, 0) };
  };

  test('daily session: a whole session across both sets, one case with a hint, few turns between cases', () => {
    Solver.initSolver();
    const due = ['oll-sune', 'pll-ua', 'oll-line', 'pll-t', 'oll-pi', 'pll-h', 'oll-l', 'oll-bowtie'].map(by);
    const { log, d, turns } = playDay(due, { help: ['oll-pi'] });
    assert.deepEqual(log.map((x) => x.id).sort(), due.map((c) => c.id).sort(), 'every due case is reviewed once');
    assert.equal(d.over, 'all');
    for (const x of log) assert.deepEqual(x.kept, x.id === 'oll-pi' ? { level: 0, due: '2026-03-03', last: '2026-03-02' } : { level: 1, due: '2026-03-04', last: '2026-03-02' }, x.id);
    assert.equal(log.slice(0, 4).map((x) => x.id).join(), 'oll-line,oll-sune,pll-t,pll-ua', 'the first four meet as in a solve');
    assert.deepEqual(log.slice(1, 4).map((x) => x.setup), [0, 0, 0], 'and three of them need no setup at all');
    assert.ok(log.filter((x) => !x.setup).length >= 4, 'at least half of the reviews start with the case on the cube');
    assert.ok(turns / due.length <= 8, `setup turns per reviewed case: ${(turns / due.length).toFixed(1)}`);
    // The algorithm backwards alone would cost its own length every time.
    const backwards = due.reduce((n, c) => n + parseAlg(c.alg).length, 0);
    assert.ok(turns < backwards * 0.8, `${turns} setup turns, against ${backwards} with every algorithm backwards`);
    // One case alone on a solved cube: its algorithm backwards, no solver setup longer than that.
    const one = playDay([by('oll-sune')]);
    assert.ok(one.log[0].short && one.log[0].setup <= 8);
    // From a scrambled cube, and taking the other right hold where there is one: still every case once, and the cube ends with the last layer done.
    const messy = playDay(due, { seed: 5, start: "R U F' L2 D B R' U2 F D2", otherHold: true });
    assert.deepEqual(messy.log.map((x) => x.id).sort(), due.map((c) => c.id).sort());
    assert.ok(messy.cube.phases('U').f2l, 'the first two layers are whole again');
  });

  // The picture of a quiz question, as `look` gives it for a case.
  const seen = (state) => {
    const side = (x) => state.slice('URFDLB'.indexOf(x) * 9, 'URFDLB'.indexOf(x) * 9 + 3);
    return { U: state.slice(0, 9), F: side('F'), R: side('R'), B: side('B'), L: side('L') };
  };
  const SIDES4 = [...'FRBL'];
  // What each "spot it" line claims, as a check on the picture. True whichever way the top is turned.
  const yellowEdges = (v) => [1, 3, 5, 7].filter((i) => v.U[i] === 'U');
  const yellowCorners = (v) => [0, 2, 6, 8].filter((i) => v.U[i] === 'U');
  const pairSides = (v) => SIDES4.filter((x) => v[x][0] === 'U' && v[x][2] === 'U');
  const lightSides = (v) => SIDES4.filter((x) => v[x][0] === v[x][2]);
  const doneSides = (v) => SIDES4.filter((x) => v[x][0] === v[x][1] && v[x][1] === v[x][2]);
  // The colour of a side is the colour its two corners show (the corners are in place in the edge step).
  const edgeGoes = (v) => SIDES4.map((x, i) => SIDES4.findIndex((y) => v[y][0] === v[x][1]) - i).map((n) => (n + 4) % 4);
  const sideBySide = (list) => list.length === 2 && list[0] + list[1] !== 8; // top corners 0,2,6,8: diagonal pairs add up to 8
  const others = (v) => SIDES4.flatMap((x) => [0, 2].filter((i) => v[x][i] === 'U').map(() => x));
  const SPOT = {
    'oll-line': (v) => ['1,7', '3,5'].includes(yellowEdges(v).join()),
    'oll-l': (v) => yellowEdges(v).length === 2 && !['1,7', '3,5'].includes(yellowEdges(v).join()),
    'oll-dot': (v) => yellowEdges(v).length === 0 && v.U[4] === 'U',
    'oll-sune': (v) => yellowCorners(v).length === 1,
    'oll-antisune': (v) => yellowCorners(v).length === 1,
    'oll-h': (v) => yellowCorners(v).length === 0 && ['F,B', 'R,L'].includes(pairSides(v).join()),
    'oll-pi': (v) => yellowCorners(v).length === 0 && pairSides(v).length === 1,
    'oll-headlights': (v) => sideBySide(yellowCorners(v)) && pairSides(v).length === 1,
    'oll-t': (v) => sideBySide(yellowCorners(v)) && pairSides(v).length === 0 && ['F,B', 'R,L'].includes(others(v).join()),
    'oll-bowtie': (v) => yellowCorners(v).length === 2 && !sideBySide(yellowCorners(v)),
    'pll-y': (v) => lightSides(v).length === 0,
    'pll-t': (v) => lightSides(v).length === 1,
    'pll-ua': (v) => lightSides(v).length === 4 && doneSides(v).length === 1,
    'pll-ub': (v) => lightSides(v).length === 4 && doneSides(v).length === 1,
    'pll-h': (v) => lightSides(v).length === 4 && doneSides(v).length === 0 && edgeGoes(v).every((n) => n === 2),
    'pll-z': (v) => lightSides(v).length === 4 && doneSides(v).length === 0 && edgeGoes(v).every((n) => n === 1 || n === 3),
  };
  const everyPicture = () => beginner.flatMap((c) => [0, 1, 2, 3].flatMap((spin) => (c.kind === 'pll' ? [0, 1, 2, 3] : [0]).map((shift) => question(c, spin, shift))));

  test('quiz: every picture shows its case and no other, for all 16 cases at all four top positions', () => {
    const all = everyPicture();
    assert.equal(all.length, 10 * 4 + 6 * 16);
    for (const q of all) {
      const note = `${q.c.id} at ${q.spin}`, cube = new Cube().apply(`z2 ${q.moves} z2`).toString();
      assert.equal(q.state, new Cube().apply(q.moves).toString());
      assert.deepEqual(beginner.filter((c) => holdTurn(cube, c) !== null).map((c) => c.id), [q.c.id], `${note}: the answer is this case and only this one`);
      assert.deepEqual(q.choices.map((c) => c.id), beginner.filter((c) => c.goal === q.c.goal).map((c) => c.id), `${note}: the choices are the cases of its step`);
      assert.ok(q.choices.length >= 2 && q.choices.some((c) => c.id === q.c.id));
      // What "spot it" says is true for the picture as shown, and for no other choice unless the two share their first look.
      assert.ok(SPOT[q.c.id](seen(q.state)), `${note}: "${q.help.spot}"`);
      for (const other of q.choices) {
        if (other.id !== q.c.id && caseHelp(other).spot !== q.help.spot) assert.ok(!SPOT[other.id](seen(q.state)), `${note}: does not look like ${other.id}`);
      }
    }
    // Cases that share a first look are the two pairs told apart by the second look.
    const twins = beginner.filter((c) => beginner.some((o) => o !== c && o.goal === c.goal && caseHelp(o).spot === caseHelp(c).spot)).map((c) => c.id);
    assert.deepEqual(twins, ['oll-sune', 'oll-antisune', 'pll-ua', 'pll-ub']);
  });

  test('quiz: the right way to hold it is right, and the picture after the turn is the hold the text describes', () => {
    assert.deepEqual(TURNS.map(turnWords), ['It is right already', 'Turn the top once to the left', 'Turn the top once to the right', 'Turn the top half way round']);
    const steps = { '': 0, U: 1, U2: 2, "U'": 3 };
    for (const q of everyPicture()) {
      const c = q.c, note = `${c.id} at ${q.spin}`;
      assert.ok(q.turns.length > 0, `${note}: there is a right answer`);
      assert.deepEqual(TURNS.filter((t) => holdsOf(c).includes((q.spin + steps[t]) % 4)).sort(), [...q.turns].sort(), `${note}: the right turns are the ones that reach a hold`);
      for (const t of TURNS) {
        // Right means: from there the algorithm finishes its step. Wrong means it does not.
        const works = reached(new Cube().apply(`z2 ${q.moves} ${t} ${c.alg} z2`), c.goal);
        assert.equal(works, q.turns.includes(t), `${note}: ${turnWords(t)}`);
        assert.equal(holdFeedback(q, t).right, works);
      }
      for (const t of q.turns) {
        const v = seen(turned(q, t)), marks = q.help.mark.map((m) => v[m[0]][m[1]]);
        const fb = holdFeedback(q, t);
        assert.ok(fb.turn === t && fb.lines[0] === q.help.hold);
        if (c.kind === 'oll') assert.ok(marks.every((x) => x === 'U'), `${note}: the marked stickers are yellow in the hold`);
        // The second look of the twins, as their texts put it.
        if (c.id === 'oll-sune') assert.ok(v.U[6] === 'U' && v.F[2] === 'U' && v.R[0] !== 'U', `${note}: corner front left, front right faces you`);
        if (c.id === 'oll-antisune') {
          assert.ok(v.U[2] === 'U' && v.F[0] === 'U', `${note}: corner back right, front left faces you`);
          const w = seen(turned(q, `${t} U2`)); // the yellow corner brought to the front left, as the "which one is it" line says
          assert.ok(w.U[6] === 'U' && w.R[0] === 'U' && w.F[2] !== 'U', `${note}: yellow to the right`);
        }
        if (c.id === 'oll-pi') assert.ok(pairSides(v).join() === 'L', `${note}: pair on the left`);
        if (c.id === 'oll-h') assert.ok(pairSides(v).join() === 'F,B', `${note}: pairs front and back`);
        if (c.id === 'oll-headlights') assert.ok(pairSides(v).join() === 'F' && yellowCorners(v).join() === '0,2', `${note}: headlights face you`);
        if (c.id === 'oll-t') assert.ok(yellowCorners(v).join() === '2,8', `${note}: corners on the right`);
        if (c.id === 'oll-bowtie') assert.ok(yellowCorners(v).join() === '2,6' && v.F[2] === 'U', note);
        if (c.id === 'oll-line') assert.ok(yellowEdges(v).join() === '3,5', `${note}: the line lies flat`);
        if (c.id === 'oll-l') assert.ok(yellowEdges(v).join() === '5,7', `${note}: edges at the front and on the right`);
        if (c.id === 'pll-t') assert.ok(lightSides(v).join() === 'L', `${note}: headlights on the left`);
        if (c.id === 'pll-ua') assert.ok(doneSides(v).join() === 'B' && v.F[1] === v.R[0], `${note}: done side at the back, front edge has the colour of the right side`);
        if (c.id === 'pll-ub') assert.ok(doneSides(v).join() === 'B' && v.F[1] === v.L[0], `${note}: done side at the back, front edge has the colour of the left side`);
        if (c.id === 'pll-z') assert.ok(v.F[1] === v.R[0], `${note}: front edge has the colour of the right side`);
      }
      // A wrong answer is told the easiest right turn, in the words of the hold check.
      const wrong = TURNS.find((t) => !q.turns.includes(t));
      if (wrong !== undefined) {
        const fb = holdFeedback(q, wrong), best = q.turns[0];
        assert.ok(!fb.right && fb.turn === best && fb.head === `Not quite. ${best ? holdSay(best) : 'It is right already.'}`, note);
      } else assert.ok(/^Any way round/.test(q.help.hold), `${note}: every answer is right only where the text says so`);
    }
  });

  test('quiz: what is said about an answer, the round and its summary', () => {
    const text = (f) => [f.head, ...f.lines].join(' ');
    for (const q of everyPicture().filter((x) => x.spin === 1)) {
      const yes = caseFeedback(q, q.c.id);
      assert.ok(yes.right && yes.head === `Yes, ${q.c.name}.` && yes.lines.join() === q.help.spot);
      for (const other of q.choices.filter((c) => c.id !== q.c.id)) {
        const no = caseFeedback(q, other.id);
        assert.ok(!no.right && no.head === `Not this one. It is ${q.c.name}.` && no.lines.length === 2 && no.lines[0].includes(q.help.spot), `${q.c.id} taken for ${other.id}`);
        assert.ok(!/[—–;]/.test(text(no)) && !/undefined/.test(text(no)));
      }
    }
    assert.match(text(caseFeedback(question(by('oll-antisune'), 2), 'oll-sune')), /Yellow towards you is Sune, yellow to the right is Antisune\./);
    assert.match(text(caseFeedback(question(by('pll-ub'), 3, 1), 'pll-ua')), /Once you hold it the right way: Done side at the back\. The front edge has the colour of the left side\. If the front edge has the colour of the right side, it is Ua\./);
    assert.match(text(caseFeedback(question(by('oll-pi'), 3), 'oll-h')), /Pi: No yellow corner on top\. Only one side shows a pair of yellow stickers\. H: No yellow corner/);
    assert.equal(holdFeedback(question(by('oll-line'), 1), 'U').lines[1], 'The other way round works as well.');
    assert.equal(holdFeedback(question(by('oll-dot'), 1), 'U2').lines.length, 1);
    assert.equal(holdFeedback(question(by('oll-sune'), 0), '').head, 'Yes, nothing to turn.');
    // The pool: the cases that have been started, filled up to three from the start of the path.
    const pool = (rungs) => quizPool(rungs).map((c) => c.id).join();
    assert.equal(pool({}), 'oll-line,oll-l,oll-dot');
    assert.equal(pool({ 'pll-y': { done: ['watch'] } }), 'pll-y,oll-line,oll-l,oll-dot');
    assert.equal(pool({ ...inHands('oll-line', 'oll-sune'), 'oll-l': { done: ['watch'] }, 'pll-h': { done: [] } }), 'oll-line,oll-l,oll-sune');
    // A round: ten pictures from the pool, mixed, never the same case twice running, every top position coming up.
    for (let seed = 1; seed < 30; seed++) {
      const cases = [by('oll-line'), by('oll-sune'), by('pll-ua')], round = buildRound(cases, seeded(seed));
      assert.equal(round.length, ROUND);
      assert.ok(round.every((q, i) => cases.includes(q.c) && q.c !== round[i - 1]?.c));
      assert.ok(cases.every((c) => round.filter((q) => q.c === c).length >= 3), 'each case comes up about as often');
    }
    assert.equal(new Set(Array.from({ length: 30 }, (_, i) => buildRound([by('oll-l')], seeded(i + 1), 4).map((q) => q.spin)).flat()).size, 4);
    const round = buildRound([by('oll-line'), by('oll-sune')], seeded(2), 4);
    const res = roundResult(round, [{ caseRight: true, holdRight: true }, { caseRight: false, holdRight: true }, { caseRight: true, holdRight: false }, { caseRight: true, holdRight: true }]);
    assert.deepEqual([res.clean, res.of, res.again.map((c) => c.id).sort().join()], [2, 4, 'oll-line,oll-sune']);
  });
}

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
