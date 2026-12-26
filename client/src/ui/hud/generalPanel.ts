import { NODES, SORTIES, type NodeId, type PowerKind } from '../../sim/config';
import { powerRequires } from '../../sim/factions';
import { nodeLock, sparePicks, treeOf } from '../../sim/world/general';
import { classic, costMult, factionOf, nameOf, type Ctx } from '../ctx';
import { keyLabel, keyOf, onKeys, spelled, type Action } from '../bindings';
import { ICONS } from '../icons';
import { setStyleIfChanged, setTextIfChanged } from './dom';
import type { Tooltip } from './tooltip';

const POWER_KEYS: Partial<Record<NodeId, Action>> = { barrage: 'barrage', carpet: 'carpet', repair: 'power', frenzy: 'power', reveal: 'power', storm: 'storm', flare: 'flare' };

export class GeneralPanel {
  private fid = '';
  private quick = new Map<NodeId, HTMLButtonElement>();
  private cards = new Map<NodeId, HTMLButtonElement>();
  private head: HTMLButtonElement;
  private bar: HTMLElement;

  constructor(private ctx: Ctx, private el: HTMLElement, private tree: HTMLElement, private tooltip: Tooltip) {
    el.innerHTML = '<button class="gh"><span class="gr"></span><b>GENERAL</b><span class="gp"></span></button><div class="gq"></div>';
    this.head = el.querySelector('.gh')!; this.bar = el.querySelector('.gq')!;
    onKeys(() => (this.fid = ''));
    this.head.onclick = () => this.toggle();
    addEventListener('pointerdown', (e) => { const t = e.target as Node; if (!tree.contains(t) && !el.contains(t)) this.toggle(false); }, true);
  }

  toggle(open = !this.tree.classList.contains('on')) { this.tree.classList.toggle('on', open); }

  private hover(b: HTMLElement, id: NodeId) { b.onmouseenter = () => this.tooltip.show(id, b); b.onmouseleave = () => this.tooltip.hide(); }

  private use(id: NodeId) {
    const c = this.ctx, me = c.client.players[c.me];
    if (me?.picks.includes(id)) { if (!NODES[id].passive) { c.mode = id as PowerKind; this.toggle(false); } return; }
    c.client.send({ c: 'pick', pid: c.me, id });
    if (me && !nodeLock(c.cfg, this.fid, me.gen ?? 1, me.picks ?? [], id) && sparePicks(c.cfg, me.gen ?? 1, me.picks ?? []) <= 1) this.toggle(false);
  }

  private build(fid: string) {
    this.fid = fid; this.bar.innerHTML = ''; this.quick.clear(); this.cards.clear();
    this.head.title = `General's Promotion (${spelled(keyOf('promote'))})`;
    const nodes = treeOf(fid), G = this.ctx.cfg.general;
    for (const [id] of nodes) if (!NODES[id].passive) {
      const b = document.createElement('button'); b.className = 'gb';
      const act = POWER_KEYS[id];
      b.innerHTML = `${ICONS[NODES[id].icon]}<div class="cd"></div>${act ? `<span class="k">${keyLabel(keyOf(act))}</span>` : ''}`;
      b.onclick = () => this.use(id); this.hover(b, id); this.bar.appendChild(b); this.quick.set(id, b);
    }
    this.tree.innerHTML = `<h4>General's Promotion <button class="x" title="Close (Esc)">✕</button></h4><div class="gcp"><i></i></div><small class="gst"></small>${[1, 2, 3].map((t) => `<div class="gtier"><span>Rank ${G.tiers[t - 1]}</span><div data-t="${t}"></div></div>`).join('')}`;
    (this.tree.querySelector('.x') as HTMLElement).onclick = () => this.toggle(false);
    for (const [id, t] of nodes) {
      const b = document.createElement('button'); b.className = 'gc';
      b.innerHTML = `${ICONS[NODES[id].icon]}<b>${NODES[id].name}</b><small></small>`;
      b.onclick = () => this.use(id); this.hover(b, id); this.tree.querySelector(`[data-t="${t}"]`)!.appendChild(b); this.cards.set(id, b);
    }
  }

  update() {
    const c = this.ctx, me = c.client.players[c.me], fid = factionOf(c)?.id; if (!me || !fid) return;
    if (fid !== this.fid) this.build(fid);
    const G = c.cfg.general, picks = me.picks ?? [], gen = me.gen ?? 1, spare = sparePicks(c.cfg, gen, picks), next = G.ranks[gen], prev = G.ranks[gen - 1], cp = me.cp ?? 0;
    setTextIfChanged(this.head.querySelector('.gr') as HTMLElement, '★'.repeat(gen) + '☆'.repeat(G.ranks.length - gen));
    setTextIfChanged(this.head.querySelector('.gp') as HTMLElement, spare > 0 ? `+${spare}` : '');
    this.head.classList.toggle('ready', spare > 0);
    setStyleIfChanged(this.tree.querySelector('.gcp i') as HTMLElement, 'width', `${next === undefined ? 100 : Math.min(100, ((cp - prev) / (next - prev)) * 100)}%`);
    setTextIfChanged(this.tree.querySelector('.gst') as HTMLElement, `Rank ${gen} · ${next === undefined ? 'maximum rank' : `${Math.floor(cp)} / ${next} CP`} · ${spare} pick${spare === 1 ? '' : 's'} available`);
    const mine = c.client.buildings.filter((x) => x.owner === c.me && x.state === 0 && x.construct >= 1), cdMul = costMult(c)?.powerCooldown ?? 1;
    for (const [id, b] of this.quick) {
      const has = picks.includes(id); setStyleIfChanged(b, 'display', has ? '' : 'none'); if (!has) continue;
      const k = id as PowerKind, cd = me.cd?.[k] ?? 0, req = [powerRequires(fid, k, classic(c)), ...(SORTIES.includes(k) ? ['hq' as const] : [])].find((t) => !mine.some((x) => x.type === t)), lock = !!req;
      b.dataset.lock = req ? `Requires ${nameOf(c, req)}` : ''; b.classList.toggle('locked', lock); b.classList.toggle('active', c.mode === id);
      b.disabled = cd > 0 || lock || me.defeated; setStyleIfChanged(b.querySelector('.cd') as HTMLElement, 'height', `${Math.min(1, cd / (c.cfg.powers[k].cooldown * cdMul)) * 100}%`);
    }
    for (const [id, b] of this.cards) {
      const has = picks.includes(id), lock = has ? '' : nodeLock(c.cfg, fid, gen, picks, id);
      b.classList.toggle('picked', has); b.classList.toggle('pickable', !has && !lock); b.classList.toggle('locked', !!lock); b.dataset.lock = lock;
      setTextIfChanged(b.querySelector('small') as HTMLElement, has ? (NODES[id].passive ? '✔ Active' : '✔ Ready to use') : lock ? 'Locked' : 'Click to pick');
    }
  }
}
