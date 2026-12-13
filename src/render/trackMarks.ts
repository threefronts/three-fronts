import * as THREE from 'three';

const CAP = 1200, LIFE = 45, STEP = 0.3;

export class TrackMarks {
  private mesh: THREE.InstancedMesh;
  private marks: { x: number; y: number; z: number; yaw: number; w: number; t: number }[] = [];
  private head = 0; private last = 0; private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1c1712, transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, CAP);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.mesh);
  }

  drop(x: number, y: number, z: number, yaw: number, gauge: number, now: number) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (const side of [-1, 1]) {
      const e = { x: x - sn * gauge * side, y: y + 0.05, z: z - cs * gauge * side, yaw, w: 0.6, t: now };
      if (this.marks.length < CAP) this.marks.push(e); else { this.marks[this.head] = e; this.head = (this.head + 1) % CAP; }
    }
  }

  update(now: number) {
    if (now - this.last < STEP * 1000) return; this.last = now;
    let n = 0;
    for (const k of this.marks) {
      const f = 1 - (now - k.t) / (LIFE * 1000); if (f <= 0) continue;
      this.m.compose(this.p.set(k.x, k.y, k.z), this.q.setFromAxisAngle(this.up, k.yaw), this.s.set(1.9, 1, k.w * Math.min(1, f * 3)));
      this.mesh.setMatrixAt(n++, this.m);
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
