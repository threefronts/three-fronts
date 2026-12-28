import * as THREE from 'three';
import { FX_LAYER, occluded, SOFT } from './stage';
import type { SimClient } from '../client/client';

const CAP = 64;

export class Lasers {
  private a = new Float32Array(CAP * 4); private b = new Float32Array(CAP * 4); private time = { value: 0 }; mesh: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position);
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: this.time, ...SOFT },
      vertexShader: `attribute vec4 aA, aB; varying vec2 vQ; varying float vL, vK, vD;
        void main(){ vQ = position.xy + 0.5; vK = aA.w; vD = aB.w; vec3 d = aB.xyz - aA.xyz, cz = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), sd = normalize(cross(d, cz) + 1e-5);
          vL = length(d) * vQ.x; gl_Position = projectionMatrix * viewMatrix * vec4(aA.xyz + d * vQ.x + sd * position.y * 0.35, 1.0); }`,
      fragmentShader: occluded(`uniform float uTime; varying vec2 vQ; varying float vL, vK, vD;
        void main(){ float core = exp(-abs(vQ.y * 2.0 - 1.0) * 9.0), ends = smoothstep(0.0, 1.5, vL) * smoothstep(0.0, 0.08, 1.0 - vQ.x);
          float dash = smoothstep(0.3, 0.5, fract(vL * 0.35 - uTime * 2.5)) * smoothstep(1.0, 0.8, fract(vL * 0.35 - uTime * 2.5));
          float shimmer = 0.8 + 0.2 * sin(vL * 1.7 - uTime * 30.0), k = mix(dash * (0.35 + 0.65 * vK), shimmer, vD);
          gl_FragColor = vec4(vec3(1.0, 0.16 + 0.6 * core * core, 0.1 + 0.4 * core * core) * core * ends * k * 1.4, 1.0); }`),
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 13; this.mesh.layers.set(FX_LAYER); scene.add(this.mesh);
  }

  update(dt: number, c: SimClient) {
    this.time.value = (this.time.value + dt) % 1000;
    const A = this.a, B = this.b, g = this.mesh.geometry as THREE.InstancedBufferGeometry; let n = 0;
    for (const u of c.units) {
      if (n >= CAP || u.garrison || !(u.lock > 0)) continue;
      const t = c.unitById.get(u.target); if (!t || t.garrison) continue;
      A[n * 4] = u.x; A[n * 4 + 1] = u.y + 1.3; A[n * 4 + 2] = u.z; A[n * 4 + 3] = Math.min(1, u.lock);
      B[n * 4] = t.x; B[n * 4 + 1] = t.y + 1; B[n * 4 + 2] = t.z; B[n * 4 + 3] = u.lock >= 1 ? 1 : 0;
      n++;
    }
    g.instanceCount = n;
    if (n > 0) for (const a of [g.attributes.aA, g.attributes.aB] as THREE.InstancedBufferAttribute[]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}
