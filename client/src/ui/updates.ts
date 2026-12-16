const UPDATE_CHECK_MS = 4000, POLL_MS = 15 * 60 * 1000, SEEN_KEY = 'tf.seenVersion', AUTO_KEY = 'tf.autoUpdate';
const FEEDBACK_URL = 'https://github.com/threefronts/three-fronts/issues/new/choose';
const autoUpdateOn = () => localStorage.getItem(AUTO_KEY) !== '0';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const VERSION = __APP_VERSION__;
export type Release = { v: string; n: number[]; notes: string[] };

const semver = (v: string) => v.match(/^v(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
const newer = (a: number[], b: number[]) => { const i = a.findIndex((x, k) => x !== b[k]); return i >= 0 && a[i] > b[i]; };

export const releases = (md: string): Release[] => md.split(/^## /m).flatMap((s) => {
  const [head, ...body] = s.split('\n'), v = head.split(/\s/)[0], n = semver(v);
  return n ? [{ v, n, notes: body.filter((l) => l.startsWith('- ')).map((l) => l.slice(2)) }] : [];
});
export const between = (list: Release[], from: number[], to?: number[]) => list.filter((r) => newer(r.n, from) && (!to || !newer(r.n, to)));

const settled = (sw: ServiceWorker) => new Promise<void>((done) => {
  const check = () => { if (sw.state !== 'installing') { sw.removeEventListener('statechange', check); done(); } };
  sw.addEventListener('statechange', check); check();
});

export async function installPendingUpdate(report: (text: string) => Promise<void> | void, force = false): Promise<boolean> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return false;
  const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => null);
  if (!reg || !navigator.serviceWorker.controller || (!force && !autoUpdateOn())) return false;
  await Promise.race([reg.update().catch(() => {}), wait(UPDATE_CHECK_MS)]);
  if (reg.installing) { await report('Downloading update…'); await settled(reg.installing); }
  const next = reg.waiting; if (!next) return false;
  await report('Installing update…');
  const switched = new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  next.postMessage('activate'); await switched;
  return true;
}

const fetchReleases = async () => {
  const r = await fetch(`${import.meta.env.BASE_URL}CHANGELOG.md`, { cache: 'no-store' }).catch(() => null);
  return r?.ok ? releases(await r.text()) : [];
};

const releaseHtml = (list: Release[]) => list.map((r) => `<h5>${r.v}</h5><ul>${r.notes.map((n) => `<li>${n}</li>`).join('')}</ul>`).join('');
const applyUpdate = () => void installPendingUpdate(() => {}, true).then(() => location.reload());

function notify(title: string, list: Release[], reload: boolean) {
  document.querySelector('.update-note')?.remove();
  const el = document.createElement('aside'); el.className = 'update-note';
  el.innerHTML = `<h4>${title}</h4><div class="un-body">${releaseHtml(list)}</div>
    <div class="un-act">${reload ? '<button data-a="reload">Update now</button>' : ''}<button data-a="close">${reload ? 'Later' : 'Close'}</button></div>`;
  el.onclick = (e) => { const a = (e.target as HTMLElement).dataset.a; if (a === 'reload') applyUpdate(); if (a) el.remove(); };
  document.body.append(el);
}

const offerNewer = async (cur: number[]) => {
  const list = await fetchReleases(), fresh = between(list, cur);
  if (fresh.length) notify(`${fresh[0].v} is available`, fresh, true);
  return { list, fresh };
};

export async function announceUpdates() {
  const cur = semver(VERSION); if (!import.meta.env.PROD || !cur) return;
  const seen = semver(localStorage.getItem(SEEN_KEY) ?? ''); localStorage.setItem(SEEN_KEY, VERSION);
  if (seen && newer(cur, seen)) { const fresh = between(await fetchReleases(), seen, cur); if (fresh.length) notify(`Updated to ${VERSION}`, fresh, false); }
  const poll = setInterval(async () => { if ((await offerNewer(cur)).fresh.length) clearInterval(poll); }, POLL_MS);
}

export function updatesPanel(): HTMLElement {
  const el = document.createElement('div'); el.className = 'tupd';
  el.innerHTML = `<div class="tupd-row"><span>Version <b>${VERSION}</b></span><span class="tupd-st"></span></div>
    <div class="tupd-row"><button class="ghost" data-u="check">CHECK FOR UPDATES</button><button class="ghost" data-u="auto"></button></div>
    <a class="ghost" href="${FEEDBACK_URL}" target="_blank" rel="noopener">SEND FEEDBACK ON GITHUB</a>
    <details class="adv"><summary>CHANGELOG</summary><div class="tupd-log">Loading…</div></details>`;
  const st = el.querySelector('.tupd-st')!, auto = el.querySelector<HTMLElement>('[data-u="auto"]')!, log = el.querySelector('.tupd-log')!;
  const drawAuto = () => (auto.textContent = `AUTO-UPDATE: ${autoUpdateOn() ? 'ON' : 'OFF'}`);
  auto.onclick = () => { localStorage.setItem(AUTO_KEY, autoUpdateOn() ? '0' : '1'); drawAuto(); }; drawAuto();
  el.querySelector<HTMLElement>('[data-u="check"]')!.onclick = async () => {
    const cur = semver(VERSION); if (!cur) { st.textContent = 'Development build'; return; }
    st.textContent = 'Checking…';
    const { list, fresh } = await offerNewer(cur);
    st.textContent = !list.length ? 'Update server unreachable' : fresh.length ? `${fresh[0].v} available` : 'Up to date';
  };
  void fetchReleases().then((list) => (log.innerHTML = list.length ? releaseHtml(list) : 'No release notes available.'));
  return el;
}
