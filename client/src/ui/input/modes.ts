import { POWERS, type PowerKind } from '../../sim/config';
import type { Ctx } from '../ctx';
import type { Feedback } from './feedback';
import { lockers, myTeam, ownHq } from './rules';

export const cancelMode = (c: Ctx) => { c.mode = null; c.carpet = null; c.build.ghost = null; c.build.anchor = null; c.build.dir = null; };

export function releaseMode(c: Ctx, fb: Feedback, shift: boolean): boolean {
  const h = c.hover;
  if (c.mode === 'attackMove') {
    if (h.ok) { fb.ping(h.x, h.z, '#ff7a45'); c.client.send({ c: 'move', ids: [...c.sel], x: h.x, z: h.z, attack: true, q: shift }); fb.ack('attack'); }
    if (!shift) c.mode = null;
    return true;
  }
  if (c.mode === 'guard') { releaseGuard(c, fb); return true; }
  if (c.mode === 'lock') { releaseLock(c, fb, shift); return true; }
  if ((c.mode === 'carpet' || c.mode === 'strafe') && c.carpet) { releaseCarpet(c, c.carpet, c.mode); return true; }
  if (c.mode && POWERS.includes(c.mode as PowerKind) && c.mode !== 'carpet' && c.mode !== 'strafe' && h.ok) { c.client.send({ c: 'power', pid: c.me, kind: c.mode as PowerKind, x: h.x, z: h.z, x2: h.x, z2: h.z }); c.mode = null; return true; }
  if ((c.mode === 'markA' || c.mode === 'markD') && h.ok) { c.client.send({ c: 'marker', pid: c.me, kind: c.mode === 'markA' ? 'attack' : 'defend', x: h.x, z: h.z }); c.mode = null; return true; }
  if (c.debug.clickSpawn && h.ok) { c.client.send({ c: 'debug', op: 'spawn', pid: c.debug.spawnOwner, kind: c.debug.spawnKind, n: c.debug.spawnN, x: h.x, z: h.z }); return true; }
  return false;
}

function releaseLock(c: Ctx, fb: Feedback, shift: boolean) {
  const t = c.hover.unit;
  if (!t || t.team === myTeam(c) || c.cfg.units[t.kind].armor === 'inf') { fb.flash('Lock On needs an enemy vehicle'); return; }
  fb.ping(t.x, t.z, '#ff7a45'); fb.ack('attack');
  c.client.send({ c: 'attack', ids: lockers(c).map((u) => u.id), tk: 'u', tid: t.id, lock: true, q: shift });
  if (!shift) c.mode = null;
}

function releaseGuard(c: Ctx, fb: Feedback) {
  const h = c.hover, team = myTeam(c);
  if (h.ok) {
    const ids = [...c.sel];
    if (h.unit && h.unit.team === team) { fb.ping(h.unit.x, h.unit.z, '#7ec8ff'); c.client.send({ c: 'guard', ids, x: h.unit.x, z: h.unit.z, tk: 'u', tid: h.unit.id }); }
    else if (h.bld && h.bld.team === team) { fb.ping(h.bld.cx, h.bld.cz, '#7ec8ff'); c.client.send({ c: 'guard', ids, x: h.bld.cx, z: h.bld.cz, tk: 'b', tid: h.bld.id }); }
    else { fb.ping(h.x, h.z, '#7ec8ff'); c.client.send({ c: 'guard', ids, x: h.x, z: h.z }); }
    fb.ack('move');
  }
  c.mode = null;
}

function releaseCarpet(c: Ctx, s: { x: number; z: number }, kind: 'carpet' | 'strafe') {
  const h = c.hover; let dx = h.x - s.x, dz = h.z - s.z; const l = Math.hypot(dx, dz);
  if (l < 8) { const hq = ownHq(c); dx = s.x - (hq?.cx ?? 0); dz = s.z - (hq?.cz ?? 0); }
  const n = Math.hypot(dx, dz) || 1;
  c.client.send({ c: 'power', pid: c.me, kind, x: s.x - dx / n * 45, z: s.z - dz / n * 45, x2: s.x + dx / n * 45, z2: s.z + dz / n * 45 });
  c.mode = null; c.carpet = null;
}
