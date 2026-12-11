import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createPost } from '../library/post/index.js';
import { track } from '../library/post/book.js';
import { mulberry32 } from '../library/core/random.js';
import { createEnvironment } from './app/environment.js';
import { AudioEngine } from './audio/AudioEngine.js';

const el = id => document.getElementById(id);
const renderer=new THREE.WebGLRenderer({canvas:el('model'),alpha:false,antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
renderer.toneMapping=THREE.ACESFilmicToneMapping;
const scene=new THREE.Scene();
const backdrop=new THREE.CanvasTexture(el('sky'));
backdrop.colorSpace=THREE.SRGBColorSpace;
backdrop.generateMipmaps=false;
backdrop.minFilter=THREE.LinearFilter;
scene.background=backdrop;
scene.environment=createEnvironment(renderer);
scene.environmentIntensity=.35;
const key=new THREE.DirectionalLight(0xffba9c,1.85);
key.position.set(-8,20,24);
const rim=new THREE.DirectionalLight(0xb390ff,3.35);
rim.position.set(12,18,-25);
scene.add(key,rim,new THREE.HemisphereLight(0xd6c0ff,0x8150b6,.82));
const camera=new THREE.PerspectiveCamera(32,1,.1,410);
const orbit=new OrbitControls(camera,el('model'));
orbit.enableDamping=true;
orbit.enablePan=false;
orbit.minDistance=12;
orbit.maxPolarAngle=Math.PI*.57;
orbit.zoomToCursor=true;
let dirty=true, paused=false, riding=false;

function paintSky(w,h) {
  const canvas=el('sky');
  canvas.width=w;
  canvas.height=h;
  const ctx=canvas.getContext('2d'),rng=mulberry32(887);
  const sky=ctx.createLinearGradient(0,0,0,h);
  for(const [k,c] of [[0,'#090c28'],[.31,'#242254'],[.58,'#655092'],[.71,'#d2789a'],[.89,'#361946'],[1,'#100c23']]) sky.addColorStop(k,c);
  ctx.fillStyle=sky;
  ctx.fillRect(0,0,w,h);
  function mist(x,y,r,c){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,c);g.addColorStop(1,'transparent');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  ctx.globalCompositeOperation='screen';
  mist(.7*w,.43*h,.45*h,'#6d4480');
  for (let i=0;i<115;i++) {
    const x=rng()*w,y=(.48-.52*x/w+rng()*.26)*h;
    mist(x,y,(.03+.12*rng())*h,'#4b399815');
  }
  for (let i=0;i<w*h/790;i++) {
    const x=rng()*w,y=rng()*h*.75,s=rng()**5;
    ctx.fillStyle='rgba(255,240,218,'+(.16+.73*rng())+')';
    ctx.beginPath();ctx.arc(x,y,.32+s*.92,0,Math.PI*2);ctx.fill();
    if (s>.86) {
      ctx.fillRect(x-3,y-.37,6,.74);
      ctx.fillRect(x-.4,y-4,.8,8);
      mist(x,y,9,'#ffb65385');
    }
  }
  // Scalloped cloud banks. They stay behind the model and only repaint on resize.
  ctx.globalCompositeOperation='source-over';
  for(let j=0;j<5;j++) {
    const grad=ctx.createLinearGradient(0,(.5+j*.068)*h,0,(.76+j*.068)*h);
    grad.addColorStop(0,['#ffb99b66','#ba79ab','#725899','#493576','#221b44'][j]);
    grad.addColorStop(1,j<2?'#805389':'#110d25');
    ctx.fillStyle=grad;
    ctx.beginPath();
    for(let i=0;i<75;i++) {
      const x=(i/74)*w,y=(.68+j*.058-.27*Math.abs(.5-x/w)+rng()*.062+.033*Math.sin(i*.38))*h;
      const r=(.025+.093*rng())*h;
      ctx.moveTo(x+r,y);
      ctx.ellipse(x,y,r,r*.72,0,0,Math.PI*2);
      ctx.rect(x-r,y,2*r,h-y);
    }
    ctx.fill();
  }
  // A scattering of distant gold dust, fading below the cloud horizon.
  ctx.globalCompositeOperation='screen';
  for (let i=0;i<400;i++) {
    const x=rng()*w,y=(.52+rng()*.32)*h;
    const luminosity= .08+rng()*.34;
    ctx.fillStyle='rgba(255,207,119,'+luminosity+')';
    ctx.fillRect(x,y,rng()*2+.4,1.5);
    if(i%8===0) mist(x,y,6,'#ff98485c');
  }
  ctx.globalCompositeOperation='source-over';
  const edge=ctx.createRadialGradient(w/2,h*.43,h*.24,w/2,h*.48,Math.hypot(w,h)*.55);
  edge.addColorStop(0,'transparent');edge.addColorStop(1,'#040621ab');
  ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
  ctx.save();ctx.translate(w*.5,h*.8);ctx.scale(1,.18);
  mist(0,0,Math.min(w,h)*.5,'#070519cf');ctx.restore();
}

function reset() {
  riding=false;
  orbit.enabled=true;
  el('ride').ariaPressed='false';
  const ratio=camera.aspect;
  const distance=ratio<=1 ? Math.max(113,88/ratio) : Math.max(90,116/ratio);
  orbit.maxDistance=distance*1.8;
  orbit.target.set(0,ratio<=1?14-distance*.049:11.52,0);
  camera.position.set(.31,.292,1).setLength(distance).add(orbit.target);
  orbit.update();
  dirty=true;
}
function resize() {
  const w=window.innerWidth,h=window.innerHeight;
  renderer.setSize(w,h);
  camera.aspect=w/h;
  camera.updateProjectionMatrix();
  // The WebGL texture storage must be reallocated when the canvas changes size.
  if (backdrop.image.width !== w || backdrop.image.height !== h) backdrop.dispose();
  paintSky(w,h);
  backdrop.needsUpdate=true;
  reset();
}
window.addEventListener('resize',resize);
resize();
const asset=await createPost({step:async()=>{}});
scene.add(asset.root);
// The static scenery casts a shadow once. Moving parts receive it as they pass.
renderer.shadowMap.enabled=true;
renderer.shadowMap.autoUpdate=false;
renderer.shadowMap.needsUpdate=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
key.position.set(-18,49,37);
key.target.position.set(0,12,0);
scene.add(key.target);
key.castShadow=true;
key.shadow.mapSize.set(1536,1536);
Object.assign(key.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:17,far:102});
key.shadow.normalBias=.05;
key.shadow.bias=-.00034;
asset.root.traverse(o=>{
  if(!o.isMesh || !o.material.isMeshStandardMaterial) return;
  o.receiveShadow=true;
  o.castShadow=/^(roots|cherry blossom|sorting office|sky viaduct|moonrise):/.test(o.name);
});
asset.skipAssembly();
asset.state.wind=.61;
asset.state.speed=1;
asset.update(0);
const audio=new AudioEngine();
asset.events.on('note',e=>audio.note(e.midi,e.velocity));
asset.events.on('sfx',e=>audio.sfx(e.name,e));
el('sound').onclick=async()=>{
  if(!audio.ready && !await audio.resume()) return;
  audio.setMuted(el('sound').ariaPressed==='true');
  el('sound').ariaPressed=String(!audio.muted);
};
if(!document.fullscreenEnabled) el('full').style.display='none';
el('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.onfullscreenchange=()=>{el('full').ariaPressed=String(!!document.fullscreenElement);};
el('reset').onclick=reset;
el('ride').onclick=()=>{
  if(riding) return reset();
  riding=true;
  orbit.enabled=false;
  el('ride').ariaPressed='true';
  dirty=true;
};
function pause(value) {
  paused=value;
  el('pause').ariaPressed=String(value);
  el('pause').ariaLabel=el('pause').title=paused?'Play':'Pause';
}
el('pause').onclick=()=>pause(!paused);
el('wind').onclick=()=>{
  if(riding) reset();
  pause(false);
  asset.wind(.43);
  el('wind').firstElementChild.animate([{transform:'translate(0,0)'},{transform:'translate(6px,-9px) rotate(-20deg)'},{transform:'translate(0,0)'}],800);
};
const loco=new THREE.Object3D(), aim=new THREE.Vector3();
let last=performance.now();
orbit.addEventListener('change',()=>{dirty=true;});
function render(now) {
  const dt=THREE.MathUtils.clamp((now-last)/1000,0,.1);
  last=now;
  if(!paused) asset.update(dt);
  if(riding) {
    track(asset.state.distance-3,loco);
    aim.copy(loco.position);
    aim.y+=2.56;
    camera.position.set(7,6,Math.max(19,18/camera.aspect)).applyMatrix4(loco.matrix);
    camera.lookAt(aim);
  } else orbit.update();
  if(!paused||dirty) renderer.render(scene,camera);
  dirty=false;
}
renderer.setAnimationLoop(render);
