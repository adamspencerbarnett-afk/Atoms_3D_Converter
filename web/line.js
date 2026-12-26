// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The app stops when its last tab is gone. One tab at a time holds the line; when it closes, the next takes over.
let held = false;
/** app: the app's address, '' on its own pages. */
export function holdOn(app = '') {
  if (held) return;
  held = true;
  const hold = () => new Promise(() => {
    const line = new EventSource(app + '/api/tab');
    addEventListener('pagehide', () => { navigator.sendBeacon(app + '/api/bye', 'bye'); line.close(); });
  });
  if (navigator.locks) navigator.locks.request('atoms-tab', hold); else hold();
}
