export const portrait = (c: string) => `<svg viewBox="0 0 120 120" class="mface" style="--c:${c}">
  <g fill="#020304" stroke="var(--c)" stroke-width="2.5">
  <path d="M14 120c2-26 18-36 46-40c28 4 44 14 46 40z"/><path d="M42 74c0 10 8 14 18 14s18-4 18-14v-8H42z"/>
  <ellipse cx="60" cy="52" rx="20" ry="24"/><path d="M34 42c2-16 14-24 26-24s24 8 26 24c-8-3-18-5-26-5s-18 2-26 5z"/><path d="M30 44h60l-8 5H38z"/></g>
  <g class="wave">${Array.from({ length: 9 }, (_, i) => `<rect x="${24 + i * 8}" y="100" width="4" height="12" style="animation-delay:${(i * 0.11).toFixed(2)}s"/>`).join('')}</g></svg>`;
