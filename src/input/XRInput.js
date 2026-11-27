import * as THREE from 'three';
import { TIP_OFFSET } from './HandState.js';
import { HandModel } from './HandModel.js';

/**
 * Reads Meta Quest Touch controllers (xr-standard gamepad mapping) and
 * tracked hands, publishing into the shared HandState objects.
 *
 * Touch mapping: buttons[0] trigger, [1] squeeze, [3] thumbstick press,
 * [4] A/X, [5] B/Y; axes[2], axes[3] thumbstick.
 *
 * Tracked hands: the target ray (Quest's own emulated hand ray) points, the
 * index tip is the tip, and a pinch (button 0 of the hand's gamepad, or
 * three's pinch events when there is no gamepad) is the trigger. A pinch that
 * starts while the palm faces the head is the system menu gesture and is
 * ignored until the fingers open again. Hands have no squeeze, sticks or
 * buttons: Interaction turns the one pinch into press, grab or teleport.
 */
const PALM_FACING = 0.55; // cos of the angle between the palm and the way to the head
const PALM_RELEASE = 0.4; // hysteresis: stop counting as facing below this

export class XRInput {
  constructor(renderer, rig, hands) {
    this.renderer = renderer;
    this.rig = rig;
    this.hands = hands;
    this.slots = [];
    for (let i = 0; i < 2; i++) {
      const ray = renderer.xr.getController(i);
      const grip = renderer.xr.getControllerGrip(i);
      const hand = renderer.xr.getHand(i);
      ray.name = `xr-ray-${i}`;
      grip.name = `xr-grip-${i}`;
      hand.name = `xr-hand-${i}`;
      rig.add(ray, grip, hand);
      // the glove lives in three's hand space, which three shows only while a hand is tracked
      const model = new HandModel(i);
      hand.add(model.group);
      hand.userData.model = model;
      const slot = { ray, grip, hand, source: null, state: null, pinching: false };
      ray.addEventListener('connected', (e) => this.onConnected(slot, e.data));
      ray.addEventListener('disconnected', () => this.onDisconnected(slot));
      hand.addEventListener('pinchstart', () => (slot.pinching = true));
      hand.addEventListener('pinchend', () => (slot.pinching = false));
      this.slots.push(slot);
    }
    this.onConnect = null; // callback(handState)
    this._head = new THREE.Vector3();
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._palm = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._one = new THREE.Vector3(1, 1, 1);
  }

  onConnected(slot, source) {
    let handedness = source.handedness;
    if (handedness !== 'left' && handedness !== 'right') {
      handedness = this.hands.right.connected ? 'left' : 'right';
    }
    const hs = this.hands[handedness];
    // a source of the same hand that is still listed in another slot (a swap
    // whose removal has not arrived yet) no longer owns this HandState
    for (const other of this.slots) if (other !== slot && other.state === hs) other.state = null;
    slot.source = source;
    slot.state = hs;
    hs.connected = true;
    hs.source = source;
    hs.gamepad = source.gamepad || null;
    hs.isTrackedHand = !!source.hand;
    hs.ray = slot.ray;
    hs.grip = slot.grip;
    hs.handObject = slot.hand;
    hs.handVisible = false;
    hs.pinchRaw = false;
    hs.pinchBlocked = false;
    hs.palmFacing = false;
    hs.hasHold = false;
    if (this.onConnect) this.onConnect(hs, slot);
  }

  onDisconnected(slot) {
    const hs = slot.state;
    // only clear the HandState if this slot still owns it
    if (hs && hs.source === slot.source) {
      hs.connected = false;
      hs.gamepad = null;
      hs.trigger = 0;
      hs.squeeze = 0;
      hs.stick.set(0, 0);
      hs.setButtons({});
      hs.handVisible = false;
      hs.pinchRaw = false;
      hs.pinchBlocked = false;
      hs.palmFacing = false;
      hs.hasHold = false;
    }
    slot.source = null;
    slot.state = null;
    slot.pinching = false;
  }

  update(dt) {
    for (const slot of this.slots) {
      const hs = slot.state;
      if (!hs) continue;
      const src = slot.source;
      if (hs.isTrackedHand) this.updateHand(slot, hs, src);
      else {
        hs.updateTipFromRay(TIP_OFFSET);
        const gp = src.gamepad;
        if (gp) {
          const b = gp.buttons;
          const a = gp.axes;
          hs.trigger = b[0] ? b[0].value || (b[0].pressed ? 1 : 0) : 0;
          hs.squeeze = b[1] ? b[1].value || (b[1].pressed ? 1 : 0) : 0;
          const sx = a.length >= 4 ? a[2] : a[0] || 0;
          const sy = a.length >= 4 ? a[3] : a[1] || 0;
          hs.stick.set(Math.abs(sx) < 0.12 ? 0 : sx, Math.abs(sy) < 0.12 ? 0 : sy);
          hs.setButtons({
            primary: !!(b[4] && b[4].pressed),
            secondary: !!(b[5] && b[5].pressed),
            stickDown: !!(b[3] && b[3].pressed),
          });
        }
      }
      hs.commit(dt);
    }
  }

  updateHand(slot, hs, src) {
    // point with the hand's own target ray (as in the Quest home environment)
    hs.updateTipFromRay(0);
    const joints = slot.hand.joints || {};
    const tip = joints['index-finger-tip'];
    const thumb = joints['thumb-tip'];
    const wrist = joints['wrist'];
    hs.handVisible = !!(slot.hand.visible && tip && thumb && wrist && tip.visible !== false && wrist.visible !== false);
    if (hs.handVisible) {
      tip.updateWorldMatrix(true, false);
      thumb.updateWorldMatrix(true, false);
      wrist.updateWorldMatrix(true, false);
      hs.tip.setFromMatrixPosition(tip.matrixWorld);
      hs.tipQuat.setFromRotationMatrix(tip.matrixWorld);
      this._a.setFromMatrixPosition(thumb.matrixWorld);
      hs.pinchPoint.copy(hs.tip).add(this._a).multiplyScalar(0.5);
      const gap = hs.tip.distanceTo(this._a);
      hs.pinchCloseness = THREE.MathUtils.clamp((0.06 - gap) / 0.045, 0, 1);
      // hold by the pinch point, turned with the wrist
      this._b.setFromMatrixPosition(wrist.matrixWorld);
      this._q.setFromRotationMatrix(wrist.matrixWorld);
      hs.holdMatrix.compose(hs.pinchPoint, this._q, this._one);
      hs.hasHold = true;
      // the palm faces wrist -Y; is it turned toward the eyes?
      this._palm.set(0, -1, 0).applyQuaternion(this._q);
      this.renderer.xr.getCamera().getWorldPosition(this._head);
      this._head.sub(this._b).normalize();
      const d = this._palm.dot(this._head);
      hs.palmFacing = hs.palmFacing ? d > PALM_RELEASE : d > PALM_FACING;
    } else {
      hs.pinchCloseness = 0;
      hs.hasHold = false;
      hs.palmFacing = false;
    }
    // Quest's hand gamepad carries the pinch as a button press (button 0)
    const gp = src.gamepad;
    const b = gp && gp.buttons;
    const pinch = b && b[0] ? !!b[0].pressed : slot.pinching;
    // a pinch that starts while the palm faces you belongs to the system
    if (pinch && !hs.pinchRaw && hs.palmFacing) hs.pinchBlocked = true;
    if (!pinch) hs.pinchBlocked = false;
    // tracking lost: let go
    hs.pinchRaw = pinch && hs.handVisible;
    hs.trigger = hs.pinchRaw && !hs.pinchBlocked ? 1 : 0;
    hs.squeeze = 0;
    hs.stick.set(0, 0);
    hs.setButtons({});
  }
}
