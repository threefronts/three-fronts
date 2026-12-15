import { esc, factionOf, type Ctx } from './ctx';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

export const endStats = (c: Ctx) => `<table class="endt"><tr><th>Player</th><th>Units built</th><th>Cash made</th><th>Cash spent</th><th>Units lost</th><th>Kills</th></tr>${c.client.players.map((p) =>
  `<tr class="${p.id === c.me ? 'me' : ''}${p.defeated ? ' dead' : ''}" style="--c:${hex(p.color)}"><td><i></i>${esc(p.name)}<small>${factionOf(c, p.id)?.short ?? ''}</small></td><td>${p.made}</td><td>${money(p.earned)}</td><td>${money(p.spent)}</td><td>${p.lost}</td><td>${p.kills}</td></tr>`).join('')}</table>`;
