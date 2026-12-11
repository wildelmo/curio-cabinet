import * as THREE from 'three';
import { mat } from '../core/geometry.js';
import { GlowPoints } from '../core/glowPoints.js';
import { mulberry32 } from '../core/random.js';
import { Work,cream,gold,brass,red,TAU } from './workshop.js';
import { moon } from './dimensions.js';

export function heavens(kit,mats,hero,halos) {
  const b=new Work();
  const rng=mulberry32(243);
  const shape=new THREE.Shape();
  shape.moveTo(0,4.38);
  shape.bezierCurveTo(-6,4,-6,-4.58,0,-4.58);
  shape.bezierCurveTo(2.7,-4.58,4.48,-2.48,4.58,-.12);
  shape.bezierCurveTo(1.92,-4.1,-4.95,-.71,0,4.38);
  b.part(new THREE.ExtrudeGeometry(shape,{depth:.45,curveSegments:12,bevelEnabled:hero,bevelSegments:2,bevelSize:.11,bevelThickness:.15}),
    0xffdf89,mat(...moon,0,.14,.14),'light');
  b.star(moon[0]+1.5,moon[1]+1.28,moon[2],1.02,4);
  b.star(moon[0]+3.3,moon[1]+3.3,moon[2],.42,4);
  if(hero) {
    for (let i=0;i<4;i++) {
      const x=moon[0]-1.7+i*1.47, y=moon[1]-4.32+.29*i;
      const h=[2.26,4.47,2.94,5.11][i];
      b.rod(gold,[x,y,moon[2]],[x,y-h,moon[2]],.025);
      b.star(x,y-h,moon[2],i%2 ? .56:.33);
      halos.push([x,y-h,moon[2]+.2,2.41]);
    }
    for (let i=0;i<10;i++) {
      const x=-18.6+rng()*38, y=14+rng()*15, z=-4-rng()*6;
      b.star(x,y,z,.18+.32*rng(),4);
    }
    halos.push([moon[0]-1.83,moon[1]-1.35,moon[2]+2.7,15],[moon[0]+1.5,moon[1]+1.28,moon[2]+.3,5]);
  }
  // Little banks of cloud escape over the sides of the book.
  for(const [x,y,z,r] of [[-16,3.55,6.9,2.46],[14,3.45,6.7,2.34],[15,4,-8.6,2.86],[-4,3.6,-11.8,2.36],[-18,5,-5,2.2],[4,3.3,-11,2.3]]) {
    for(let i=0;i<(hero?16:5);i++) {
      const k=r*(.36+rng()*.51),a=i*2.4;
      const h=rng();
      b.orb(h>.53?0xffe4e9:0xb7b3e1,x+r*Math.sin(a)*1.34,y+h*r*.78-.66,z+r*Math.cos(a)*.75,k*1.08,k*.87,k,'cloud',hero?1:0);
    }
  }
  const root=b.finish(mats,'moonrise');
  if(hero) {
    const light=new GlowPoints(kit,halos.length,{name:'lamplight',core:.46});
    halos.forEach(([x,y,z,r],i)=>light.set(i,x,y,z,1,.45,.085,r,.75));
    light.commit(halos.length);
    root.add(light.mesh);
  }
  return root;
}

// Model one envelope with six flight feathers. The paper flexes at its two
// folds in the vertex shader, independently for every instance.
export function letters(kit) {
  const b=new Work();
  b.box(cream,0,0,0,1.69,1.07,.18);
  for (const s of [-1,1]) {
    b.rod(brass,[0,-.16,.094],[s*.82,.49,.094],.028);
    b.rod(brass,[s*.82,-.5,.094],[s*.19,-.04,.094],.016);
    for (let j=0;j<3;j++) {
      const feather=new THREE.Shape();
      const w=1.97-.26*j;
      feather.moveTo(.73,0);
      feather.bezierCurveTo(1,.36,w-.32,.36,w,.62);
      feather.bezierCurveTo(w,.23,w-.37,-.18,.76,-.14);
      const g=new THREE.ExtrudeGeometry(feather,{bevelEnabled:false,depth:.082,curveSegments:5});
      if(s<0) g.rotateY(Math.PI);
      b.part(g,j===0?0xffeda2:0xfff6e8,mat(0,.23-j*.22,.02));
    }
  }
  b.orb(red,0,-.12,.133,.21,.2,.12,undefined,1);
  b.orb(gold,0,-.12,.23,.076);
  const time={value:0};
  const paper=kit.paint({side:THREE.DoubleSide,emissive:0x533014});
  paper.onBeforeCompile=shader=>{
    shader.uniforms.t=time;
    shader.vertexShader='uniform float t;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed = position;
      float span = max(0.,abs(position.x)-.84);
      float angle = .18+.77*sin(t*7.8+float(gl_InstanceID)*1.66-span*.52);
      transformed.x += sign(position.x)*span*(cos(angle)-1.);
      transformed.y += span*sin(angle);
    `);
  };
  const letter = b.finish({enamel:paper},'letter').children[0];
  const mail=new THREE.InstancedMesh(letter.geometry,paper,10);
  mail.name='winged letters';
  mail.frustumCulled=false;
  const dust=new GlowPoints(kit,500,{name:'stardust',core:1.55});
  const pose=new THREE.Object3D();
  const rnd=mulberry32(343);
  const motes=Array.from({length:160},()=>[rnd()*TAU,6+rnd()*14,rnd()*22,rnd()]);
  const path=new THREE.CatmullRomCurve3([[0,1.7,14],[2,9,14],[14,14,8],[16,20,0],[12,24,-2],[7,26,5],[-2,25,8],[-8,19,6],[-3.9,7.46,7.96]].map(p=>new THREE.Vector3(...p)));
  const v=new THREE.Vector3();
  const state={ age:12 };
  function update(t,dt) {
    time.value=t;
    state.age+=dt;
    let count=0,k=0;
    for (const [angle,r,h,s] of motes) {
      const a=angle+t*(.06+.065*s),y=4+(h+t*.52)%23;
      const alpha=.48+.46*Math.sin(t*2.11+angle*21);
      dust.set(k++,r*Math.sin(a),y,r*Math.cos(a)*.81,1,.62+s*.35,.21+s*.41,.14+s*.49,alpha);
    }
    for (let i=0;i<3;i++) {
      const a=i*2.17+t*.27-.87;
      pose.position.set(16.9*Math.sin(a),16+i*3.67+Math.sin(t*1.27+i)*1.2,11*Math.cos(a));
      pose.rotation.set(.1,.29*Math.sin(a),.29*Math.cos(a*2)+.13*Math.sin(t*3+i));
      pose.scale.setScalar(.83+.18*Math.cos(a));
      pose.updateMatrix();
      mail.setMatrixAt(count++,pose.matrix);
    }
    // Send a little flight of letters from the seal, around the moon and
    // down to the slot in the red postbox, each with a comet tail.
    for (let i=0;i<7;i++) {
      const u=(state.age-i*.22)/5.48;
      if(u<0 || u>1) continue;
      path.getPointAt(u,pose.position);
      pose.position.x+=Math.sin(21*u+i)*Math.sin(Math.PI*u);
      pose.scale.setScalar(Math.min(1.1,u*14,(1-u)*13));
      pose.rotation.set(.18,.3*Math.cos(u*TAU),.36*Math.sin(17*u+i));
      pose.updateMatrix();
      mail.setMatrixAt(count++,pose.matrix);
      for(let j=0;j<29;j++) {
        const f=Math.max(0,u-.002*j);
        path.getPointAt(f,v);
        v.x+=Math.sin(f*21+i)*Math.sin(f*Math.PI)+.17*Math.cos(j*4);
        dust.set(k++,v.x,v.y+.22*Math.sin(j*4),v.z,1,.75,.29,.57-.01*j,1-j/29);
      }
    }
    mail.count=count;
    mail.instanceMatrix.needsUpdate=true;
    dust.commit(k);
  }
  return { mail, dust:dust.mesh, update, send(){ state.age=0; } };
}
