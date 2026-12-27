// The update row in Settings. The work happens in electron/updater.cjs; this
// shows where it stands and offers the restart once a new version is ready.

const text = (s) => ({
  idle: `Version ${s.current}`,
  checking: 'Checking for updates…',
  none: `You're up to date (version ${s.current}).`,
  downloading: `Downloading version ${s.version}… ${s.percent}%`,
  ready: `Version ${s.version} is ready. It installs when you close the app, or restart now.`,
  available: `Version ${s.version} is available. ${s.note}`,
  error: "Couldn't check for updates right now. Please try again in a little while.",
}[s.state]);

/** Hook up the update row; with `auto`, look for a new version right away. */
export async function initUpdates(auto) {
  const native = window.native;
  if (!native?.checkForUpdate) return; // opened in a browser: nothing to update
  const box = document.querySelector('#update-box'), btn = document.querySelector('#update-btn');
  const label = document.querySelector('#update-status'), gear = document.querySelector('#settings-btn');
  let state = 'idle';
  const show = (s) => {
    state = s.state;
    label.textContent = text(s);
    btn.textContent = state === 'ready' ? 'Restart to update' : 'Check for updates';
    btn.disabled = state === 'checking' || state === 'downloading';
    gear.classList.toggle('has-update', state === 'ready');
    gear.title = state === 'ready' ? `Preferences · version ${s.version} is ready` : 'Preferences';
  };
  box.hidden = false;
  native.onUpdateStatus(show);
  btn.onclick = () => (state === 'ready' ? native.restartToUpdate() : native.checkForUpdate());
  show(await native.updateStatus());
  if (auto) native.checkForUpdate();
}
