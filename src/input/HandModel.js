import * as THREE from 'three';

/**
 * A tracked hand drawn from its 25 joint poses as an ivory kid glove with a
 * brass cuff: one instanced mesh of spheres (the knuckles, the fingertips and
 * a flattened palm) and one of cylinders (the finger bones and the cuff), so
 * two draw calls per hand. It lives inside three's XRHandSpace, whose
 * visibility three switches with tracking, so it shows only while the hand is
 * tracked. The thumb and index tips warm to gold as a pinch closes on
 * something, and glow when the pinch acts: hands have no haptics.
 */
const FINGERS = [
  ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
  ['index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'],
  ['middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip'],
  ['ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip'],
  ['pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'],
];
const JOINTS = ['wrist', ...FINGERS.flat()];
const BONES = [];
for (const f of FINGERS) {
  BONES.push(['wrist', f[0]]);
  for (let i = 1; i < f.length; i++) BONES.push([f[i - 1], f[i]]);
}
const N_SPHERES = JOINTS.length + 1; // + the palm
const N_CYL = BONES.length + 1; // + the cuff
const PALM = JOINTS.length;
const CUFF = BONES.length;
const TIP_INDEX = JOINTS.indexOf('index-finger-tip');
const TIP_THUMB = JOINTS.indexOf('thumb-tip');

const IVORY = new THREE.Color(0xeee3cb);
const BRASS = new THREE.Color(0x9a6a26);
const GOLD = new THREE.Color(0xffc861);
const GLOW = new THREE.Color(0xffe2a0).multiplyScalar(1.6);

// shared by every hand (two hands, one shader program)
let shared = null;
function sharedResources() {
  if (shared) return shared;
  shared = {
    sphere: new THREE.SphereGeometry(1, 10, 7),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 9, 1, false).translate(0, 0.5, 0),
    material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.0 }),
  };
  return shared;
}

const _p = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const _Y = new THREE.Vector3(0, 1, 0);
const _toForearm = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class HandModel {
  constructor(side) {
    const { sphere, cylinder, material } = sharedResources();
    this.group = new THREE.Group();
    this.group.name = `hand-model:${side}`;
    this.joints = new THREE.InstancedMesh(sphere, material, N_SPHERES);
    this.bones = new THREE.InstancedMesh(cylinder, material, N_CYL);
    for (const m of [this.joints, this.bones]) {
      m.frustumCulled = false; // the instances move every frame; the bounds would be stale
      m.castShadow = false;
      m.receiveShadow = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
    }
    for (let i = 0; i < N_SPHERES; i++) {
      this.joints.setMatrixAt(i, ZERO);
      this.joints.setColorAt(i, IVORY);
    }
    for (let i = 0; i < N_CYL; i++) {
      this.bones.setMatrixAt(i, ZERO);
      this.bones.setColorAt(i, i === CUFF ? BRASS : IVORY);
    }
    this.joints.name = `hand-joints:${side}`;
    this.bones.name = `hand-bones:${side}`;
    this.group.visible = false;
    this._cue = -1;
  }

  /**
   * Pose the glove from three's hand joints. `cue`: 0 idle, up to 1 as a
   * pinch closes on something it would act on, 2 while the pinch acts.
   */
  update(hand, show, cue = 0) {
    this.group.visible = show;
    if (!show) return;
    const J = hand.joints;
    for (let i = 0; i < JOINTS.length; i++) {
      const j = J[JOINTS[i]];
      if (!j) {
        this.joints.setMatrixAt(i, ZERO);
        continue;
      }
      const r = j.jointRadius || 0.008;
      _s.setScalar(i === 0 ? r * 1.1 : r);
      _m.compose(j.position, j.quaternion, _s);
      this.joints.setMatrixAt(i, _m);
    }
    for (let i = 0; i < BONES.length; i++) {
      const ja = J[BONES[i][0]], jb = J[BONES[i][1]];
      if (!ja || !jb) {
        this.bones.setMatrixAt(i, ZERO);
        continue;
      }
      _d.subVectors(jb.position, ja.position);
      const len = _d.length();
      if (len < 1e-5) {
        this.bones.setMatrixAt(i, ZERO);
        continue;
      }
      _q.setFromUnitVectors(_Y, _d.divideScalar(len));
      const r = ((ja.jointRadius || 0.008) + (jb.jointRadius || 0.008)) * 0.48;
      _s.set(r, len, r);
      _m.compose(ja.position, _q, _s);
      this.bones.setMatrixAt(i, _m);
    }
    // palm: a flattened sphere from the wrist to the knuckles, in the wrist's frame
    const w = J['wrist'], ki = J['index-finger-phalanx-proximal'], km = J['middle-finger-phalanx-proximal'], kp = J['pinky-finger-phalanx-proximal'];
    if (w && ki && km && kp) {
      _p.lerpVectors(w.position, km.position, 0.55);
      const width = _a.copy(ki.position).distanceTo(_b.copy(kp.position));
      const length = w.position.distanceTo(km.position);
      _s.set(width * 0.5 + 0.008, 0.0145, length * 0.5 + 0.006);
      _m.compose(_p, w.quaternion, _s);
      this.joints.setMatrixAt(PALM, _m);
      // cuff: a short brass band from the wrist back along the forearm (wrist +Z)
      _q.copy(w.quaternion).multiply(_toForearm);
      _p.set(0, 0, 0.004).applyQuaternion(w.quaternion).add(w.position);
      _s.set(width * 0.36 + 0.006, 0.036, 0.022);
      _m.compose(_p, _q, _s);
      this.bones.setMatrixAt(CUFF, _m);
    } else {
      this.joints.setMatrixAt(PALM, ZERO);
      this.bones.setMatrixAt(CUFF, ZERO);
    }
    this.joints.instanceMatrix.needsUpdate = true;
    this.bones.instanceMatrix.needsUpdate = true;
    // the fingertip cue (colours change only when it does)
    const k = Math.round(cue * 20) / 20;
    if (k !== this._cue) {
      this._cue = k;
      if (k >= 2) _c.copy(GLOW);
      else _c.copy(IVORY).lerp(GOLD, Math.min(1, k));
      this.joints.setColorAt(TIP_INDEX, _c);
      this.joints.setColorAt(TIP_THUMB, _c);
      this.joints.instanceColor.needsUpdate = true;
    }
  }
}
