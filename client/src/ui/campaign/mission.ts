import { NODES, type PowerKind } from '../../sim/config';
import { getMission, MISSIONS } from '../../campaign/missions';
import { loadProgress, recordWin, unlocked } from '../../campaign/progress';
import type { MissionInfo } from '../../campaign/run';
import type { Ctx } from '../ctx';
import { ICONS } from '../icons';
import { backToCampaign, launch } from '../session';
import { Cine, Typewriter } from './cine';
import { FC, missionLobby } from './map';
import { portrait } from './portrait';
import './campaign.css';

const SPOTTED = 0.5, POLL_MS = 150, LINE_MIN_S = 3.2, LINE_PER_CHAR_S = 0.055, BUSY_QUEUE = 3;
const SPEAKERS: Record<string, string> = { 'Capt. Hale': '#22c55e', 'Coalition radio': FC.militia, Mechanic: '#22c55e' };
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const put = (el: HTMLElement, h: string) => { if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; } };
const mark = (st: string) => (st === 'done' ? '✔' : st === 'failed' ? '✖' : '▸');

class Dialog {
  private el = document.createElement('div'); private q: { who: string; text: string }[] = []; private until = 0; private tw = new Typewriter();
  constructor(private campaign: string) {
    this.el.id = 'mdlg'; this.el.innerHTML = `<div class="face"></div><div><b></b><p></p></div>`; document.body.append(this.el);
    setInterval(() => this.tick(), POLL_MS);
  }
  push(who: string, text: string, now = false) { if (now) { this.q = []; this.until = 0; } this.q.push({ who, text }); this.tick(); }
  private tick() {
    const t = performance.now();
    if (t < this.until) return;
    const l = this.q.shift(); if (!l) { this.el.classList.remove('on'); return; }
    const c = SPEAKERS[l.who] ?? FC[this.campaign] ?? '#f2b33d', fast = this.q.length >= BUSY_QUEUE ? 0.6 : 1;
    this.el.style.setProperty('--c', c); (this.el.querySelector('.face') as HTMLElement).innerHTML = portrait(c); (this.el.querySelector('b') as HTMLElement).textContent = l.who;
    this.tw.type(this.el.querySelector('p') as HTMLElement, l.text, false); this.el.classList.add('on');
    this.until = t + Math.max(LINE_MIN_S, l.text.length * LINE_PER_CHAR_S) * 1000 * fast;
  }
}

export function mountMission(ctx: Ctx) {
  const cl = ctx.client, first = cl.mission; if (!first) return;
  const m = getMission(first.id)!, dialog = new Dialog(m.campaign), cine = new Cine(ctx, (who, text) => dialog.push(who, text, true));
  document.body.classList.add('campaign');
  const fresh = cl.time < 2; if (fresh) cl.send({ c: 'pause', v: true });
  let lastLine = fresh ? 0 : (first.log.at(-1)?.n ?? 0), lastCine = first.cine?.n ?? 0, ended = false, ready = !fresh;
  const panel = document.createElement('div'); panel.id = 'mission'; panel.className = 'panel'; document.getElementById('hud')!.append(panel);
  panel.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-p]'); if (b && !(b as HTMLButtonElement).disabled) ctx.mode = ctx.mode === b.dataset.p ? null : b.dataset.p as PowerKind; });

  const draw = (i: MissionInfo) => {
    const me = cl.players[ctx.me], powers = m.allow.powers;
    const timer = i.timer ? `<div class="mtimer"><span>${i.timer.label}</span><b>${fmt(i.timer.left)}</b></div>` : '';
    const meter = i.meter ? `<div class="malert${i.meter.alarm ? ' alarm' : ''}"><span>${i.meter.label.toUpperCase()}</span><b><i style="width:${Math.round(i.meter.v * 100)}%"></i></b></div>` : '';
    const goals = (bonus: boolean) => i.goals.filter((g) => g.bonus === bonus).map((g) => `<div class="mg ${g.st}"><i>${mark(g.st)}</i><span>${g.text}</span></div>`).join('');
    const sup = powers.length ? `<div class="mt">Support</div><div class="msup">${powers.map((p) => { const cd = me?.cd?.[p] ?? 0, tot = ctx.cfg.powers[p].cooldown; return `<button data-p="${p}" class="${ctx.mode === p ? 'on' : ''}" title="${NODES[p].name}: ${NODES[p].desc}"${cd > 0 ? ' disabled' : ''}>${ICONS[NODES[p].icon] ?? ''}<div class="cd" style="height:${Math.min(100, (cd / tot) * 100)}%"></div>${cd > 0 ? `<span>${Math.ceil(cd)}</span>` : ''}</button>`; }).join('')}</div>` : '';
    const bonus = goals(true);
    put(panel, `<h4><span>${i.name}</span><small>${fmt(cl.time)}</small></h4>${timer}${meter}<div class="mt">Objectives</div>${goals(false)}${bonus ? `<div class="mt">Bonus</div>${bonus}` : ''}${sup}`);
  };

  let spotted = false;
  const tick = () => {
    const i = cl.mission; if (!i) return;
    draw(i);
    const near = !!i.meter && !i.meter.alarm && i.meter.v > SPOTTED;
    if (near && !spotted && cl.speed > 1) cl.send({ c: 'speed', v: 1 });
    spotted = near;
    if (!ready) return;
    for (const l of i.log) if (l.n > lastLine) { lastLine = l.n; dialog.push(l.who, l.text); }
    if (i.cine && i.cine.n > lastCine) { lastCine = i.cine.n; void cine.play(m.cines?.[i.cine.id] ?? [], false); }
    if (i.result && cl.winner !== -2 && !ended && !cine.active) { ended = true; endCard(i); }
  };
  setInterval(tick, POLL_MS);
  if (fresh) void (async () => {
    while (document.querySelector('#screen .loading') || !document.getElementById('curtain')?.classList.contains('up')) await new Promise((r) => setTimeout(r, 100));
    await cine.play(m.cines?.intro ?? [], true);
    if (cl.paused) cl.send({ c: 'pause', v: false });
    ready = true;
  })();
}

function endCard(i: MissionInfo) {
  const won = i.result === 'won';
  if (won) recordWin(i.id, i.flags);
  const idx = MISSIONS.findIndex((m) => m.id === i.id), next = won ? MISSIONS.slice(idx + 1).find((m) => m.campaign === MISSIONS[idx].campaign && unlocked(m)) : undefined;
  const carry = next?.notes?.(loadProgress().flags) ?? [];
  const el = document.createElement('div'); el.id = 'mend';
  el.innerHTML = `<div class="card end"><small class="lk">${i.name}</small><h1 style="color:${won ? 'var(--ok)' : 'var(--bad)'}">${won ? 'MISSION COMPLETE' : 'MISSION FAILED'}</h1>${i.reason ? `<p>${i.reason}</p>` : ''}
    <ul class="cgoals">${i.goals.map((g) => `<li class="${g.st}"><em>${mark(g.st)}</em>${g.text}${g.bonus ? ' <small>· bonus</small>' : ''}</li>`).join('')}</ul>
    ${carry.length ? `<div class="carry"><b>Into ${next!.name}:</b><br>${carry.join('<br>')}</div>` : ''}
    ${next ? `<button class="cta" data-a="next"><span>NEXT: ${next.name.toUpperCase()}</span></button>` : ''}<button class="${next || won ? 'ghost' : 'cta'}" data-a="retry">${next || won ? 'RETRY' : '<span>RETRY</span>'}</button><button class="ghost" data-a="map">CAMPAIGN MAP</button><button class="ghost" data-a="watch">KEEP WATCHING</button></div>`;
  el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => {
    const a = b.dataset.a;
    if (a === 'next') launch(missionLobby(next!.id)); else if (a === 'retry') launch(missionLobby(i.id)); else if (a === 'map') backToCampaign(); else el.remove();
  }));
  document.body.append(el);
}
