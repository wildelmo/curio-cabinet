// Direct, orbitable study of the same asset that sits on the WebXR shelf.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createLighthouse } from '../library/lighthouse/index.js';
import { mulberry32 } from '../library/core/random.js';
import { createEnvironment } from './app/environment.js';
import { AudioEngine } from './audio/AudioEngine.js';

const el = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ canvas: el('sea'), alpha: true, antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
const scene = new THREE.Scene();
scene.environment = createEnvironment(renderer);
scene.environmentIntensity = .65;
const sun = new THREE.DirectionalLight(0xffdeac, 3.1);
sun.position.set(-12, 28, 21);
const rim = new THREE.DirectionalLight(0x8de8ff, 3.7);
rim.position.set(9, 15, -30);
scene.add(sun, rim, new THREE.HemisphereLight(0xb1dfff, 0x744457, 1.18));
const camera = new THREE.PerspectiveCamera(32, 1, .1, 300);
const orbit = new OrbitControls(camera, el('sea'));
orbit.enableDamping = true;
orbit.enablePan = false;
orbit.minDistance = 16;
orbit.maxPolarAngle = Math.PI * .55;
orbit.zoomToCursor = true;
function frame() {
  const portrait = camera.aspect <= 1;
  const distance = portrait ? Math.max(120, 84 / camera.aspect) : Math.max(94, 129 / camera.aspect);
  orbit.maxDistance = distance * 1.6;
  orbit.target.set(0, portrait ? 12 - distance*.045 : 9.8, 0);
  camera.position.set(.23, .42, 1).setLength(distance).add(orbit.target);
  orbit.update();
}
let dirty = true;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  dirty = true;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  frame();
  const sky = el('sky');
  sky.width = w;
  sky.height = h;
  const ctx = sky.getContext('2d'), rnd = mulberry32(1869);
  for (let i = 0; i < w * h / 2900; i++) {
    const x = rnd()*w, y = rnd()*h*.84, r = rnd();
    ctx.fillStyle = 'rgba(224,236,255,' + (.16+.71*r)*(1-y/h) + ')';
    ctx.beginPath();
    ctx.arc(x, y, .28 + .96*r*r, 0, 2*Math.PI);
    ctx.fill();
    if (r > .973) {
      ctx.fillRect(x-3, y, 6, .6);
      ctx.fillRect(x, y-4, .6, 8);
    }
  }
}
window.addEventListener('resize', resize);
resize();

const asset = await createLighthouse({ step: async () => {} });
scene.add(asset.root);
asset.skipAssembly();
asset.wind(.5);
asset.state.time = 1.67;
asset.state.speed = 1;
asset.update(0);

const audio = new AudioEngine();
asset.events.on('note', e => audio.note(e.midi, e.velocity));
asset.events.on('sfx', e => audio.sfx(e.name, e));
el('sound').onclick = async () => {
  if (!audio.ready && !await audio.resume()) return;
  audio.setMuted(el('sound').ariaPressed === 'true');
  el('sound').ariaPressed = String(!audio.muted);
};
if (!document.fullscreenEnabled) el('full').style.display = 'none';
el('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
document.onfullscreenchange = () => { el('full').ariaPressed = String(!!document.fullscreenElement); };
el('reset').onclick = frame;
let paused = false, winding = 0;
function pause(value) {
  paused = value;
  el('pause').ariaPressed = String(paused);
  el('pause').ariaLabel = el('pause').title = paused ? 'Play' : 'Pause';
}
el('pause').onclick = () => pause(!paused);
el('wind').onclick = () => {
  pause(false);
  winding = 1.35;
  el('wind').firstElementChild.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], 1350);
};

let last = performance.now();
orbit.addEventListener('change', () => { dirty = true; });
function render(now) {
  const dt = THREE.MathUtils.clamp((now-last)/1000, 0, .1);
  last = now;
  orbit.update();
  if (!paused) {
    if (winding > 0) {
      asset.interactions[0].onHold(Math.min(dt, winding));
      winding -= dt;
    }
    asset.update(dt);
  }
  if (dirty || !paused) renderer.render(scene, camera);
  dirty = false;
}
renderer.setAnimationLoop(render);
