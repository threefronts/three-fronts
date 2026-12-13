import type { Ctx } from '../ui/ctx';
import type { LobbyResult } from '../ui/lobby';
import { backToMenu, launch } from '../ui/session';
import { gameSettings, storedQuality } from '../ui/settings';
import { pickMission } from './briefing';
import { pickFaction } from './picker';
import { fmt, getMission, nextMission, type MissionInfo, type Tier } from './mission';
import { finish, unlockList } from './progress';
import { StoryRunner } from './dialog';

const TIER: Record<Tier, string> = { primary: 'Primary', secondary: 'Secondary', bonus: 'Bonus' };
const put = (el: HTMLElement, h: string) => { if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; } };
const mark = (st: string) => (st === 'done' ? '✔' : st === 'failed' ? '✖' : '▸');

export function missionLobby(id: string): LobbyResult {
  const m = getMission(id)!, g = gameSettings();
  return {
    map: m.map, seed: m.seed, quality: storedQuality() ?? 'high', speed: g.speed, daynight: m.daynight, money: m.money, weather: g.weather, mission: id,
    seats: [{ slot: 0, kind: 'human', team: 0, faction: m.faction, sub: m.sub }, ...m.others.map((o, i) => ({ slot: i + 1, kind: o.ai ?? 'easy', team: o.team ?? 1, faction: o.faction, sub: o.sub ?? '' }))],
  };
}

export async function showCampaign(): Promise<LobbyResult | null> {
  const id = await pickMission(); if (!id) return null;
  if (getMission(id)?.pickFaction && !(await pickFaction(id))) return showCampaign();
  return missionLobby(id);
}

type SaveHooks = { save?: () => unknown; load?: () => unknown };
export function mountMission(ctx: Ctx) {
  document.body.classList.add('campaign');
  const story = new StoryRunner(ctx); void story.start();
  const hud = document.getElementById('hud')!, panel = document.createElement('div'), banner = document.createElement('div');
  panel.id = 'mission'; panel.className = 'panel'; banner.id = 'mbanner'; hud.append(panel, banner);
  panel.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).dataset.a; if (!a) return;
    const g = (window as unknown as { __game?: SaveHooks }).__game, fn = a === 'save' ? g?.save : g?.load;
    if (fn) fn(); else { banner.textContent = 'Save/load is not available in this build yet.'; banner.classList.remove('on'); void banner.offsetWidth; banner.classList.add('on'); }
  });
  let ended = false, key = '', camT = -1;
  const tick = () => {
    const i = ctx.client.mission; if (!i) return;
    const vis = i.goals.filter((g) => !g.hidden), tiers = (['primary', 'secondary', 'bonus'] as Tier[]).filter((t) => vis.some((g) => g.tier === t));
    const alert = i.alarm || i.alert > 0.01 ? `<div class="malert${i.alarm ? ' alarm' : ''}"><span>${i.alarm ? 'ALARM' : 'ALERT'}</span><b><i style="width:${Math.round((i.alarm ? 1 : i.alert) * 100)}%"></i></b></div>` : '';
    put(panel, `<h4><span>${i.name}</span><small>${fmt(i.t)}</small><button data-a="save" title="Save game">SAVE</button><button data-a="load" title="Load game">LOAD</button></h4>${alert}${tiers.map((t) => `<div class="mt">${TIER[t]}</div>${vis.filter((g) => g.tier === t).map((g) => `<div class="mg ${g.st}"><i>${mark(g.st)}</i><span>${g.text}</span>${g.prog ? `<em>${g.prog}</em>` : ''}</div>`).join('')}`).join('')}`);
    const b = i.banners.filter((x) => i.t - x.t < 6).pop(), k = b ? `${b.t}|${b.text}` : '';
    if (k !== key) { key = k; banner.classList.remove('on'); if (b) { banner.textContent = b.text; void banner.offsetWidth; banner.classList.add('on'); } }
    if (i.env?.cycle) ctx.stage.cycle = ctx.cfg.cycle = i.env.cycle;
    if (i.cam && i.cam.t !== camT) { const first = camT < 0 && i.t - i.cam.t > 3; camT = i.cam.t; if (!first) { ctx.stage.target.x = i.cam.x; ctx.stage.target.z = i.cam.z; } }
    if (i.result && !ended) { ended = true; finish(i); void Promise.all([story.outro(i), new Promise((r) => setTimeout(r, 2500))]).then(() => endCard(i)); }
  };
  setInterval(tick, 150);
}

function endCard(i: MissionInfo) {
  const el = document.createElement('div'), won = i.result === 'won', next = won ? nextMission(i.id) : undefined;
  const shown = i.goals.filter((g) => g.tier === 'primary' || !g.hidden), news = next ? unlockList(next) : [];
  el.id = 'mend';
  el.innerHTML = `<div class="card end"><small class="lk">${i.name} · ${fmt(i.t)}</small><h1 style="color:${won ? 'var(--ok)' : 'var(--bad)'}">${won ? 'MISSION COMPLETE' : 'MISSION FAILED'}</h1>${i.reason ? `<p>${i.reason}</p>` : ''}
    <ul class="cgoals">${shown.map((g) => `<li class="${g.tier} ${g.hidden ? 'unseen' : g.st}"><em>${g.hidden ? '—' : g.st === 'active' ? '○' : mark(g.st)}</em>${g.text}<small>${g.hidden ? 'not reached' : TIER[g.tier]}</small></li>`).join('')}</ul>
    ${news.length ? `<div class="mnew"><b>Unlocked for ${next!.name}:</b> ${news.map((n) => `<span>${n.name}</span>`).join('')}</div>` : ''}
    ${next ? `<button class="cta" data-a="next"><span>NEXT: ${next.name.toUpperCase()}</span></button>` : ''}<button class="${next ? 'ghost' : 'cta'}" data-a="retry">${next ? 'RETRY' : '<span>RETRY</span>'}</button><button class="ghost" data-a="menu">CAMPAIGN MAP</button><button class="ghost" data-a="watch">KEEP WATCHING</button></div>`;
  el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => {
    const a = b.dataset.a;
    if (a === 'next') launch(missionLobby(next!.id)); else if (a === 'retry') launch(missionLobby(i.id)); else if (a === 'menu') { sessionStorage.setItem('bf.toCampaign', '1'); backToMenu(); } else { el.remove(); document.getElementById('screen')!.style.display = 'none'; }
  }));
  document.body.appendChild(el);
}
