import * as THREE from 'three';
import { taperedTube } from '../core/geometry.js';
import { mulberry32 } from '../core/random.js';
import { Work, gold, oak, teal, TAU } from './workshop.js';
import { rail, rx, rz } from './dimensions.js';

const crowns=[
  [-13,18,1,4],[-10,20,-2,4.4],[-6,22,-3,4.2],[-8,24.7,-3,3.3],
  [-2.7,22.5,-6.4,4], [1,20,-7,3.3],[-9,17,-8,4.3],
  [-12,12.8,-2,3.8],[8.9,14.3,-2,3.3],[11.8,12.6,-1.4,2.7],
];

export function lantern(b,x,y,z,drop,r,halos) {
  b.rod(gold,[x,y,z],[x,y-drop,z],.036);
  y-=drop;
  b.drum(0xffa72a,x,y-r,z,r*.87,r*.87,1.84*r,7,'light');
  b.drum(gold,x,y,z,r*1.22,.25*r,r*.84,7);
  b.drum(oak,x,y-r*1.96,z,.61*r,1.19*r,r*.43,7);
  for (const s of [-1,1]) b.rod(oak,[x+s*r*.79,y,z],[x+s*r*.79,y-2*r,z],.036);
  b.orb(gold,x,y-r*2.49,z,.14,.25,.14);
  halos.push([x,y-r,z,r*9]);
}

// A vaulted passage follows the west curve. Both mouths stay perpendicular
// to the train, which clears the vault even at the chimney.
function passage(b, hero) {
  const pos=[], idx=[];
  for (let i=0;i<=8;i++) {
    const a=-Math.PI/2+(i-4)*.094;
    const yaw=Math.atan2(rz*Math.sin(a),rx*Math.cos(a));
    b.place(rx*Math.sin(a),rail,rz*Math.cos(a),yaw,()=>{
      const profile=[[-2.33,-.28],[-2.33,2.43]];
      for(let j=1;j<=12;j++) {
        const v=Math.PI*j/12;
        profile.push([-2.33*Math.cos(v),2.43+2.33*Math.sin(v)]);
      }
      profile.push([2.33,-.28]);
      for (let j=0;j<profile.length;j++) {
        const [z,y]=profile[j];
        const v=new THREE.Vector3(0,y,z).applyMatrix4(b.frame);
        const k=pos.length/3;
        pos.push(...v.toArray());
        if (i && j) idx.push(k-16,k-1,k,k-16,k,k-15);
      }
      if(hero && i>0 && i<8) {
        for (const s of [-1,1]) {
          for (let j=0;j<4;j++) {
            b.box(j%2?0x6c3c3d:0x744239,.02*(j%2),j*1.21-.99,s*2.7,1.11,1.16,.75);
          }
          b.orb(0x37624b,0,3.01,s*2.7,.84,.79,.67);
        }
        b.orb(0x415f44,0,4.62,0,1.6,.69,2.9);
      }
      if (i!==0 && i!==8) return;
      for (let j=0;j<13;j++) {
        const a=(j+.5)*Math.PI/13;
        b.box(j%2 ? 0x964836 : 0xc0794a,0,2.43+2.69*Math.sin(a),2.69*Math.cos(a),1.08,.65,.84,0,undefined,-a);
      }
      for (const side of [-1,1]) {
        b.box(0x80453c,0,.38,2.72*side,1.32,4.38,.82);
        b.box(gold,0,2.38,2.72*side,1.53,.28,1.04);
      }
      if (hero) {
        const pts=profile.map(([z,y])=>[i ? .57:-.57,y,z]);
        b.wire(gold,pts,.099,24);
      }
    });
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  b.part(g,0x2e2034,null,'lining');
}

export async function tree(ctx,mats,hero,halos) {
  const rnd=mulberry32(69), b=new Work(), leaves=new Work();
  passage(b,hero);
  function limb(points,from,to,c=0x633845) {
    const segments=hero ? 12 : 5, radial=hero ? 8 : 5;
    const g=taperedTube(points,from,to,{segments,radial});
    b.part(g,c);
    if (hero && from>1.35) {
      // Follow the taper and grain around the trunk.
      const p=g.attributes.position;
      for (let j=1;j<radial;j+=2) {
        const path=[];
        for(let i=0;i<=segments;i++) path.push(new THREE.Vector3().fromBufferAttribute(p,i*(radial+1)+j));
        b.wire(j%3 ? 0x87453a : 0x43273a,path,.09,segments);
      }
    }
  }
  limb([[-4,3.4,-3],[-3,7,-2],[-5.6,11,-3],[-4.6,17,-3.7],[-7,23,-3]],3.85,1);
  limb([[-4,5,-2],[-8.5,7,-1],[-10,11,0],[-12.8,12,0],[-16.6,11.8,0],[-18.5,9,0],[-17.86,2.13,0]],2.7,1.04);
  limb([[-6,9.2,-2.3],[-9,12,0],[-10.3,16,1],[-14,18,1]],1.73,.5);
  limb([[-4,7,-2],[.4,11,-2],[5.2,11.5,-3],[11.8,12.6,-1.4]],2.1,.55);
  for (let i=0;i<8;i++) {
    const a=i*TAU/8;
    const at=(r,y,k)=>[-4+r*Math.sin(a+k),y,-2+r*Math.cos(a+k)];
    limb([at(1,7,0),at(3.4,4.4,.19),at(5,3.7,0),at(7,2.76,-.15)],1.6,.36);
  }
  if (hero) await ctx.step();
  const peach=[0xff8492,0xffad9c,0xffbac6,0xfa7c91,0xffadc7];
  const rose=[0x963356,0xbc416a,0xd34f73,0xea6989,0xc83966];
  for (const [x,y,z,r] of crowns) {
    const left = x<6;
    limb([left?[-5,14,-3.5]:[4,11.2,-3],[(x+(left?-5:4))/2,y-3,z+.4],[x,y,z]],.89,.23);
    leaves.orb(0xb43e68,x,y,z,r,r*.58,r,'petals',1);
    const n=hero?26:4;
    for (let i=0;i<n;i++) {
      const a=i*2.4, k=Math.sqrt(rnd()), s=(.21+.27*rnd())*r;
      const h=(rnd()-.38)*r*.67;
      const px=x+r*k*Math.sin(a), pz=z+r*k*Math.cos(a), py=y+h;
      const col=(h>0?peach:rose)[Math.floor(rnd()*5)];
      leaves.orb(col,px,py,pz,s,s*.81,s,'petals',0);
      if (!hero) continue;
      for (let j=0;j<4;j++) {
        const w=s*(.21+.24*rnd()), q=j*1.57;
        leaves.part(new THREE.OctahedronGeometry(w).rotateX(i*.94).rotateZ(j*.87).translate(px+Math.sin(q)*s*.8,py+.46*s,pz+Math.cos(q)*s*.8),
          j%2?col:peach[i%5],null,'petals');
      }
      if (i%5===0 && k>.45) {
        const size=1+rnd()*2.37;
        for (let j=0;j<6;j++) {
          const w=(6-j)*.079;
          leaves.orb(rose[(i+j)%5],px+.11*Math.sin(j),py-size*j/5,pz,w,w+.16,w,'petals');
        }
      }
    }
    if (hero) await ctx.step();
  }
  if (hero) {
    for (const [x,y,z,l] of [[-15,18,2,3.9],[-11,18.6,3,2.8],[-8.4,21,1,4.5],[11,13.6,0,3.3],[8.4,14.5,1,2.3],[-1,21,-6,4.2],[-12,17,-7,5]]) {
      lantern(b,x,y,z,l,.43,halos);
    }
    // Strings of little lights sag between the boughs.
    for (const [a,end] of [[[-15,18,2],[-7,19,2]],[[4,17,-2],[12,12.8,-1]], [[-8,19,-6],[2,20,-6]]]) {
      const p=[];
      for(let i=0;i<=12;i++) {
        const u=i/12;
        const v=a.map((x,j)=>x*(1-u)+end[j]*u);
        v[1]-=8*u*(1-u);
        p.push(v);
        b.orb(i%3?0xffb546:0xffdfb6,...v,.116,.17,.116,'light');
        halos.push([...v,1.14]);
      }
      b.wire(0x844234,p,.036);
    }
  }
  // Moss mounds and a constellation of small flowers among the roots.
  for (let i=0;i<(hero?105:18);i++) {
    const a=i*2.4, r=Math.sqrt(rnd());
    const x=Math.cos(a)*11*r,z=Math.sin(a)*7.85*r;
    const y=3.45+.46*rnd(), w=.68+rnd()*1.8;
    b.orb([0x155056,0x187166,0x458647,teal][i%4],x,y,z,w,1.24,w);
    if (hero && i%2) {
      for (let j=0;j<4;j++) {
        b.orb(j%2 ? 0xffb548 : 0xfa6d82,x+.5*Math.cos(j),y+1.1,z+.5*Math.sin(j),.17,.26,.17);
      }
    }
  }
  await ctx.step();
  const root=b.finish(mats,'roots');
  root.add(leaves.finish(mats,'cherry blossom'));
  return root;
}

// A few loose petals turn independently as they fall past the platform.
// Every one follows the same wind field, with no per-frame buffer upload.
export function fallingPetals(kit) {
  const t={value:0};
  const material=kit.track(new THREE.ShaderMaterial({
    uniforms:{ t },side:THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float t;
      varying float light;
      void main() {
        float i = float(gl_InstanceID);
        float a = i*2.4;
        float f = fract(t*(.065+.021*cos(i)) + i*.618);
        vec3 p = position * smoothstep(0.,.12,f) * (1.-smoothstep(.84,1.,f));
        float turn = t*2.8+a;
        p.xz = mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p.xz;
        float roll = sin(t*1.9 + i*13.);
        p.xy = mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p.xy;
        p.x += -8. + sin(a)*7. + f*(10. + 3.*sin(1.4*t+a));
        p.y += 21. + 2.*cos(a) - f*17.;
        p.z += 2. + 5.*cos(i*1.87) + f*4.;
        light=.5+.5*cos(turn);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying float light;
      void main(){
        gl_FragColor=vec4(1.,.39+.39*light,.61+.22*light,1.);
      }`,
  }));
  const petal = new THREE.BufferGeometry();
  petal.setAttribute('position',new THREE.Float32BufferAttribute([-.16,0,0,0,.1,.03,.11,.066,0,.16,-.02,0,0,-.092,.03],3));
  petal.setIndex([0,1,4,1,2,4,2,3,4]);
  const mesh = new THREE.InstancedMesh(petal,material,72);
  mesh.frustumCulled=false;
  mesh.name='loose petals';
  return { mesh, update(time){ t.value=time; } };
}
