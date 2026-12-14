// Browsers can't list public/music, so new files go here; `<key>_<n>` joins that key's playlist.
const TRACKS = ['title', 'aegis', 'dominion', 'militia'];
const KEY = 'bf.music', PRELOAD_CAP_MS = 6000, el = new Audio(); el.preload = 'auto';

export const musicVolume = () => +(localStorage.getItem(KEY) ?? 0.5);

const urlOf = (t: string) => new URL(`${import.meta.env.BASE_URL}music/${t}.mp3`, location.href).href;
const shuffle = (a: string[]) => a.map((t) => [Math.random(), t] as const).sort((x, y) => x[0] - y[0]).map(([, t]) => t);

let queue: string[] = [], list = '', want = '';

const start = () => { if (el.volume <= 0 || !want) return; if (el.src !== want) el.src = want; el.play().catch(() => ['pointerdown', 'keydown'].forEach((e) => addEventListener(e, start, { once: true }))); };
el.onended = () => { queue.push(queue.shift()!); want = urlOf(queue[0]); start(); };

export function setMusicVolume(v: number) {
  localStorage.setItem(KEY, String(v)); el.volume = v;
  if (v <= 0) el.pause(); else if (el.paused) start();
}

export function preloadMusic(key: string): Promise<void> {
  if (list !== key) {
    const own = TRACKS.filter((t) => t.split('_')[0] === key);
    list = key; queue = [...shuffle(own), ...shuffle(TRACKS.filter((t) => !own.includes(t)))]; want = urlOf(queue[0]);
  }
  if (el.src === want || musicVolume() <= 0) return Promise.resolve();
  el.src = want;
  return new Promise((r) => { setTimeout(r, PRELOAD_CAP_MS); el.addEventListener('canplaythrough', () => r(), { once: true }); el.addEventListener('error', () => r(), { once: true }); });
}

export function playMusic(key: string) {
  void preloadMusic(key);
  el.volume = musicVolume(); start();
}
