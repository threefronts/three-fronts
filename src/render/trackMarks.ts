import * as THREE from 'three';

const STEP = 0.3;
interface Mark { x: number; y: number; z: number; yaw: number; w: number; l: number; life: number; t: number }
export interface MarkStyle { cap: number; opacity: number; geo: THREE.BufferGeometry }

export const treadStyle = (): MarkStyle => ({ cap: 1200, opacity: 0.34, geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) });
export const footStyle = (): MarkStyle => ({ cap: 2400, opacity: 0.26, geo: new THREE.CircleGeometry(0.5, 7).rotateX(-Math.PI / 2) });

export class TrackMarks {
  private mesh: THREE.InstancedMesh;
  private marks: Mark[] = [];
  private head = 0; private last = 0; private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, private style: MarkStyle) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1c1712, transparent: true, opacity: style.opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.mesh = new THREE.InstancedMesh(style.geo, mat, style.cap);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.mesh);
  }

  private add(k: Mark) { if (this.marks.length < this.style.cap) this.marks.push(k); else { this.marks[this.head] = k; this.head = (this.head + 1) % this.style.cap; } }

  print(x: number, y: number, z: number, yaw: number, w: number, l: number, life: number, now: number) { this.add({ x, y: y + 0.05, z, yaw, w, l, life: life * 1000, t: now }); }

  drop(x: number, y: number, z: number, yaw: number, gauge: number, now: number) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (const side of [-1, 1]) this.print(x - sn * gauge * side, y, z - cs * gauge * side, yaw, 0.6, 1.9, 45, now);
  }

  update(now: number) {
    if (now - this.last < STEP * 1000) return; this.last = now;
    let n = 0;
    for (const k of this.marks) {
      const f = 1 - (now - k.t) / k.life; if (f <= 0) continue;
      this.m.compose(this.p.set(k.x, k.y, k.z), this.q.setFromAxisAngle(this.up, k.yaw), this.s.set(k.l, 1, k.w * Math.min(1, f * 3)));
      this.mesh.setMatrixAt(n++, this.m);
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
