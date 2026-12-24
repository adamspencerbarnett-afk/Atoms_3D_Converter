// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Carries the pictures chosen on the home page over to the app's page. They stay in this browser and are removed when taken.
const NAME = 'atoms3d-handoff';
function box(mode, act) {
  return new Promise((yes, no) => {
    const o = indexedDB.open(NAME, 1);
    o.onupgradeneeded = () => o.result.createObjectStore('files');
    o.onerror = () => no(o.error);
    o.onsuccess = () => {
      const t = o.result.transaction('files', mode), r = act(t.objectStore('files'));
      t.oncomplete = () => { o.result.close(); yes(r?.result); };
      t.onerror = t.onabort = () => { o.result.close(); no(t.error); };
    };
  });
}
export const give = (files) => box('readwrite', (s) => s.put({ at: Date.now(), files: [...files] }, 'now'));
export async function take() {
  const had = await box('readonly', (s) => s.get('now')).catch(() => null);
  if (!had) return [];
  // copied into memory before the store is emptied: Firefox cannot send a stored picture once its record is gone
  const files = await Promise.all(had.files.map(async (f) => new File([await f.arrayBuffer()], f.name, { type: f.type })));
  await box('readwrite', (s) => s.clear()).catch(() => {});
  return Date.now() - had.at < 60000 ? files : [];
}
