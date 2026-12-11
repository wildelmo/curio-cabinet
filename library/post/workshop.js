import * as THREE from 'three';
import { GeoBag, mat, tube } from '../core/geometry.js';

export const TAU = 2 * Math.PI;
export const gold = 0xeaa845, brass = 0xb76c30, ink = 0x231a30, oak = 0x633442;
export const teal = 0x13616a, red = 0xb12440, cream = 0xffdfa6, honey = 0xffbb51;

// A batch can contain small assemblies with their own coordinate systems,
// such as a dormer or a window repeated around a tower.
export class Work extends GeoBag {
  place(x, y, z, yaw, fn) {
    const previous = this.frame;
    this.frame = (previous?.clone() || new THREE.Matrix4()).multiply(mat(x, y, z, 0, yaw));
    fn();
    this.frame = previous;
  }
  part(g, color, m, finish = 'enamel') {
    if (this.frame) m = this.frame.clone().multiply(m || new THREE.Matrix4());
    this.add(g, m, finish, color);
  }
  box(c, x, y, z, w, h, d, roll = 0, finish, pitch = 0) {
    this.part(new THREE.BoxGeometry(w,h,d), c, mat(x,y,z,pitch,0,roll), finish);
  }
  drum(c, x, y, z, bottom, top, h, n = 12, finish, rx = 0, rz = 0) {
    this.part(new THREE.CylinderGeometry(top,bottom,h,n), c, mat(x,y,z,rx,0,rz), finish);
  }
  orb(c, x,y,z, r, h = r, d = r, finish, detail = 0) {
    this.part(new THREE.IcosahedronGeometry(1,detail), c, mat(x,y,z,0,0,0,r,h,d), finish);
  }
  rod(c, a, b, r, finish, n = 5) {
    const p = new THREE.Vector3(...a), v = new THREE.Vector3(...b).sub(p);
    const g = new THREE.CylinderGeometry(r,r,v.length(),n,1,true);
    p.addScaledVector(v,.5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()));
    this.part(g, c, mat(p.x,p.y,p.z),finish);
  }
  wire(c, points, radius, segments = 12, finish, closed = false) {
    this.part(tube(points,radius,{ radial: 5, segments, closed }),c,null,finish);
  }
  star(x,y,z,r,points=5,finish='light') {
    const shape = new THREE.Shape();
    for (let i=0; i<2*points; i++) {
      const a = TAU*i/(2*points), d = i%2 ? r*.4 : r;
      shape[i ? 'lineTo' : 'moveTo'](Math.sin(a)*d,Math.cos(a)*d);
    }
    this.part(new THREE.ExtrudeGeometry(shape,{ depth:.1,bevelEnabled:false }),0xffdf75,mat(x,y,z),finish);
  }
  finish(mats,name) {
    return this.build(mats,{ name, castShadow:false, receiveShadow:false });
  }
}
