// Updates from the app's GitHub releases.
//
// The app is not signed with an Apple developer certificate, so Electron's
// own updater (Squirrel) refuses to work. Instead: ask GitHub for the latest
// release, download its zip, check it against the checksum GitHub publishes,
// unpack it in a temp folder, and swap the app bundle once
// this process has exited (on quit, or right away with "Restart to update").
const { app, BrowserWindow, ipcMain } = require('electron');
const { spawn, execFile } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { finished } = require('node:stream/promises');
const { promisify } = require('node:util');

const run = promisify(execFile);

const REPO = 'mfurqanliaqat/SpeedCuber356';
const APP_ID = 'com.madmanapps.speedcuber356';
const ASSET = new RegExp(`-mac-${process.arch}\\.zip$`);
const HEADERS = { 'User-Agent': 'SpeedCuber356' };

let status = { state: 'idle' };
let staged = null; // { version, app, dir }: unpacked and ready to swap in
let busy = null;
let applied = false;

function set(next) {
  status = { current: app.getVersion(), ...next };
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update-status', status);
  return status;
}

/** True if version `a` is newer than `b` (plain x.y.z numbers). */
function newer(a, b) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

/** The .app this process runs from, or null when run from the source code. */
function bundlePath() {
  if (!app.isPackaged) return null;
  const bundle = path.resolve(process.execPath, '..', '..', '..');
  return bundle.endsWith('.app') ? bundle : null;
}

/** Why a found update cannot be installed here, or null if it can. */
function blocker(asset) {
  const bundle = bundlePath();
  if (!bundle) return 'Updates are switched off in this development copy.';
  if (bundle.includes('/AppTranslocation/')) return 'To install it, move SpeedCuber356 to your Applications folder and open it again.';
  if (!asset) return "It isn't available for this Mac yet.";
  try {
    fs.accessSync(path.dirname(bundle), fs.constants.W_OK);
  } catch {
    return 'To install it, move SpeedCuber356 to your Applications folder and open it again.';
  }
  return null;
}

async function latest() {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { ...HEADERS, Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const rel = await res.json();
  return { version: String(rel.tag_name).replace(/^v/, ''), asset: (rel.assets || []).find((a) => ASSET.test(a.name)) };
}

/** The Apple developer team that signed `bundle`, or null if it is not signed by one. */
async function teamOf(bundle) {
  try {
    const { stderr } = await run('/usr/bin/codesign', ['-dv', bundle]);
    const team = /^TeamIdentifier=(.+)$/m.exec(stderr)?.[1];
    return team && team !== 'not set' ? team : null;
  } catch {
    return null;
  }
}

const plist = async (bundle, key) =>
  (await run('/usr/bin/plutil', ['-extract', key, 'raw', path.join(bundle, 'Contents', 'Info.plist')])).stdout.trim();

/** Download, verify and unpack the release; leaves it in `staged`. */
async function stage(version, asset) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'speedcuber356-update-'));
  try {
    const zip = path.join(dir, 'update.zip');
    const res = await fetch(asset.browser_download_url, { headers: HEADERS });
    if (!res.ok) throw new Error(`the download answered ${res.status}`);
    const hash = createHash('sha256'), out = fs.createWriteStream(zip);
    let got = 0, shown = -1;
    for await (const chunk of res.body) {
      hash.update(chunk);
      got += chunk.length;
      if (!out.write(chunk)) await once(out, 'drain');
      const percent = Math.min(100, Math.floor((got / asset.size) * 100));
      if (percent !== shown) set({ state: 'downloading', version, percent: (shown = percent) });
    }
    out.end();
    await finished(out);
    if (got !== asset.size) throw new Error('the download was cut short');
    const want = /^sha256:([0-9a-f]{64})$/.exec(asset.digest || '');
    if (!want) throw new Error('the release has no checksum to verify the download');
    if (hash.digest('hex') !== want[1]) throw new Error('the download does not match its checksum');

    const unpacked = path.join(dir, 'new');
    await run('/usr/bin/ditto', ['-x', '-k', zip, unpacked]);
    fs.rmSync(zip);
    const fresh = path.join(unpacked, path.basename(bundlePath()));
    if (!fs.existsSync(fresh)) throw new Error('the download does not contain the app');
    if ((await plist(fresh, 'CFBundleIdentifier')) !== APP_ID || (await plist(fresh, 'CFBundleShortVersionString')) !== version) {
      throw new Error('the download is not the expected app version');
    }
    // A signed app only accepts an update with an intact signature from the same developer.
    const team = await teamOf(bundlePath());
    if (team) {
      await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', fresh]);
      if ((await teamOf(fresh)) !== team) throw new Error('the download is signed by someone else');
    }
    staged = { version, app: fresh, dir };
  } catch (err) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

/** Look for a newer release and, where it can be installed, get it ready. */
function check() {
  if (busy) return busy;
  busy = (async () => {
    try {
      if (staged) return set({ state: 'ready', version: staged.version });
      set({ state: 'checking' });
      const { version, asset } = await latest();
      if (!newer(version, app.getVersion())) return set({ state: 'none' });
      const note = blocker(asset);
      if (note) return set({ state: 'available', version, note });
      await stage(version, asset);
      return set({ state: 'ready', version });
    } catch (err) {
      console.log('Update failed:', err.message); // the window only shows a plain message
      return set({ state: 'error' });
    } finally {
      busy = null;
    }
  })();
  return busy;
}

/**
 * Swap the app bundle for the staged one as soon as this process is gone.
 * A small shell script outlives the app to do it; if the new bundle cannot be
 * moved in, the old one is put back.
 */
function apply(relaunch = false) {
  const target = bundlePath();
  if (!staged || !target || applied) return false;
  applied = true;
  const script = `
while kill -0 "$APP_PID" 2>/dev/null; do sleep 0.2; done
if mv "$TARGET" "$OLD"; then
  if mv "$NEW" "$TARGET"; then rm -rf "$DIR"; else mv "$OLD" "$TARGET"; fi
fi
if [ "$RELAUNCH" = 1 ]; then open "$TARGET"; fi
`;
  spawn('/bin/sh', ['-c', script], {
    detached: true,
    stdio: 'ignore',
    env: {
      PATH: '/usr/bin:/bin',
      APP_PID: String(process.pid),
      TARGET: target,
      NEW: staged.app,
      OLD: path.join(staged.dir, 'previous.app'),
      DIR: staged.dir,
      RELAUNCH: relaunch ? '1' : '0',
    },
  }).unref();
  return true;
}

ipcMain.handle('update-status', () => ({ current: app.getVersion(), ...status }));
ipcMain.handle('update-check', () => check());
let restart = () => {};
ipcMain.handle('update-restart', () => { if (staged) restart(); });

/** `onRestart(fn)`: the main process quits (and applies the update, relaunching) in `fn`. */
module.exports = { apply, onRestart: (fn) => { restart = fn; } };
