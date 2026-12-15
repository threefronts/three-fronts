const CURTAIN_MS = 900;
const curtain = () => document.getElementById('curtain')!;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const raiseCurtain = () => curtain().classList.add('up');
export const lowerCurtain = () => { curtain().classList.remove('up'); return wait(CURTAIN_MS); };
export const afterFrames = (n: number) => new Promise<void>((done) => { const tick = () => (n-- <= 0 ? done() : requestAnimationFrame(tick)); requestAnimationFrame(tick); });
