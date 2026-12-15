export const setHtmlIfChanged = (el: HTMLElement, h: string) => { if ((el as { _h?: string })._h !== h) { el.innerHTML = h; (el as { _h?: string })._h = h; } };
export const setTextIfChanged = (el: HTMLElement, t: string) => { if (el.textContent !== t) el.textContent = t; };
export const setStyleIfChanged = (el: HTMLElement, k: 'display' | 'height' | 'width', v: string) => { if (el.style[k] !== v) el.style[k] = v; };
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
