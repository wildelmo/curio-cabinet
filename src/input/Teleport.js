import * as THREE from 'three';
import { LAYOUT } from '../app/Hall.js';

/**
 * Where the viewer may stand, as rig positions (the rig carries the headset's
 * floor origin): anywhere in the room up to ROOM_R from its centre, or, in a
 * big view with a walkway, on the walkway ring. Smooth walking (the stick)
 * and teleporting both go through clampRig, so they keep exactly the same
 * bounds.
 */
export const ROOM_R = 8.3;

export function rigBounds(stage) {
  const walk = stage.mode === 'life' ? stage.lifeView?.walkway : null;
  return walk ? [walk[0] + 0.3, walk[1] - 0.3] : [0, ROOM_R];
}

/** stay in the room, or on the walkway around a floating big view (moves `pos` in place) */
export function clampRig(pos, stage) {
  const [min, max] = rigBounds(stage);
  const r = Math.hypot(pos.x, pos.z);
  if (r > max) pos.multiplyScalar(max / r);
  else if (r < min && r > 1e-3) pos.multiplyScalar(min / r);
  return pos;
}

const MIN_HOP = 0.45; // ignore landings closer than this to where you stand (a pinch aimed at your feet)
const FAR = 12;
const FADE_OUT = 0.12, FADE_HOLD = 0.05, FADE_IN = 0.2;

/**
 * Teleport: point at the floor (the hall's floor, or the walkway of a big
 * view), press, and let go to blink there. A marker shows where you will
 * land: faint while a hand aims, bright while the pinch or trigger is held.
 * The landing is the spot you pointed at, moved by the same clamp the stick
 * walk uses, so you can never land outside the room or off the walkway.
 */
export class Teleport {
  constructor(app) {
    this.app = app;
    this.aims = { left: makeAim(), right: makeAim() };
    this.blink = null;
    this._head = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._rig = new THREE.Vector3();
    this.floor = null;

    const tex = markerTexture();
    const geo = new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2);
    this.markers = {};
    for (const side of ['left', 'right']) {
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
      const m = new THREE.Mesh(geo, mat);
      m.name = `teleport-marker:${side}`;
      m.renderOrder = 5;
      m.visible = false;
      this.markers[side] = m;
    }
    const fadeMat = new THREE.MeshBasicMaterial({ color: 0x0a0604, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false });
    this.fade = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 8), fadeMat);
    this.fade.name = 'teleport-fade';
    this.fade.renderOrder = 1000;
    this.fade.frustumCulled = false;
    this.fade.visible = false;
    this.count = 0; // teleports done (tests)
  }

  attach(scene) {
    scene.add(this.markers.left, this.markers.right, this.fade);
  }

  get busy() {
    return !!this.blink;
  }

  /** is the surface under (x, z) one you can stand on in this view? */
  standable(x, z) {
    const app = this.app;
    const stage = app.stage;
    const r = Math.hypot(x, z);
    if (stage.mode === 'life' && stage.walkway) {
      const w = stage.lifeView.walkway;
      return r >= w[0] && r <= w[1];
    }
    this.floor ||= app.hall.group.getObjectByName('floor');
    if (!this.floor || !this.floor.visible || !app.hall.group.visible) return false;
    if (r > LAYOUT.hallR - 0.1) return false;
    // not into the display table
    if (stage.mode !== 'life' && Math.hypot(x - LAYOUT.table.x, z - LAYOUT.table.z) < LAYOUT.tableR + 0.25) return false;
    return true;
  }

  /**
   * Aim one hand's ray at the floor (y = 0). `blockedAt` is the distance to
   * anything in the way (the control panel's board). Returns whether there
   * is a landing, and keeps it for arm/go.
   */
  aim(side, origin, dir, camera, blockedAt = Infinity) {
    const a = this.aims[side];
    a.valid = false;
    if (this.blink || dir.y > -0.03) return false;
    const t = -origin.y / dir.y;
    if (t <= 0 || t > FAR || t >= blockedAt) return false;
    const p = this._p.copy(origin).addScaledVector(dir, t);
    if (!this.standable(p.x, p.z)) return false;
    camera.getWorldPosition(this._head);
    this._head.y = 0;
    p.y = 0;
    if (p.distanceTo(this._head) < MIN_HOP) return false;
    // where the rig must go to put your head over p, kept in bounds
    const rig = this.app.rig.position;
    this._rig.copy(rig).add(p).sub(this._head);
    this._rig.y = rig.y;
    a.rigFrom.copy(this._rig);
    clampRig(this._rig, this.app.stage);
    a.rigTo.copy(this._rig);
    // the marker shows where your head will actually be
    a.point.copy(p).add(this._rig).sub(a.rigFrom);
    a.point.y = 0;
    a.distance = t;
    a.valid = true;
    return true;
  }

  /** marker look for a side: 0 hidden, 1 aiming, 2 held */
  show(side, level) {
    const a = this.aims[side];
    const m = this.markers[side];
    const on = level > 0 && a.valid && !this.blink;
    m.visible = on;
    if (!on) return;
    m.position.set(a.point.x, 0.012, a.point.z);
    m.material.opacity = level >= 2 ? 0.95 : 0.6;
    m.scale.setScalar(level >= 2 ? 1 : 0.8);
  }

  /** blink to the side's last landing */
  go(side) {
    const a = this.aims[side];
    if (!a.valid || this.blink) return false;
    this.blink = { t: 0, to: a.rigTo.clone(), moved: false };
    this.markers.left.visible = this.markers.right.visible = false;
    return true;
  }

  update(dt, camera) {
    const b = this.blink;
    if (b) {
      b.t += dt;
      if (!b.moved && b.t >= FADE_OUT) {
        const rig = this.app.rig;
        rig.position.x = b.to.x;
        rig.position.z = b.to.z;
        rig.updateMatrixWorld(true);
        b.moved = true;
        this.count++;
        this.app.audio.ui('select');
      }
      let k;
      if (b.t < FADE_OUT) k = b.t / FADE_OUT;
      else if (b.t < FADE_OUT + FADE_HOLD) k = 1;
      else k = 1 - (b.t - FADE_OUT - FADE_HOLD) / FADE_IN;
      this.fade.material.opacity = THREE.MathUtils.clamp(k, 0, 1);
      if (b.t >= FADE_OUT + FADE_HOLD + FADE_IN) this.blink = null;
    }
    this.fade.visible = !!this.blink;
    if (this.fade.visible) camera.getWorldPosition(this.fade.position);
    for (const m of [this.markers.left, this.markers.right]) if (m.visible) m.rotation.y += dt * 0.8;
  }
}

function makeAim() {
  return { valid: false, point: new THREE.Vector3(), rigFrom: new THREE.Vector3(), rigTo: new THREE.Vector3(), distance: 0 };
}

/** a brass compass-rose ring with a soft glow, drawn once */
function markerTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,214,140,0.55)');
  g.addColorStop(0.55, 'rgba(255,190,100,0.18)');
  g.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(255,224,160,1)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.27, 0, Math.PI * 2);
  ctx.stroke();
  // four compass points
  ctx.fillStyle = 'rgba(255,224,160,1)';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const cx = S / 2 + Math.cos(a) * S * 0.36, cy = S / 2 + Math.sin(a) * S * 0.36;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22);
    ctx.lineTo(cx + Math.cos(a + Math.PI / 2) * 9, cy + Math.sin(a + Math.PI / 2) * 9);
    ctx.lineTo(cx - Math.cos(a + Math.PI / 2) * 9, cy - Math.sin(a + Math.PI / 2) * 9);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 9, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
