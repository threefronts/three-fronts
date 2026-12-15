import * as THREE from 'three';
import type { SimClient } from '../client/client';
import type { Bridge } from '../sim/bridges';

const SEGS = 9, DECK_T = 0.9, RAIL_H = 1.0, RAIL_W = 0.35, LIFT = 0.12, FALL_S = 2.4, SINK = 6, PIER_W = 1.6;
const deckMat = new THREE.MeshStandardMaterial({ color: 0x45484c, roughness: 0.9 });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8e887a, roughness: 0.95 });
const railMat = new THREE.MeshStandardMaterial({ color: 0x6d6a63, roughness: 0.8, metalness: 0.2 });

interface Piece { o: THREE.Object3D; k: number; v: THREE.Vector3; spin: THREE.Vector3; delay: number }
interface View { br: Bridge; root: THREE.Group; pieces: Piece[]; down: boolean; t: number }

// A real model on top of the sim's terrain causeway; when the sim blows the span the gap pieces tumble into the river.
export class BridgeView {
  private views: View[] = [];
  constructor(private scene: THREE.Scene, private client: SimClient) {
    for (const br of client.bridges) this.views.push(this.build(br));
  }

  private build(br: Bridge): View {
    const t = this.client.terrain, root = new THREE.Group(), pieces: Piece[] = [];
    const [ax, az] = br.a, [bx, bz] = br.b, len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az), ha = t.heightAt(ax, az), hb = t.heightAt(bx, bz), wl = t.waterLevel;
    const seg = len / SEGS, W = br.hw * 2 + 0.6, mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
    for (let i = 0; i < SEGS; i++) {
      const k = (i + 0.5) / SEGS, y = ha + (hb - ha) * k + LIFT, g = new THREE.Group();
      g.position.set(ax + (bx - ax) * k, y, az + (bz - az) * k); g.rotation.y = yaw;
      const deck = mesh(new THREE.BoxGeometry(W, DECK_T, seg * 1.01), deckMat); deck.position.y = -DECK_T / 2; g.add(deck);
      const girder = mesh(new THREE.BoxGeometry(W * 0.7, 0.8, seg * 1.01), stoneMat); girder.position.y = -DECK_T - 0.4; g.add(girder);
      for (const s of [-1, 1]) { const rail = mesh(new THREE.BoxGeometry(RAIL_W, RAIL_H, seg * 1.01), railMat); rail.position.set(s * (W / 2 - RAIL_W / 2), RAIL_H / 2, 0); g.add(rail); }
      root.add(g); pieces.push({ o: g, k, v: new THREE.Vector3(), spin: new THREE.Vector3(), delay: 0 });
    }
    for (let i = 1; i < SEGS; i++) {
      const k = i / SEGS; if (k < br.gap[0] || k > br.gap[1]) continue;
      const top = ha + (hb - ha) * k - DECK_T - 0.6, h = top - (wl - 2.5), p = mesh(new THREE.BoxGeometry(W * 0.9, h, PIER_W), stoneMat);
      p.position.set(ax + (bx - ax) * k, top - h / 2, az + (bz - az) * k); p.rotation.y = yaw; root.add(p);
      pieces.push({ o: p, k, v: new THREE.Vector3(), spin: new THREE.Vector3(), delay: 0 });
    }
    this.scene.add(root);
    const v: View = { br, root, pieces, down: br.down, t: 0 };
    if (br.down) for (const p of this.gap(v)) p.o.visible = false;
    return v;
  }

  private gap(v: View) { return v.pieces.filter((p) => p.k >= v.br.gap[0] - 0.02 && p.k <= v.br.gap[1] + 0.02); }

  update(dt: number) {
    for (const v of this.views) {
      if (v.br.down && !v.down) {
        v.down = true; v.t = 0;
        for (const p of this.gap(v)) { const mid = (p.k - 0.5) * 2; p.delay = Math.abs(mid) * 0.35; p.v.set(mid * 2, 3 + Math.random() * 3, (Math.random() - 0.5) * 2); p.spin.set((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2.4); }
      }
      if (!v.down || v.t > FALL_S + SINK) continue;
      v.t += dt; const wl = this.client.terrain.waterLevel;
      for (const p of this.gap(v)) {
        if (v.t < p.delay || !p.o.visible) continue;
        const o = p.o, wet = o.position.y < wl;
        p.v.y -= (wet ? 3 : 22) * dt; p.v.multiplyScalar(wet ? 0.92 : 1);
        o.position.addScaledVector(p.v, dt); o.rotation.x += p.spin.x * dt; o.rotation.z += p.spin.z * dt;
        if (o.position.y < wl - SINK) o.visible = false;
      }
    }
  }
}
