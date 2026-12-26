import { HERO, canBuildWith, type UnitKind } from '../../sim/config';
import type { Ctx } from '../ctx';
import { factionOf, nameOf, unitPrice } from '../ctx';
import { unitAllowed } from '../../sim/factions';
import { actionFor, comboOf, trainKey, type Action } from '../bindings';
import { buildFor } from '../keys';
import type { CameraRig } from './camera';
import type { Feedback } from './feedback';
import { cancelMode } from './modes';
import type { Selection } from './selection';
import { hasHabit, deployablesSelected, tandemSelected, lockers, mineOf, seats, trainTarget } from './rules';

export class Hotkeys {
  readonly held = new Set<string>(); focused = true;

  constructor(private ctx: Ctx, private fb: Feedback, private camera: CameraRig, private selection: Selection) {}

  blur() { const c = this.ctx; this.held.clear(); this.focused = false; c.rosterOpen = false; document.getElementById('roster')?.classList.remove('on'); }
  focus() { this.focused = true; }

  onKey(e: KeyboardEvent, down: boolean) {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    const k = e.key.toLowerCase(), c = this.ctx;
    if (down) this.held.add(k); else this.held.delete(k);
    if (k === 'tab') { e.preventDefault(); c.rosterOpen = down && !c.menuOpen; document.getElementById('roster')?.classList.toggle('on', c.rosterOpen); return; }
    if (!down) return;
    if (c.menuOpen) { if (k === 'escape') c.menu(false); return; }
    const act = this.actionOf(e);
    if (c.spectate) { if (act === 'rotL' || act === 'rotR') this.act(act, false); if (k === 'escape') c.menu(true); return; }
    if (e.ctrlKey && k === 'a') { e.preventDefault(); this.selection.selectAll(); return; }
    const gn = /^Digit(\d)$/.exec(e.code)?.[1];
    if (gn !== undefined && !e.metaKey && (e.ctrlKey || e.altKey)) { e.preventDefault(); this.selection.group(+gn, e.ctrlKey); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'escape') { const gt = document.getElementById('gtree'); if (gt?.classList.contains('on')) gt.classList.remove('on'); else if (c.mode) cancelMode(c); else c.menu(true); return; }
    if (k === 'backspace') { e.preventDefault(); this.camera.jumpAlert(); return; }
    if (k === ' ') { e.preventDefault(); this.camera.centerBase(); return; }
    if (!e.shiftKey && this.contextKey(k)) return;
    if (gn !== undefined && !e.shiftKey) { this.selection.recallGroup(+gn); return; }
    if (act) this.act(act, e.shiftKey);
  }

  // Shift also means "fast pan" and "queue", so these still answer to their plain key while it is held
  private actionOf(e: KeyboardEvent): Action | undefined {
    const key = comboOf(e), exact = key ? actionFor(key) : undefined; if (exact || !e.shiftKey) return exact;
    const plain = actionFor(e.key.toLowerCase());
    return plain === 'rotL' || plain === 'rotR' || plain === 'deploy' ? plain : undefined;
  }

  private act(a: Action, shift: boolean) {
    const c = this.ctx, ids = [...c.sel], fid = factionOf(c)?.id;
    switch (a) {
      case 'rotL': this.camera.rotate(1); break;
      case 'rotR': this.camera.rotate(-1); break;
      case 'attackMove': if (ids.length) c.mode = 'attackMove'; break;
      case 'stop': c.client.send({ c: 'stop', ids }); break;
      case 'hold': if (ids.length) { c.client.send({ c: 'hold', ids }); this.fb.flash('Hold Position'); } break;
      case 'guard': if (ids.length) c.mode = 'guard'; break;
      case 'scatter': if (ids.length) { c.client.send({ c: 'scatter', ids }); this.fb.ack('move'); this.fb.flash('Scatter'); } break;
      case 'retreat': if (ids.length) { c.client.send({ c: 'retreat', ids }); this.fb.ack('move'); this.fb.flash('Retreat'); } break;
      case 'deploy':
        if (lockers(c).length) c.mode = 'lock';
        if (deployablesSelected(c)) c.client.send({ c: 'deploy', ids, q: shift });
        else if (tandemSelected(c)) c.client.send({ c: 'tandem', pid: c.me, ids });
        break;
      case 'unload': this.unload(); break;
      case 'markA': case 'markD': case 'barrage': case 'carpet': case 'flare': c.mode = a; break;
      case 'power': c.mode = fid === 'dominion' ? 'frenzy' : fid === 'militia' ? 'reveal' : 'repair'; break;
      case 'storm': if (hasHabit(c, 'militia')) c.mode = 'storm'; break;
      case 'army': this.selection.selectArmy(); break;
      case 'idle': this.selection.nextIdle(); break;
      case 'idleArmy': this.selection.nextIdleArmy(); break;
      case 'hq': this.camera.centerBase(); break;
      case 'promote': document.getElementById('gtree')?.classList.toggle('on'); break;
      case 'hero': { const kind = HERO[fid ?? '']; if (kind) c.client.send({ c: 'queue', pid: c.me, kind }); break; }
      case 'pause': c.client.send({ c: 'pause', v: !c.client.paused }); break;
    }
  }

  private contextKey(k: string) {
    const c = this.ctx, bid = trainTarget(c), fid = factionOf(c)?.id ?? '';
    if (bid !== undefined) {
      const bt = c.client.bById.get(bid)!.type, kind = (Object.keys(c.cfg.units) as UnitKind[]).find((x) => trainKey(x) === k && unitAllowed(fid, x) && c.cfg.units[x].producedBy.includes(bt as 'hq'));
      if (kind) { this.train(kind); return true; }
    }
    const us = mineOf(c); if (!us.length || !us.every((u) => u.owner === c.me && canBuildWith(u.kind))) return false;
    const bt = buildFor(c, k); if (bt) c.startBuild(bt);
    return !!bt;
  }

  private unload() {
    const c = this.ctx, b = c.selB !== null ? c.client.bById.get(c.selB) : undefined;
    if (b?.capacity) c.client.send({ c: 'unload', pid: c.me, bid: b.id });
    for (const u of mineOf(c)) if (u.owner === c.me && seats(c, u)) c.client.send({ c: 'unload', pid: c.me, bid: u.id });
  }

  private train(kind: UnitKind) {
    const c = this.ctx, cost = unitPrice(c, kind);
    if ((c.client.players[c.me]?.money ?? 0) < cost) this.fb.flash(`Need $${cost} for ${nameOf(c, kind)}`);
    c.client.send({ c: 'queue', pid: c.me, kind, bid: trainTarget(c) });
  }
}
