const UPDATE_CHECK_MS = 4000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const settled = (sw: ServiceWorker) => new Promise<void>((done) => {
  const check = () => { if (sw.state !== 'installing') { sw.removeEventListener('statechange', check); done(); } };
  sw.addEventListener('statechange', check); check();
});

export async function installPendingUpdate(report: (text: string) => Promise<void> | void): Promise<boolean> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return false;
  const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => null);
  if (!reg || !navigator.serviceWorker.controller) return false;
  await Promise.race([reg.update().catch(() => {}), wait(UPDATE_CHECK_MS)]);
  if (reg.installing) { await report('Downloading update…'); await settled(reg.installing); }
  const next = reg.waiting; if (!next) return false;
  await report('Installing update…');
  const switched = new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  next.postMessage('activate'); await switched;
  return true;
}
