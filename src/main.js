import { GanLink } from './gan.js';
import { Session } from './session.js';
import { TimerTab } from './timerTab.js';
import { HistoryTab } from './historyTab.js';
import { LearnTab } from './learnTab.js';
import { ReverseDrill, MuscleDrill, AlgDrill } from './drills.js';
import { glow, hold } from './ui.js';
import { TRAIN_LABEL } from './stats.js';
import { initUpdates } from './update.js';
import { SettingsTab } from './settingsTab.js';
import { validHold } from './hold.js';
import { game } from './game.js';
import { AchievementsTab } from './achievementsTab.js';
import '@fontsource-variable/fredoka';
import '@fontsource-variable/nunito';
import { settings, solves, cubeMac } from './store.js';
import { warmUpSolver } from './solver.js';
import { warmUpCross } from './cross.js';
import { MoveVoice } from './speech.js';

const $ = (s) => document.querySelector(s);
let list = solves.all();
let cfg = settings.get();
/** Take the hold (top, front, turned over for solving) from the settings; true if it changed. */
function applyHold() {
  const next = { ...validHold(cfg.holdTop, cfg.holdFront), flip: !!cfg.holdFlip };
  const changed = next.top !== hold.top || next.front !== hold.front;
  Object.assign(hold, next);
  return changed;
}
applyHold();
const voice = new MoveVoice(); // says each turn aloud when switched on in Preferences
let timer = null; // assigned below; session and link callbacks can fire before that

const saveSolve = (record) => {
  const prev = list;
  list = solves.add(record);
  const pb = game.solve(record, prev);
  timer.showSolve(record, pb);
  if (activeView === 'history') historyTab.render();
};

// ---------- Cube connection ----------

const pill = $('#conn-pill'), connText = $('#conn-text'), connectBtn = $('#connect-btn');
let battery = null, wantConnected = false, retryTimer = null;

function askMac(name) {
  const dlg = $('#mac-dialog');
  dlg.querySelector('h2').textContent = `One more step for ${name}`;
  dlg.querySelector('input').value = '';
  dlg.showModal();
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => {
      const v = dlg.querySelector('input').value.trim();
      resolve(dlg.returnValue === 'ok' && /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(v) ? v.toUpperCase() : null);
    }, { once: true });
  });
}

const link = new GanLink({
  askMac,
  onStatus({ state, name, error, detail }) {
    pill.className = 'pill ' + state;
    document.querySelector('.side-bottom').classList.toggle('offline', state !== 'connected');
    connText.textContent = state === 'connected' ? name + (battery != null ? ` · ${battery}%` : '')
      : state === 'connecting' ? detail || 'Looking for your cube…' : error ? friendlyError(error) : 'Not connected';
    connectBtn.textContent = state === 'connected' ? 'Disconnect' : 'Connect cube';
    connectBtn.disabled = state === 'connecting';
    if (state === 'connected') sessionStorage.setItem('connectedOnce', '1');
    if (state === 'disconnected' && wantConnected) scheduleRetry();
    timer?.render();
    liveViews[activeView]?.render();
  },
  onEvent(e) {
    if (e.type === 'MOVE') {
      if (cfg.speakMoves) voice.say(e.move);
      // The CFOP session owns the live cube model; other views just read it.
      if (activeView === 'cfop') {
        session.move(e);
        timer.animate(e);
      } else {
        session.cube.turn(e.move[0], e.direction ? 3 : 1);
        liveViews[activeView]?.onMove(e);
        stale = true;
      }
    } else if (e.type === 'FACELETS') {
      if (pendingSync || session.mode !== 'solving') {
        pendingSync = false;
        if (e.facelets !== session.cube.toString()) {
          session.sync(e.facelets);
          for (const d of Object.values(liveViews)) d.resync();
        }
      }
    } else if (e.type === 'BATTERY') {
      battery = e.batteryLevel;
      connText.textContent = `${link.conn?.deviceName ?? 'Cube'} · ${battery}%`;
    }
  },
});
let pendingSync = false;
let stale = false; // cube turned outside the CFOP view: its scramble needs redoing

/** What to tell the user when connecting fails: plain words, and what to do next. */
function friendlyError(msg) {
  console.warn('Cube connection failed:', msg);
  if (/cancel|NotFound|No device/i.test(msg)) return 'No cube found. Give it a turn to wake it up.';
  if (/MAC/i.test(msg)) return 'Setup not finished. Press Connect cube to try again.';
  if (/bluetooth|adapter|powered/i.test(msg)) return 'Please switch on Bluetooth on your Mac.';
  return "Couldn't connect. Press Connect cube to try again.";
}

// Web Bluetooth needs a user gesture; the main process can grant one so the
// app can (re)connect by itself.
async function connect(auto = false) {
  wantConnected = true;
  clearTimeout(retryTimer);
  if (auto && window.native) await window.native.connectWithGesture();
  else await link.connect();
}
window.__connectCube = () => link.connect();

function scheduleRetry() {
  clearTimeout(retryTimer);
  if (cfg.autoConnect && window.native) retryTimer = setTimeout(() => connect(true), 4000);
}

connectBtn.onclick = async () => {
  if (!link.connected) return connect();
  if (!(await confirmDisconnect())) return;
  wantConnected = false;
  link.disconnect();
};

function confirmDisconnect() {
  const dlg = $('#disconnect-dialog');
  $('#disconnect-text').textContent = session.mode === 'solving'
    ? 'A solve is in progress and will be lost.'
    : 'The app stops tracking your turns, and won’t reconnect by itself while the app is open.';
  dlg.showModal();
  return new Promise((resolve) => dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true }));
}

// ---------- Session & tabs ----------

const session = new Session({
  inspection: cfg.inspection,
  onChange: () => timer?.render(),
  onSolve: saveSolve,
});

const actions = {
  sync: () => { pendingSync = true; link.send('REQUEST_FACELETS'); },
  markSolved: () => {
    link.send('REQUEST_RESET');
    session.markSolved();
    for (const d of Object.values(liveViews)) d.resync();
  },
  setTraining: (training) => { showView('cfop', training); },
};
$('#sync-btn').onclick = actions.sync;
$('#solved-btn').onclick = actions.markSolved;

timer = new TimerTab($('#tab-timer'), {
  session,
  getSolves: () => list,
  isConnected: () => link.connected,
  onManualSolve: saveSolve,
  actions,
});

const historyTab = new HistoryTab($('#tab-history'), {
  getSolves: () => list,
  update: (id, patch) => { solves.update(id, patch); list = solves.all(); timer.render(); },
  remove: (id) => { solves.remove(id); list = solves.all(); timer.render(); },
});
const learn = new LearnTab($('#tab-learn'), {
  practise: (id, setId) => { showView('algs'); drillViews.algs.practise(id, setId); },
  time: (id, setId) => { showView('algs'); drillViews.algs.practise(id, setId, { timed: true }); },
  train: (step) => showView('cfop', step),
  getCube: () => session.cube,
  isConnected: () => link.connected,
});
const achievements = new AchievementsTab($('#tab-achievements'));

// Player card: level ring, title, XP, streak and today's goal.
game.getSolves = () => list;
game.quietCheck();
// The level card sits at the top of the open page's right panel. Pages without
// one (Achievements, Preferences) do not show it.
function placePlayer(section) {
  let col = document.querySelector(`#tab-${section} > [class$="-layout"]`)?.lastElementChild;
  if (col && !col.classList.contains('panel')) { // a single card: give it a column to share
    const wrap = document.createElement('div');
    wrap.className = 'panel sticky-col';
    col.replaceWith(wrap);
    wrap.append(col);
    col = wrap;
  }
  (col || $('#player-home')).prepend($('#player'));
}
function renderPlayer(sum = game.summary()) {
  $('#player').innerHTML = `
    <div class="level-badge" style="--p:${sum.into / sum.need}"><span>${sum.level}</span></div>
    <div class="player-info">
      <b>${sum.title}</b>
      <div class="xp-bar"><i style="width:${(sum.into / sum.need) * 100}%"></i></div>
      <span>${sum.into} / ${sum.need} XP</span>
    </div>
    <div class="player-chips">
      <span class="chip flame ${sum.streak ? '' : 'cold'}" title="Days in a row">🔥 ${sum.streak}</span>
      <span class="chip goal" title="Today's goal: ${sum.goal} activities"><i style="width:${Math.min(1, sum.today / sum.goal) * 100}%"></i>${Math.min(sum.today, sum.goal)}/${sum.goal}</span>
    </div>`;
  if (activeView === 'achievements') achievements.render();
}
game.onChange(renderPlayer);

const drillOpts = { getCube: () => session.cube, isConnected: () => link.connected };
const drillViews = {
  reverse: new ReverseDrill($('#tab-reverse'), drillOpts),
  muscle: new MuscleDrill($('#tab-muscle'), drillOpts),
  algs: new AlgDrill($('#tab-algs'), drillOpts),
};
// Every view that follows the turns of the cube: the drills, and Learn while a case is practised.
const liveViews = { ...drillViews, learn };

// ---------- Settings page ----------

const settingsTab = new SettingsTab($('#tab-settings'), {
  get: () => cfg,
  set(patch) {
    settings.set(patch);
    cfg = settings.get();
    applyTheme();
    session.inspection = cfg.inspection;
    if (!cfg.speakMoves) voice.stop();
    else if ('speakMoves' in patch) voice.warmUp();
    // Drills written for the hold (finger tricks) start over in the new one.
    if (applyHold()) for (const d of Object.values(drillViews)) d.resync();
    timer.render();
    liveViews[activeView]?.render();
  },
});

// ---------- Sidebar navigation ----------

let activeView = null, lastView = 'cfop';
let lastStep = 'cross'; // the CFOP step the "CFOP steps" entry opens
function showView(view, training) {
  if (view === 'cfop' && session.mode === 'solving' && training && training !== session.training) return;
  const prev = activeView;
  activeView = view;
  glow.clear();
  liveViews[prev]?.hide();
  timer.active = view === 'cfop';
  const section = view === 'cfop' ? 'timer' : view;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.id === 'tab-' + section));
  const now = training || session.training;
  if (view === 'cfop' && now !== 'full') lastStep = now;
  document.querySelectorAll('.side-nav [data-view]').forEach((b) => b.classList.toggle('active',
    b.dataset.view === view && (view !== 'cfop' || ('steps' in b.dataset ? now !== 'full' : b.dataset.train === now))));
  if (view === 'cfop') {
    if (training && training !== session.training) {
      settings.set({ training });
      cfg = settings.get();
      session.setTraining(training);
      stale = false;
    } else if (stale && session.mode !== 'solving') {
      session.fresh();
      stale = false;
    }
    timer.view.setState(session.cube.toString());
    timer.render();
  }
  placePlayer(section);
  $('#cfop-current').textContent = view === 'cfop' && session.training !== 'full' ? TRAIN_LABEL[session.training] : '';
  if (view === 'learn') learn.render();
  liveViews[view]?.show();
  if (view === 'history') historyTab.render();
  if (view === 'achievements') achievements.render();
  if (view === 'settings') settingsTab.render();
  document.querySelector('#player').classList.toggle('active', view === 'achievements');
  $('#settings-btn').classList.toggle('on', view === 'settings');
  if (view === 'settings') lastView = prev && prev !== 'settings' ? prev : lastView;
  else settings.set({ view }); // the app reopens on the last practice view, not on Settings
}
for (const el of [document.querySelector('.side-nav'), $('#player')]) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (b) showView(b.dataset.view, 'steps' in b.dataset ? lastStep : b.dataset.train);
  });
}
document.addEventListener('open-step', (e) => showView('cfop', e.detail)); // a drill page sends you to a timed step
// The CFOP entry opens a menu beside the sidebar. The sidebar scrolls, so the
// menu is placed on the window instead; it closes once something is picked.
const cfopMenu = $('#cfop-menu'), flyout = cfopMenu.querySelector('.flyout');
function placeFlyout() {
  cfopMenu.classList.remove('shut');
  const r = cfopMenu.getBoundingClientRect();
  flyout.style.left = `${r.right - 4}px`;
  flyout.style.top = `${Math.max(8, Math.min(r.top - 10, innerHeight - flyout.offsetHeight - 8))}px`;
}
cfopMenu.addEventListener('mouseenter', placeFlyout);
cfopMenu.addEventListener('focusin', placeFlyout);
flyout.addEventListener('click', () => { cfopMenu.classList.add('shut'); document.activeElement?.blur(); });
session.setTraining(cfg.training);
renderPlayer();
showView(cfg.view || 'cfop', cfg.training);

// ---------- Theme ----------

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const dark = cfg.theme === 'dark' || (cfg.theme === 'system' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
darkQuery.addEventListener('change', applyTheme);
applyTheme();

// ---------- Settings ----------

// The gear opens Settings; pressing it again goes back to where you were.
$('#settings-btn').onclick = () => showView(activeView === 'settings' ? lastView : 'settings');
$('#forget-mac-btn').onclick = (e) => { cubeMac.clear(); e.target.textContent = 'Cube forgotten'; };
$('#export-btn').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(list, null, 1)], { type: 'application/json' }));
  a.download = `speedcuberx-solves-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
};
/** A solve from an imported file: plain id, real time and date, and no markup anywhere in it. */
function validSolve(s) {
  return s && typeof s === 'object' && /^[\w-]{1,40}$/.test(s.id) && Number.isFinite(s.time) && s.time > 0
    && !Number.isNaN(Date.parse(s.date)) && [undefined, null, '+2', 'DNF'].includes(s.penalty)
    && !/[<>]/.test(JSON.stringify(s));
}
$('#import-btn').onclick = () => {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json' });
  input.onchange = async () => {
    try {
      const incoming = JSON.parse(await input.files[0].text());
      const ids = new Set(list.map((s) => s.id));
      const merged = list.concat(incoming.filter((s) => validSolve(s) && !ids.has(s.id)))
        .sort((a, b) => a.date.localeCompare(b.date));
      solves.save(merged);
      list = merged;
      timer.render();
      $('#import-btn').textContent = `${merged.length - ids.size} solves added`;
    } catch {
      $('#import-btn').textContent = "Couldn't read that file";
    }
  };
  input.click();
};

initUpdates(cfg.autoUpdate);
if (cfg.speakMoves) voice.warmUp();
warmUpSolver();
warmUpCross();
if (cfg.autoConnect && window.native) connect(true);

// Dev only: drive the app without a cube, e.g. __debug.fakeCube() then __debug.turns("R U R' U'").
if (import.meta.env.DEV) {
  let t = 0;
  window.__debug = {
    session, link, learn, drills: drillViews,
    fakeCube() {
      link.conn = { deviceName: 'Test cube', sendCubeCommand: async () => {}, disconnect: async () => {} };
      link.onStatus({ state: 'connected', name: 'Test cube' });
    },
    turns(alg, gap = 120) {
      for (const m of alg.split(' ').filter(Boolean)) {
        const reps = m.endsWith('2') ? 2 : 1;
        for (let r = 0; r < reps; r++) {
          t += gap;
          link.onEvent({ type: 'MOVE', move: m[0] + (m.endsWith("'") ? "'" : ''), face: 'URFDLB'.indexOf(m[0]),
            direction: m.endsWith("'") ? 1 : 0, localTimestamp: performance.now(), cubeTimestamp: t });
        }
      }
    },
  };
}
