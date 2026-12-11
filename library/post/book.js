import * as THREE from 'three';
import { makeCanvas, canvasTexture } from '../core/textures.js';
import { Work, gold, brass, red, teal, ink, TAU, cream } from './workshop.js';
import { pageY, seal, rail, rx, rz } from './dimensions.js';

// Printed on the top signature, so the lines follow the camber of the paper.
function typeset(kit) {
  const page=makeCanvas(1024,1024), pen=page.getContext('2d');
  const wash=pen.createLinearGradient(0,0,1024,0);
  wash.addColorStop(0,'#a5502c');
  wash.addColorStop(.08,'#f7c688');
  wash.addColorStop(.4,'#ffe6b7');
  wash.addColorStop(.95,'#f3cd94');
  wash.addColorStop(1,'#bc723a');
  pen.fillStyle=wash;
  pen.fillRect(0,0,1024,1024);
  pen.strokeStyle='#b07b46';
  pen.lineWidth=2;
  pen.strokeRect(43,35,938,954);
  pen.strokeRect(48,40,928,944);
  const text=[
    'On the last night of October, the station clock grew a thirteenth hand.',
    'The keeper lit the attic lamps and set a silver cup beside the fire.',
    'Through the trees came the whistle of the midnight train.',
    'Its passengers were letters, still warm from the hands that wrote them.',
    'A name on each envelope. A pair of wings for every name.',
    'Some went to the far side of the moon. Some only crossed the street.',
  ];
  pen.fillStyle='rgba(110,52,34,.62)';
  pen.font='italic 17px Georgia,serif';
  for (let i=0;i<34;i++) {
    pen.fillText(text[i%text.length],82,95+i*25,857);
  }
  pen.lineWidth=3;
  for (const y of [79,945]) {
    pen.beginPath();
    pen.arc(903,y,27,0,TAU);
    pen.stroke();
  }
  return kit.paint({map:kit.trackTexture(canvasTexture(page)), roughness:.83});
}

export function book(kit, mats, hero) {
  if(hero) mats.parchment=typeset(kit);
  const b = new Work();
  for (const s of [-1,1]) {
    const c = 0x402033;
    b.box(c, s*9.2,.36,0,18.46,.66,27.54);
    b.box(gold,s*9.2,.49,0,18.5,.086,27.65);
    // Each signature follows the same curved surface. Leave a valley for the binding.
    const layers = hero ? 6 : 1;
    for (let j = 0; j < layers; j++) {
      const g = new THREE.BoxGeometry(18,1,26.54,hero ? 18 : 7,1,1);
      const p = g.attributes.position;
      for (let i=0; i<p.count; i++) {
        const x = p.getX(i)+9*s;
        const k = (j+p.getY(i)+.5)/layers;
        p.setXYZ(i,x*(.988+.012*k), .67+(pageY(x)-.67)*k,p.getZ(i)*(1-.003*(j%2)));
      }
      g.computeVertexNormals();
      if(hero && j===layers-1) {
        const uv=g.attributes.uv;
        for(let i=0;i<p.count;i++) {
          uv.setXY(i, Math.abs(p.getX(i))/18, .5-p.getZ(i)/26.54);
        }
        b.part(g,0xffffff,null,'parchment');
      } else b.part(g,j===layers-1 ? 0xffe1a0 : [0xaf6734,0xe89748,0xffcf7a][j%3]);

    }
    if (!hero) continue;
    for (const t of [-1,1]) {
      b.box(brass,16.89*s,.43,13.65*t,3.12,.7,.33);
      b.box(gold,18.32*s,.43,12.29*t,.33,.7,2.95);
      // Gold rule and little constellations on the vellum.
      const edge = [];
      for (let i=0;i<=28;i++) {
        const x = s*(1+i*.57);
        edge.push([x,pageY(x)+.035,t*12.67]);
      }
      b.wire(brass,edge,.035,30);
      b.rod(brass,[s*17,pageY(17)+.05,0],[s*17,pageY(17)+.05,t*12.65],.035);
      for (let i=0;i<8;i++) {
        const x = s*(12.1+(i%4)*1.24), z = t*(10+Math.floor(i/4)*1.2);
        b.orb(i%3 ? brass : teal,x,pageY(x)+.06,z,.13,.045,.13);
        if (i%4) b.rod(brass,[x,pageY(x)+.05,z],[x-1.24*s,pageY(x-1.24*s)+.05,z],.024);
      }
    }
  }
  b.drum(0x522038,0,.79,0,.82,.82,27.64,16,undefined,Math.PI/2);
  const base = b.finish(mats,'storybook');
  if (!hero) return { base };
  const clasp = new Work();
  for (const [r,d,c] of [[1.52,0,brass],[1.37,.1,red],[1.06,.24,0xbe2641]]) {
    clasp.drum(c,0,0,d,r,r,.25,28,undefined,Math.PI/2);
  }
  for (let i=0;i<16;i++) clasp.orb(gold,1.19*Math.sin(i*TAU/16),1.19*Math.cos(i*TAU/16),.23,.058);
  clasp.box(cream,0,0,.4,1.48,.95,.075);
  for (const s of [-1,1]) clasp.rod(brass,[s*.74,.46,.46],[0,-.16,.46],.055);
  clasp.orb(red,0,-.13,.49,.15);
  const key = clasp.finish(mats,'postal seal');
  key.position.set(...seal);
  base.add(key);
  return { base, key };
}

// Arc length is tabulated once. The wheel angles, carriage spacing, steam
// and track joints are all measured in metres along the same ellipse.
const lengths = [0], N=512;
for (let i=0; i<N; i++) {
  const a = TAU*(i+.5)/N;
  lengths.push(lengths[i] + TAU/N * Math.hypot(rx*Math.cos(a),rz*Math.sin(a)));
}
export const lap = lengths[N];
export function track(distance, target) {
  const d = (distance%lap+lap)%lap;
  let low=0, high=N;
  while (high-low>1) {
    const mid=(low+high)>>1;
    if (lengths[mid]>d) high=mid;
    else low=mid;
  }
  const a=TAU*(low+(d-lengths[low])/(lengths[high]-lengths[low]))/N;
  const yaw=Math.atan2(rz*Math.sin(a),rx*Math.cos(a));
  target.position.set(rx*Math.sin(a),rail,rz*Math.cos(a));
  target.rotation.y=yaw;
  target.updateMatrix();
  return target;
}

export async function viaduct(ctx,mats,hero) {
  const b = new Work(), pose = new THREE.Object3D();
  const point = (d,h,offset) => new THREE.Vector3(0,h,offset).applyMatrix4(track(d,pose).matrix);
  const segments = hero ? 84 : 34;
  for (const side of [-1,1]) {
    for (const [offset,y,r,c] of [[.74,-.09,.123,gold],[1.37,-.53,.21,teal],[1.41,-.76,.064,gold]]) {
      if (!hero && y<-.6) continue;
      const pts=Array.from({length:segments},(_,i)=>point(lap*i/segments,y,side*offset));
      b.wire(c,pts,r,segments,undefined,true);
    }
  }
  if (hero) await ctx.step();
  const count = hero ? 16 : 12, span=lap/count;
  for (let i=0;i<count;i++) {
    const d=i*span;
    const o=track(d,pose), {x,z}=o.position;
    b.place(x,rail,z,o.rotation.y,()=>{
      const h = rail-Math.min(pageY(x), pageY(x-1.2), pageY(x+1.2));
      b.box(0x29515e,0,-h/2-.25,0,.6,h,2.3);
      b.box(ink,0,-.89,0,1.04,.39,2.9);
      b.box(brass,0,-1.13,0,.84,.14,2.75);
      if (!hero) return;
      b.box(gold,0,-h+.19,0,.87,.34,2.63);
      b.box(teal,0,-h+.32,0,.96,.21,2.73);
      b.box(gold,0,-1.71,1.21,.45,.45,.21,Math.PI/4);
      b.orb(0xffac40,0,-1.71,1.35,.14,.14,.14,'light');
    });
    for (let j=0;j<(hero?8:4);j++) {
      const tie=track(d+j*span/(hero?8:4),pose);
      b.add(new THREE.BoxGeometry(hero ? .29:.82,.19,2.84).translate(0,-.29,0),tie.matrix,'enamel',j%2?0x65343c:0x894743);
    }
    if (!hero) continue;
    for (const side of [-1,1]) {
      const curve=[];
      for (let k=0;k<=10;k++) {
        const a=k*Math.PI/10;
        curve.push(point(d+span*(.5-.46*Math.cos(a)),-2.94+2.06*Math.sin(a),side*1.02));
      }
      b.wire(teal,curve,.21,12);
      if (side>0) {
        for (const p of curve) p.y-=.15;
        b.wire(gold,curve,.076,9);
      }
    }
    if (i%4===0) await ctx.step();
  }
  return b.finish(mats,'sky viaduct');
}
