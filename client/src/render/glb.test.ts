import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { indexVertices } from './glb';

describe('indexVertices', () => {
  it('draws the same vertices from fewer copies', () => {
    const source = new THREE.BoxGeometry(1, 2, 3).toNonIndexed(), out = indexVertices(source);
    expect(out.attributes.position.count).toBeLessThan(source.attributes.position.count);
    for (const name of Object.keys(source.attributes)) expect(out.toNonIndexed().attributes[name].array).toEqual(source.attributes[name].array);
  });
});
