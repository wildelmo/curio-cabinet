import * as THREE from 'three';
import { Emitter, Timeline, ease } from '../core/asset.js';
import { MaterialKit } from '../core/materials.js';
import { GeoBag, disposeDeep } from '../core/geometry.js';
import { book, viaduct } from './book.js';
import { station } from './station.js';
import { tree, fallingPetals } from './tree.js';
import { train } from './train.js';
import { heavens, letters } from './sky.js';

export const info={
  id:'post',name:'The Midnight Post', maker:'A railway for letters written after dark',
  blurb:'The last train carries letters between the pages of a storybook. Turn the red seal to wake the flock. Follow them past the moon to the little red postbox under the station clock.',
  scale:1/77,bounds:{center:[0,12,0],radius:26},
  life:{label:'Up close',scale:.109,floor:-1.1,viewer:[0,5.2],yaw:0,focus:[0,13,0],hideHall:true,walkway:[2.87,5.8]},
};

const tune=[59,66,71,74,78,0,76,74,71,66,0,0,55,62,71,74,78,81,79,76,74,71,0,0,
  57,64,69,73,76,0,78,76,73,69,0,0,54,61,66,71,73,74,71,66,62,59,0,0];

export async function createPost(ctx,{lod='hero'}={}) {
  const hero=lod==='hero', kit=new MaterialKit(), events=new Emitter();
  const root=new THREE.Group(),timeline=new Timeline(),halos=[];
  root.name='post:'+lod;
  const mats={
    enamel:kit.paint({metalness:.12,roughness:.49}),
    light:kit.track(new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false})),
    petals:kit.paint({roughness:.91,emissive:0x310613}),
    cloud:kit.paint({roughness:1,emissive:0x231638}),
    lining:kit.paint({side:THREE.DoubleSide}),
  };
  const state={time:0,wind:0,speed:0,assembled:!hero,distance:6};
  const interactions=[];
  ctx.progress?.(.05,'opening the book');
  const {base,key}=book(kit,mats,hero);
  const bridge=await viaduct(ctx,mats,hero);
  ctx.progress?.(.24,'growing the cherry tree');
  const branches=await tree(ctx,mats,hero,halos);
  ctx.progress?.(.51,'setting the clock');
  const office=await station(ctx,kit,mats,hero,halos);
  const sky=heavens(kit,mats,hero,halos);
  await ctx.step();
  ctx.progress?.(.85,'loading the night train');
  const express=await train(ctx,kit,mats,hero);
  root.add(base,bridge,branches,office.root,sky,express.root);
  let flock, petals, lastBeat=-1, boost=0;
  function send() {
    if(!state.assembled || !hero) return;
    boost=1;
    flock.send();
    events.emit('sfx',{name:'chime',gain:.58});
    events.emit('haptic',{strength:.31,ms:23});
  }
  if (hero) {
    flock=letters(kit);
    petals=fallingPetals(kit);
    root.add(flock.mail,flock.dust,petals.mesh);
    const proxy=new THREE.Mesh(new THREE.SphereGeometry(2.26,8,6),kit.track(new THREE.MeshBasicMaterial({visible:false})));
    key.add(proxy);
    interactions.push({id:'wind',kind:'hold',label:'Send a letter',proxy,onStart:send,onHold(dt){
      state.wind=Math.min(1,state.wind+dt*.33);
      key.rotation.z-=dt*4;
    }});
    for(const [i,obj] of [base,bridge,branches,office.root,sky,express.root].entries()) {
      timeline.add(i*.4,.97,k=>{
        obj.visible=k>0;
        obj.scale.y=Math.max(.001,ease.outCubic(k));
      });
    }
    timeline.add(2.74,.19,k=>{petals.mesh.visible=flock.mail.visible=flock.dust.visible=k>0;});
    timeline.cue(3,()=>{state.assembled=true; events.emit('assembled');},true);
  } else {
    // Bake the parked train and hands into the one pedestal draw.
    const all=new GeoBag();
    root.updateMatrixWorld(true);
    root.traverse(o=>{
      if(o.isMesh) all.add(o.geometry,o.matrixWorld,'enamel',o.geometry.attributes.color?undefined:0xffc85a);
    });
    root.clear();
    root.add(all.build(mats,{castShadow:false,name:'pop-up book'}));
    await ctx.step();
  }
  function update(dt) {
    if(!hero) return;
    timeline.update(dt);
    state.speed+=(Math.min(1,state.wind*9)-state.speed)*(1-Math.exp(-dt*2.9));
    state.wind=Math.max(0,state.wind-state.speed*dt/175);
    const advance=state.assembled ? dt*(.56+.44*state.speed+boost*.17) : 0;
    state.time+=advance;
    state.distance=6+state.time*3.25;
    boost*=Math.exp(-dt);
    express.update(state.distance,state.time);
    office.update(state.time);
    flock.update(state.time,dt);
    petals.update(state.time);
    const beat=Math.floor(state.time*3);
    if (beat!==lastBeat && state.speed>.12) {
      lastBeat=beat;
      if(tune[beat%tune.length]) events.emit('note',{midi:tune[beat%tune.length],velocity:.54*state.speed});
    }
  }
  update(0);
  return {info,root,state,events,timeline,interactions,update,lod,
    assemble(){ state.assembled=false;timeline.play(); },
    skipAssembly(){ timeline.finish(); },
    wind(amount){state.wind=Math.min(1,state.wind+amount);send();},
    dispose(){ disposeDeep(root);kit.dispose();events.clear(); },
  };
}
