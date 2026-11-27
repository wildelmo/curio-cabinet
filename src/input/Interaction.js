import * as THREE from 'three';
import { Teleport, clampRig } from './Teleport.js';

/**
 * XR interaction: laser pointers that hover/press UI, shelf pedestals and
 * the hero's own controls (like the winding key); grip to pick the hero up
 * (near or at a distance); both grips to scale and turn it; A/X to wind,
 * B/Y to put it back; sticks to walk and turn; the trigger on the floor to
 * teleport there.
 *
 * Tracked hands have one input, the pinch, so its meaning is chosen when it
 * starts and kept until it opens: on a button, pedestal or the key it
 * presses (hold on the key to wind); on or in the hero it picks it up at the
 * pinch point (both hands: scale and turn); on the floor it aims a teleport,
 * and letting go blinks you there. Everything else is on the panel.
 */
export class Interaction {
  constructor(app) {
    this.app = app;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 12;
    this.pointers = {};
    this.grabs = new Map(); // hand -> { offset }
    this.two = null;
    this.turnCooldown = 0;
    this.usingHands = false; // a tracked hand is in use (card text, labels)
    this._usedHands = null;
    this._m = new THREE.Matrix4();
    this._m2 = new THREE.Matrix4();
    this._p = new THREE.Vector3();
    this._g = new THREE.Vector3();
    this._h = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._blockers = [];
    this._hits = [];
    this.teleport = new Teleport(app);
    for (const side of ['left', 'right']) this.pointers[side] = makePointer(side);
  }

  attach(rig) {
    for (const p of Object.values(this.pointers)) rig.add(p.group);
    this.teleport.attach(this.app.scene);
  }

  /** world-space grip matrix of a hand (a tracked hand holds by its pinch point) */
  gripMatrix(hs, target) {
    if (hs.isTrackedHand && hs.hasHold) return target.copy(hs.holdMatrix);
    const src = hs.grip && hs.grip.visible !== false ? hs.grip : hs.ray;
    src.updateWorldMatrix(true, false);
    return target.copy(src.matrixWorld);
  }

  targets() {
    const app = this.app;
    const list = [...app.panel.targets];
    if (app.stage.mode !== 'life') for (const it of app.shelf.items) if (app.shelf.group.visible) list.push(it.proxy);
    if (app.stage.asset) for (const it of app.stage.asset.interactions) list.push(it.proxy);
    return list;
  }

  resolve(object) {
    if (!object) return null;
    if (object.userData.button) return { kind: 'button', button: object.userData.button };
    const item = this.app.shelf.itemFor(object);
    if (item) return { kind: 'shelf', item };
    const asset = this.app.stage.asset;
    if (asset) {
      const it = asset.interactions.find((i) => i.proxy === object);
      if (it) return { kind: 'interaction', interaction: it };
    }
    return null;
  }

  /** with hands in toy mode away from the table, the panel comes along (App) */
  wantsPanelNearby(camera) {
    if (!this.usingHands || this.app.stage.mode === 'life') return false;
    camera.getWorldPosition(this._h);
    const home = this.app.panelHome;
    return Math.hypot(this._h.x - home.x, this._h.z - home.z) > 1.3;
  }

  /** a hand went away (disconnected, swapped, tracking lost): let go of everything it held */
  releaseSide(side, hands) {
    const ptr = this.pointers[side];
    if (ptr.hover) ptr.hover.setHover(false);
    ptr.hover = null;
    ptr.lastKey = null;
    if (ptr.holding) {
      ptr.holding.onEnd?.();
      ptr.holding = null;
    }
    if (ptr.windingButton) {
      ptr.windingButton.onEnd?.();
      ptr.windingButton = null;
    }
    ptr.bHeld = 0;
    ptr.role = null;
    ptr.aim = null;
    this.teleport.aims[side].valid = false;
    this.teleport.show(side, 0);
    if (this.grabs.has(side)) this.endGrab(side, hands);
  }

  update(dt, hands, rig, camera) {
    const app = this.app;
    const stage = app.stage;
    const targets = this.targets();
    let shelfHover = null;
    this.usingHands = (hands.left.connected && hands.left.isTrackedHand) || (hands.right.connected && hands.right.isTrackedHand);
    if (this.usingHands !== this._usedHands) {
      this._usedHands = this.usingHands;
      app.card.setControls?.(this.usingHands ? 'hands' : 'controllers');
    }
    // the control panel's board stops a ray that just misses a button (no teleport behind it)
    this._blockers.length = 0;
    if (app.panel.group.visible) this._blockers.push(app.panel.board, app.panel.rim);
    for (const side of ['left', 'right']) {
      const hs = hands[side];
      const ptr = this.pointers[side];
      const isHand = hs.isTrackedHand;
      const model = hs.handObject?.userData.model;
      const live = hs.connected && (!isHand || hs.handVisible);
      if (!live) {
        if (ptr.live) this.releaseSide(side, hands);
        ptr.live = false;
        ptr.group.visible = false;
        if (model && isHand) model.update(hs.handObject, false);
        continue;
      }
      ptr.live = true;
      ptr.group.visible = true;
      // ray
      this.raycaster.ray.origin.copy(hs.rayOrigin);
      this.raycaster.ray.direction.copy(hs.rayDir);
      const hits = this.raycaster.intersectObjects(targets, false);
      let hit = hits[0] || null;
      let target = hit ? this.resolve(hit.object) : null;
      // the hero's body is only a grab target (never blocks buttons)
      let heroHit = null;
      if (stage.asset) {
        const h = this.raycaster.intersectObject(stage.bodyProxy, false)[0];
        if (h && (!hit || h.distance < hit.distance)) heroHit = h;
      }
      // tracked hands: is the pinch point in the hero (reach in and pinch)?
      const handGrab = isHand && !!stage.asset && stage.mode !== 'life';
      let handNear = false;
      if (handGrab) {
        const wb = stage.worldBounds(this._p);
        this._g.setFromMatrixPosition(this.gripMatrix(hs, this._m));
        handNear = this._g.distanceTo(wb.center) < wb.radius * 1.05 + 0.05;
        // ...then a pedestal the ray finds behind the hero doesn't count (buttons and the key still do)
        if (handNear && target && target.kind === 'shelf' && hit.distance > hs.rayOrigin.distanceTo(wb.center)) {
          target = null;
          hit = null;
        }
      }
      // palm toward the head: the system's menu gesture; the hand points at nothing
      const palmIdle = isHand && hs.palmFacing && !hs.triggerDown;
      if (palmIdle) {
        target = null;
        hit = null;
        heroHit = null;
        handNear = false;
      }
      if (this.grabs.has(side) || ptr.role === 'teleport') target = null;

      // hover feedback
      if (ptr.hover && ptr.hover !== target?.button) ptr.hover.setHover(false);
      ptr.hover = null;
      if (target?.kind === 'button') {
        target.button.setHover(true);
        ptr.hover = target.button;
      }
      if (target?.kind === 'shelf') shelfHover = target.item;
      const key = target ? (target.button || target.item || target.interaction) : null;
      if (key && key !== ptr.lastKey) {
        app.audio.ui('hover');
        hs.pulse(0.15, 12);
      }
      ptr.lastKey = key;

      // the floor: where a teleport would land
      let floor = false;
      if (!target && !palmIdle && !this.grabs.has(side) && !handNear && !(heroHit && stage.mode !== 'life')) {
        let blocked = Infinity;
        if (this._blockers.length) {
          this._hits.length = 0;
          this.raycaster.intersectObjects(this._blockers, false, this._hits);
          if (this._hits.length) blocked = this._hits[0].distance;
        }
        floor = this.teleport.aim(side, hs.rayOrigin, hs.rayDir, camera, blocked);
      } else this.teleport.aims[side].valid = false;
      ptr.aim = target ? target.kind : handNear || (handGrab && heroHit) ? 'hero' : floor ? 'floor' : null;

      // trigger (a tracked hand's pinch)
      if (hs.triggerPressed && target) {
        ptr.role = 'press';
        if (target.kind === 'button') {
          target.button.press();
          app.audio.ui('click');
          hs.pulse(0.4, 25);
        } else if (target.kind === 'shelf') {
          if (!target.item.entry.comingSoon) {
            app.audio.ui('select');
            hs.pulse(0.5, 40);
            stage.load(target.item);
          } else {
            app.onStatus?.(`${target.item.entry.name} is still under its dust cloth. Coming soon!`);
            app.audio.ui('click');
          }
        } else if (target.kind === 'interaction') {
          ptr.holding = target.interaction;
          target.interaction.onStart?.();
        }
      } else if (hs.triggerPressed && isHand && (handNear || (handGrab && heroHit)) && !this.grabs.has(side)) {
        // pinch on or in the hero: pick it up at the pinch point
        ptr.role = 'grab';
        this.startGrab(side, hs, true);
      } else if (hs.triggerPressed && floor) {
        ptr.role = 'teleport';
        app.audio.ui('hover');
      }
      if (ptr.holding) {
        if (hs.triggerDown) ptr.holding.onHold?.(dt);
        else {
          ptr.holding.onEnd?.();
          ptr.holding = null;
        }
      }
      // teleport: let go to blink to the marker (a release off the floor cancels)
      if (ptr.role === 'teleport' && !hs.triggerDown) {
        if (this.teleport.aims[side].valid) this.teleport.go(side);
        ptr.role = null;
      }
      if (!hs.triggerDown && ptr.role !== 'teleport') ptr.role = null;
      this.teleport.show(side, ptr.role === 'teleport' ? 2 : isHand && floor ? 1 : 0);

      // A/X: wind
      if (hs.primary && stage.asset) {
        const wind = stage.asset.interactions.find((i) => i.id === 'wind');
        if (wind) {
          if (hs.primaryPressed) wind.onStart?.();
          wind.onHold?.(dt);
          ptr.windingButton = wind;
        }
      } else if (ptr.windingButton) {
        ptr.windingButton.onEnd?.();
        ptr.windingButton = null;
      }
      // B/Y: tap to put it back on the table, hold to exit
      if (hs.secondary) {
        const before = ptr.bHeld || 0;
        ptr.bHeld = before + dt;
        if (ptr.bHeld > 0.4 && Math.floor(ptr.bHeld * 5) !== Math.floor(before * 5)) hs.pulse(0.1 + Math.min(0.6, ptr.bHeld * 0.4), 20);
        if (ptr.bHeld > 0.4 && before <= 0.4) app.onStatus?.('Keep holding to exit…');
        if (ptr.bHeld >= 1.5 && before < 1.5) {
          hs.pulse(1, 80);
          app.exit();
        }
      } else if (ptr.bHeld) {
        if (ptr.bHeld < 0.4) {
          app.audio.ui('click');
          stage.reset();
        }
        ptr.bHeld = 0;
      }

      // grip: pick up the hero (near the hand, or pointed at)
      if (hs.squeezePressed && stage.asset) {
        const wb = stage.worldBounds(this._p);
        this.gripMatrix(hs, this._m);
        const gp = this._g.setFromMatrixPosition(this._m);
        const near = gp.distanceTo(wb.center) < wb.radius * 1.05 + 0.05;
        if (near || heroHit) this.startGrab(side, hs);
      }
      const grab = this.grabs.get(side);
      if (grab && !(grab.byPinch ? hs.triggerDown : hs.squeezeDown)) this.endGrab(side, hands);

      // visuals
      const grabbing = this.grabs.has(side);
      const len = hit ? hit.distance : heroHit ? heroHit.distance : (floor && (isHand || ptr.role === 'teleport')) ? this.teleport.aims[side].distance : 1.2;
      const active = !!target || !!heroHit || (isHand && (handNear || floor)) || ptr.role === 'teleport';
      ptr.setRay(hs.rayOrigin, hs.rayDir, len, active, grabbing, rig);
      ptr.setStyle(!isHand, palmIdle, isHand && hs.triggerDown && !!ptr.role);
      if (model && isHand) {
        const acting = hs.triggerDown && !!ptr.role;
        const cue = acting ? 2 : active || handNear ? 0.25 + 0.75 * hs.pinchCloseness : 0;
        model.update(hs.handObject, true, cue);
      }
    }

    // grabbing
    this.updateGrab(hands);

    // locomotion (sticks), not while scaling with both hands
    if (!this.two) this.locomote(dt, hands, rig, camera);
    this.teleport.update(dt, camera);
    return shelfHover;
  }

  startGrab(side, hs, byPinch = false) {
    const stage = this.app.stage;
    stage.grabbed = true;
    stage.tween = null;
    this.gripMatrix(hs, this._m);
    stage.holder.updateMatrixWorld();
    const offset = this._m.clone().invert().multiply(stage.holder.matrixWorld);
    this.grabs.set(side, { offset, hs, byPinch });
    hs.pulse(0.5, 30);
    this.app.audio.ui('click');
    if (this.grabs.size === 2) this.beginTwo();
  }

  endGrab(side, hands) {
    this.grabs.delete(side);
    this.two = null;
    const stage = this.app.stage;
    if (this.grabs.size === 1) {
      // continue one-handed with the remaining hand
      const [other, g] = [...this.grabs.entries()][0];
      this.gripMatrix(g.hs, this._m);
      g.offset = this._m.clone().invert().multiply(stage.holder.matrixWorld);
      this.grabs.set(other, g);
    } else {
      stage.grabbed = false;
      this.app.onReleased?.();
    }
  }

  beginTwo() {
    const stage = this.app.stage;
    const [a, b] = [...this.grabs.values()];
    const pa = new THREE.Vector3().setFromMatrixPosition(this.gripMatrix(a.hs, this._m));
    const pb = new THREE.Vector3().setFromMatrixPosition(this.gripMatrix(b.hs, this._m));
    this.two = {
      a,
      b,
      dist0: Math.max(0.02, pa.distanceTo(pb)),
      mid0: pa.clone().add(pb).multiplyScalar(0.5),
      dir0: pb.clone().sub(pa).normalize(),
      pos0: stage.holder.position.clone(),
      quat0: stage.holder.quaternion.clone(),
      scale0: stage.holder.scale.x,
    };
  }

  updateGrab() {
    const stage = this.app.stage;
    if (!this.grabs.size || !stage.asset) return;
    const h = stage.holder;
    if (this.two) {
      const T = this.two;
      const pa = new THREE.Vector3().setFromMatrixPosition(this.gripMatrix(T.a.hs, this._m));
      const pb = new THREE.Vector3().setFromMatrixPosition(this.gripMatrix(T.b.hs, this._m));
      const dist = Math.max(0.02, pa.distanceTo(pb));
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      const dir = pb.clone().sub(pa).normalize();
      const base = stage.scale;
      const s = THREE.MathUtils.clamp((T.scale0 * dist) / T.dist0, base * 0.3, 1.25);
      const k = s / T.scale0;
      const dq = new THREE.Quaternion().setFromUnitVectors(T.dir0, dir);
      h.quaternion.copy(dq).multiply(T.quat0);
      h.position.copy(T.pos0).sub(T.mid0).applyQuaternion(dq).multiplyScalar(k).add(mid);
      h.scale.setScalar(s);
      const now = Math.round(Math.log2(s / base) * 4);
      if (now !== T.lastStep) {
        T.lastStep = now;
        T.a.hs.pulse(0.12, 10);
        T.b.hs.pulse(0.12, 10);
      }
    } else {
      const [g] = this.grabs.values();
      this.gripMatrix(g.hs, this._m);
      this._m2.multiplyMatrices(this._m, g.offset);
      this._m2.decompose(this._p, this._q, this._s);
      h.position.copy(this._p);
      h.quaternion.copy(this._q);
    }
  }

  locomote(dt, hands, rig, camera) {
    const L = hands.left, R = hands.right;
    // right stick: snap turn
    this.turnCooldown -= dt;
    if (R.connected && Math.abs(R.stick.x) > 0.6 && this.turnCooldown <= 0) {
      this.turnCooldown = 0.35;
      const ang = -Math.sign(R.stick.x) * (Math.PI / 6);
      const head = new THREE.Vector3();
      camera.getWorldPosition(head);
      rig.position.sub(head).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang).add(head);
      rig.rotation.y += ang;
    }
    if (R.connected && Math.abs(R.stick.x) < 0.3) this.turnCooldown = Math.min(this.turnCooldown, 0);
    // left stick: smooth walk, head-relative
    if (L.connected && (Math.abs(L.stick.x) > 0.1 || Math.abs(L.stick.y) > 0.1)) {
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      fwd.y = 0;
      fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      const speed = 1.6;
      rig.position.addScaledVector(fwd, -L.stick.y * speed * dt).addScaledVector(right, L.stick.x * speed * dt);
      // stay in the room, or on the walkway around a floating big view
      clampRig(rig.position, this.app.stage);
    }
  }
}

/** simple brass "wand" controller with a soft laser */
function makePointer(side) {
  const group = new THREE.Group();
  group.name = `pointer:${side}`;
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.5, toneMapped: false });
  const line = new THREE.Line(lineGeo, lineMat);
  group.add(line);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd38a, toneMapped: false }));
  group.add(dot);
  const wand = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.1, 12), new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.4 }));
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.05;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 8), new THREE.MeshStandardMaterial({ color: 0xd9a84e, metalness: 1, roughness: 0.25 }));
  wand.add(body, tip);
  group.add(wand);
  const _q = new THREE.Quaternion();
  const _z = new THREE.Vector3(0, 0, -1);
  const _inv = new THREE.Matrix4();
  const _o = new THREE.Vector3();
  const _d = new THREE.Vector3();
  let dotOn = false;
  return {
    group,
    hover: null,
    lastKey: null,
    holding: null,
    windingButton: null,
    role: null, // what the held trigger/pinch is doing: 'press' | 'grab' | 'teleport'
    aim: null, // what the ray is on: 'button' | 'shelf' | 'interaction' | 'hero' | 'floor'
    live: false,
    setRay(origin, dir, len, active, grabbing, rig) {
      // group lives in rig space; convert world ray into it
      rig.updateMatrixWorld();
      _inv.copy(rig.matrixWorld).invert();
      _o.copy(origin).applyMatrix4(_inv);
      _d.copy(dir).transformDirection(_inv);
      line.position.copy(_o);
      wand.position.copy(_o);
      _q.setFromUnitVectors(_z, _d);
      line.quaternion.copy(_q);
      wand.quaternion.copy(_q);
      line.scale.set(1, 1, len / rig.scale.x);
      lineMat.opacity = grabbing ? 0.08 : active ? 0.85 : 0.35;
      lineMat.color.set(active ? 0xffd38a : 0xfff2dc);
      dotOn = active && !grabbing;
      dot.visible = dotOn;
      dot.position.copy(_o).addScaledVector(_d, len);
    },
    /** controllers show the wand; a hand hides its ray while its palm faces you, and its dot swells while it pinches */
    setStyle(showWand, hidden, pinching) {
      wand.visible = showWand;
      line.visible = !hidden;
      dot.visible = dotOn && !hidden;
      dot.scale.setScalar(pinching ? 2.2 : 1);
    },
  };
}
