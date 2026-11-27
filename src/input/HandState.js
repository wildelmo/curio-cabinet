import * as THREE from 'three';

export const TIP_OFFSET = 0.115; // metres from the controller's ray origin to its pointing tip

/**
 * Controller-agnostic view of one hand, filled in each frame by XRInput from
 * Touch controllers or tracked hands, so interaction code never cares where
 * the input came from.
 */
export class HandState {
  constructor(handedness) {
    this.handedness = handedness;
    this.connected = false;
    this.isTrackedHand = false;
    this.ray = null; // Object3D whose -Z is the pointing direction
    this.grip = null; // Object3D for holding things
    this.gamepad = null;
    this.source = null;

    this.trigger = 0;
    this.triggerDown = false;
    this.triggerPressed = false;
    this.triggerReleased = false;
    this.squeeze = 0;
    this.squeezeDown = false;
    this.squeezePressed = false;
    this.squeezeReleased = false;
    this.primary = false;
    this.primaryPressed = false;
    this.secondary = false;
    this.secondaryPressed = false;
    this.stick = new THREE.Vector2();
    this.stickDown = false;
    this.stickPressed = false;

    this.tip = new THREE.Vector3();
    this.prevTip = new THREE.Vector3();
    this.tipVel = new THREE.Vector3();
    this.tipQuat = new THREE.Quaternion();
    this.rayOrigin = new THREE.Vector3();
    this.rayDir = new THREE.Vector3(0, 0, -1);
    this.hasTip = false;
    // tracked hands only (filled by XRInput)
    this.handObject = null; // three's XRHandSpace (joints)
    this.handVisible = false; // the joints are tracked this frame
    this.pinchRaw = false; // the hand is pinching (before the palm gate)
    this.palmFacing = false; // palm toward the head: the system menu gesture, so pinches are ignored
    this.pinchBlocked = false; // this pinch began palm-facing; ignored until it opens
    this.pinchCloseness = 0; // 0 open .. 1 thumb and index touching (for the visual cue)
    this.pinchPoint = new THREE.Vector3(); // between thumb tip and index tip (world)
    this.holdMatrix = new THREE.Matrix4(); // pinch point + wrist orientation (world): what a pinch holds by
    this.hasHold = false;
    this.uiBlocked = false;
    this.locoBusy = false;
    this._pulseT = 0;
  }

  /** derive edge flags from raw values; call once per frame after raw fields are set */
  commit(dt) {
    const td = this.trigger > 0.5;
    this.triggerPressed = td && !this.triggerDown;
    this.triggerReleased = !td && this.triggerDown;
    this.triggerDown = td;
    const sd = this.squeeze > 0.5;
    this.squeezePressed = sd && !this.squeezeDown;
    this.squeezeReleased = !sd && this.squeezeDown;
    this.squeezeDown = sd;
    if (dt > 0 && this.hasTip) {
      this.tipVel.subVectors(this.tip, this.prevTip).divideScalar(dt);
    }
    this.prevTip.copy(this.tip);
    if (this._pulseT > 0) this._pulseT -= dt;
  }

  setButtons({ primary = false, secondary = false, stickDown = false }) {
    this.primaryPressed = primary && !this.primary;
    this.primary = primary;
    this.secondaryPressed = secondary && !this.secondary;
    this.secondary = secondary;
    this.stickPressed = stickDown && !this.stickDown;
    this.stickDown = stickDown;
  }

  /** update tip/ray from the ray object's world matrix */
  updateTipFromRay(tipOffset = TIP_OFFSET) {
    if (!this.ray) return;
    this.ray.updateWorldMatrix(true, false);
    const m = this.ray.matrixWorld;
    this.tip.set(0, 0, -tipOffset).applyMatrix4(m);
    this.rayOrigin.setFromMatrixPosition(m);
    this.rayDir.set(0, 0, -1).transformDirection(m);
    this.tipQuat.setFromRotationMatrix(m);
    this.hasTip = true;
  }

  /** haptic pulse (no-op on desktop / tracked hands) */
  pulse(intensity = 0.5, ms = 30) {
    const act = this.gamepad && this.gamepad.hapticActuators && this.gamepad.hapticActuators[0];
    if (!act || typeof act.pulse !== 'function') return;
    try {
      const p = act.pulse(intensity, ms);
      if (p && p.catch) p.catch(() => {});
    } catch (e) {
      /* ignore */
    }
  }

  /** rate-limited light buzz */
  tick(intensity = 0.15, ms = 40) {
    if (this._pulseT > 0) return;
    this._pulseT = ms / 1000;
    this.pulse(intensity, ms);
  }
}
