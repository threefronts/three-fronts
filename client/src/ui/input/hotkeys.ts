import { HERO, canBuildWith, type UnitKind } from '../../sim/config';
import type { Ctx } from '../ctx';
import { factionOf, nameOf, unitPrice } from '../ctx';
import { unitAllowed } from '../../sim/factions';
import { KEYS, buildFor } from '../keys';
import type { CameraRig } from './camera';
import type { Feedback } from './feedback';
import { cancelMode } from './modes';
import type { Selection } from './selection';
import { hasHabit, deployablesSelected, tandemSelected, mineOf, seats, trainTarget } from './rules';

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
    if (c.spectate) { if (k === 'q') this.camera.rotate(1); if (k === 'e') this.camera.rotate(-1); if (k === 'escape') c.menu(true); return; }
    if (e.ctrlKey && k === 'a') { e.preventDefault(); this.selection.selectAll(); return; }
    const gn = /^Digit(\d)$/.exec(e.code)?.[1];
    if (gn !== undefined && !e.metaKey && (e.ctrlKey || e.altKey)) { e.preventDefault(); this.selection.group(+gn, e.ctrlKey); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'q') this.camera.rotate(1); if (k === 'e') this.camera.rotate(-1);
    if (k === 'escape') { const gt = document.getElementById('gtree'); if (gt?.classList.contains('on')) gt.classList.remove('on'); else if (c.mode) cancelMode(c); else c.menu(true); }
    if (k === 'backspace') { e.preventDefault(); this.camera.jumpAlert(); return; }
    if (k === '.') { this.selection.nextIdleArmy(); return; }
    if (e.shiftKey) { this.shifted(k); return; }
    if (this.contextKey(k)) return;
    if (gn !== undefined && !e.metaKey) { this.selection.recallGroup(+gn); return; }
    if (k === 'a') c.mode = 'attackMove'; if (k === 'r') c.mode = 'barrage'; if (k === 't') c.mode = 'carpet'; if (k === 'z') c.mode = 'markA'; if (k === 'x') c.mode = 'markD';
    if (k === 's') c.client.send({ c: 'stop', ids: [...c.sel] });
    if (k === 'j' && c.sel.size) { c.client.send({ c: 'hold', ids: [...c.sel] }); this.fb.flash('Hold Position'); }
    if (k === 'g' && c.sel.size) c.mode = 'guard';
    if (k === 'v' && c.sel.size) { c.client.send({ c: 'scatter', ids: [...c.sel] }); this.fb.ack('move'); this.fb.flash('Scatter'); }
    if (k === 'd' && deployablesSelected(c)) c.client.send({ c: 'deploy', ids: [...c.sel] });
    else if (k === 'd' && tandemSelected(c)) c.client.send({ c: 'tandem', pid: c.me, ids: [...c.sel] });
    if (k === 'u') this.unload();
    if (k === ' ' || k === 'h') { e.preventDefault(); this.camera.centerBase(); }
    if (k === 'i') this.selection.nextIdle();
    if (k === 'p') c.client.send({ c: 'pause', v: !c.client.paused });
  }

  private contextKey(k: string) {
    const c = this.ctx, bid = trainTarget(c), fid = factionOf(c)?.id ?? '';
    if (bid !== undefined) {
      const bt = c.client.bById.get(bid)!.type, kind = (Object.keys(KEYS) as UnitKind[]).find((x) => KEYS[x] === k && unitAllowed(fid, x) && c.cfg.units[x].producedBy.includes(bt as 'hq'));
      if (kind) { this.train(kind); return true; }
    }
    if (!mineOf(c).some((u) => u.owner === c.me && canBuildWith(u.kind))) return false;
    const bt = buildFor(c, k); if (bt) c.startBuild(bt);
    return !!bt;
  }

  private shifted(k: string) {
    const c = this.ctx;
    if (k === 'a') { this.selection.selectArmy(); return; }
    if (k === 'g' && hasHabit(c, 'militia')) { c.mode = 'storm'; return; }
    if (k === 'l') { c.mode = 'flare'; return; }
    if (k === 'p') { document.getElementById('gtree')?.classList.toggle('on'); return; }
    if (k === 'f') { const fid = factionOf(c)?.id; c.mode = fid === 'dominion' ? 'frenzy' : fid === 'militia' ? 'reveal' : 'repair'; return; }
    if (k === 'h') { const hk = HERO[factionOf(c)?.id ?? '']; if (hk) c.client.send({ c: 'queue', pid: c.me, kind: hk }); return; }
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
