import { canBuildWith, isInf } from '../../sim/config';
import type { Ctx } from '../ctx';
import type { Feedback } from './feedback';
import type { Pointer } from './pointer';
import { recoverableWreck } from './picking';
import { hasHabit, isEnemyBuilding, mineOf, myTeam, rallyTarget, rubbleAt, seats, workable } from './rules';

export class Commands {
  constructor(private ctx: Ctx, private fb: Feedback, private pointer: Pointer) {}

  issue(shift: boolean, force = false) {
    const c = this.ctx, fb = this.fb, ids = [...c.sel].filter((id) => c.client.unitById.get(id)?.owner === c.me), h = c.hover;
    if (!h.ok) return;
    if (!ids.length) { const bid = rallyTarget(c); if (bid !== undefined) { fb.ping(h.x, h.z, '#7dd3ff'); c.client.send({ c: 'rally', pid: c.me, bid, x: h.x, z: h.z }); } return; }
    if (force) {
      const shooters = h.unit ? ids.filter((id) => id !== h.unit!.id) : ids;
      if (!shooters.length) return;
      if (h.unit) { fb.ping(h.unit.x, h.unit.z, '#ff5940'); c.client.send({ c: 'forceFire', ids: shooters, x: h.unit.x, z: h.unit.z, uid: h.unit.id }); }
      else if (h.bld) { fb.ping(h.bld.cx, h.bld.cz, '#ff5940'); c.client.send({ c: 'forceFire', ids, x: h.bld.cx, z: h.bld.cz, bid: h.bld.id }); }
      else { fb.ping(h.x, h.z, '#ff5940'); c.client.send({ c: 'forceFire', ids, x: h.x, z: h.z }); }
      fb.ack('attack'); return;
    }
    const kind = (id: number) => c.client.unitById.get(id)?.kind;
    const squads = ids.filter((id) => isInf(kind(id) ?? 'tank')), builders = ids.filter((id) => canBuildWith(kind(id) ?? 'tank')), haulers = ids.filter((id) => kind(id) === 'worker' || kind(id) === 'truck');
    const wreck = builders.length ? recoverableWreck(c, this.pointer.x, this.pointer.y) : null;
    if (wreck) { fb.ping(wreck.x, wreck.z, '#7dff9a'); c.client.send({ c: 'recover', ids: builders, wid: wreck.id, q: shift }); fb.ack('repair'); return; }
    const rubble = builders.length && hasHabit(c, 'dominion') && !h.bld ? rubbleAt(c, h.x, h.z) : undefined;
    if (rubble) { fb.ping(rubble.cx, rubble.cz, '#f2b33d'); c.client.send({ c: 'fort', pid: c.me, bid: rubble.id, ids: builders, q: shift }); fb.ack('build'); return; }
    if (h.unit && h.unit.team !== myTeam(c)) { fb.ping(h.unit.x, h.unit.z, '#ff4d4d'); c.client.send({ c: 'attack', ids, tk: 'u', tid: h.unit.id, q: shift }); fb.ack('attack'); return; }
    if (h.unit && h.unit.owner === c.me && seats(c, h.unit) && squads.some((id) => id !== h.unit!.id)) {
      const v = h.unit, riders = squads.filter((id) => id !== v.id), rest = ids.filter((id) => !riders.includes(id) && id !== v.id);
      fb.ping(v.x, v.z, '#5ad1ff'); c.client.send({ c: 'board', ids: riders, tid: v.id, q: shift });
      if (rest.length) c.client.send({ c: 'move', ids: rest, x: v.x, z: v.z, attack: false, q: shift });
      fb.ack('move'); return;
    }
    if (h.bld) {
      if (isEnemyBuilding(c, h.bld)) { fb.ping(h.bld.cx, h.bld.cz, '#ff4d4d'); c.client.send({ c: 'attack', ids, tk: 'b', tid: h.bld.id, q: shift }); fb.ack('attack'); return; }
      if (workable(c, h.bld) && builders.length) { fb.ping(h.bld.cx, h.bld.cz, '#f2b33d'); c.client.send({ c: 'buildAt', ids: builders, bid: h.bld.id, q: shift }); const rest = ids.filter((id) => !builders.includes(id)); if (rest.length) c.client.send({ c: 'move', ids: rest, x: h.x, z: h.z, attack: false, q: shift }); fb.ack(h.bld.construct < 1 ? 'build' : 'repair'); return; }
      if (h.bld.type === 'tunnel' && h.bld.owner === c.me && h.bld.construct >= 1) { fb.ping(h.bld.cx, h.bld.cz, '#d9b46a'); c.client.send({ c: 'garrison', ids, bid: h.bld.id, q: shift }); return; }
      if (h.bld.capacity > 0 && squads.length) { fb.ping(h.bld.cx, h.bld.cz, '#5ad1ff'); c.client.send({ c: 'garrison', ids: squads, bid: h.bld.id, q: shift }); return; }
    }
    if (h.pt?.kind === 'supply' && haulers.length) { fb.ping(h.pt.x, h.pt.z, '#f2d35a'); c.client.send({ c: 'harvest', ids: haulers, pt: h.pt.id, q: shift }); const rest = ids.filter((id) => !haulers.includes(id)); if (rest.length) c.client.send({ c: 'move', ids: rest, x: h.pt.x, z: h.pt.z, attack: false, q: shift }); fb.ack('move'); return; }
    const tx = h.pt ? h.pt.x : h.x, tz = h.pt ? h.pt.z : h.z;
    fb.ping(tx, tz, shift ? '#7dd3ff' : '#7dff9a'); c.client.send({ c: 'move', ids, x: tx, z: tz, attack: false, q: shift }); fb.ack('move');
  }
}
