import type { World } from '../sim/world';

const EVERY = 10, MOMENTS = new Set(['defeat', 'captured', 'heroLost', 'bridge', 'rankUp']);
export interface Moment { t: number; k: string; owner: number; v?: string | number }
export interface Sample { t: number; army: number[]; earned: number[]; kills: number[] }
export interface Report { m: 'report'; map: string; samples: Sample[]; deaths: number[]; moments: Moment[] }

const sample = (w: World): Sample => {
  const army = w.players.map(() => 0);
  for (const u of w.units) army[u.owner] += w.players[u.owner].defs[u.kind].cost;
  return { t: w.time, army, earned: w.players.map((p) => Math.round(p.earned)), kills: w.players.map((p) => p.kills) };
};

export class Recorder {
  private next = 0; private samples: Sample[] = []; private deaths: number[] = []; private moments: Moment[] = [];

  record(w: World) {
    for (const e of w.events) {
      if (e.t === 'death') this.deaths.push(Math.round(e.x), Math.round(e.z), e.owner);
      else if (MOMENTS.has(e.t)) this.moments.push({ t: w.time, k: e.t, owner: e.owner ?? -1, v: e.k ?? e.rank });
    }
    if (w.time < this.next) return;
    this.next = w.time + EVERY;
    this.samples.push(sample(w));
  }

  report(w: World): Report { return { m: 'report', map: w.map.id, samples: [...this.samples, sample(w)], deaths: this.deaths, moments: this.moments }; }
}
