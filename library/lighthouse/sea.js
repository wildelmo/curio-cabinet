import * as THREE from 'three';
import { noiseTexture } from '../core/textures.js';
import { SEA, RADIUS, TOWER, TAU } from './dimensions.js';

// Each row gives the wavenumber in x and z, angular frequency and amplitude.
// Sample the same travelling waves on the CPU for the boat and on the GPU
// for the sea. The only uploads per frame are time and the moving centres.
const waves = [
  [0.44, 0.86, 1.66, 0.28],
  [-0.81, 0.38, 1.39, 0.21],
  [0.67, 1.54, 2.05, 0.13],
  [-1.8, 0.99, 2.28, 0.07],
];

export function swell(x, z, t) {
  let y = SEA;
  for (const [a, b, speed, h] of waves) y += h * Math.sin(x * a + z * b - t * speed);
  return y;
}

export function ocean(kit) {
  // Last row is the cut edge of the sea, descending into the brass rim.
  const around = 144, rows = 36;
  const geo = new THREE.PlaneGeometry(1, 1, around, rows + 1);
  const p = geo.attributes.position;
  for (let i = 0; i <= rows + 1; i++) {
    const r = RADIUS * Math.min(i / rows, 1);
    for (let j = 0; j <= around; j++) {
      const a = -TAU * j / around;
      p.setXYZ(i * (around + 1) + j, r * Math.cos(a), i > rows ? -1.75 : 0, r * Math.sin(a));
    }
  }
  const u = {
    time: { value: 0 },
    grain: { value: kit.trackTexture(noiseTexture(128, { scale: 9, contrast: 1.45 })) },
    wave: { value: waves.map(w => new THREE.Vector4(...w)) },
    boat: { value: new THREE.Vector4() },
    splash: { value: new THREE.Vector4() },
  };
  const mat = kit.track(new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `
      uniform vec4 wave[4];
      uniform float time;
      varying vec3 pos, slope, eye;
      varying float side;
      void main() {
        pos = position;
        vec2 s = vec2(0.);
        for(int i = 0; i < 4; ++i) {
          vec4 w = wave[i];
          float a = dot(w.xy, pos.xz) - time * w.z;
          pos.y += w.w * sin(a);
          s += w.w * cos(a) * w.xy;
        }
        slope = vec3(-s.x, 1., -s.y);
        side = -position.y;
        if (side > 0.) pos.y = position.y;
        vec4 mv = modelViewMatrix * vec4(pos, 1.);
        eye = -mv.xyz * mat3(modelViewMatrix);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D grain;
      uniform vec4 boat, splash;
      uniform float time;
      varying vec3 pos, slope, eye;
      varying float side;
      void main() {
        vec2 p = pos.xz;
        float a = texture2D(grain, p * vec2(.055,.14) - vec2(.013,.06)*time).r;
        float b = texture2D(grain, p * .17 + vec2(.044,-.064)*time).r;
        float chop = a + b - 1.;
        vec3 n = normalize(slope + vec3(.31*(a-.5),0.,.38*chop));
        vec3 ray = reflect(-normalize(eye), n);
        float coast = length((p+vec2(2.,4.))*vec2(.68,1.)) - 7.55;
        float shelf = 1.-smoothstep(.2,6.,coast);
        float surf = 1.-smoothstep(.1,2.2,abs(coast+chop*1.4+pos.y));
        vec3 blue = vec3(.005,.051,.145);
        vec3 jade = vec3(.006,.48,.5);
        float f = clamp(.32 + pos.y*.56 + chop*.28 + shelf*.52 - n.z*.42,0.,1.);
        vec3 col = mix(blue,jade,f*f);
        col += vec3(.12,.34,.49)*pow(1.-abs(dot(normalize(eye),n)),4.);
        float glint = max(0.,dot(ray,normalize(vec3(.43,.44,-.88))));
        col += vec3(1.,.62,.29)*(.25*pow(glint,9.)+2.*pow(glint,115.));
        // A V-shaped wake widens astern. A second wave spreads after a breach.
        vec2 rel = p - boat.xy;
        float aft = -dot(rel,boat.zw);
        float lateral = abs(dot(rel,vec2(-boat.w,boat.z)));
        float wake = (1.-smoothstep(.07,.65,abs(lateral-.72-.26*aft+chop))) *
          smoothstep(-2.1,.2,aft)*(1.-smoothstep(1.,7.,aft));
        float d = length(p-splash.xy);
        float ripple = (1.-smoothstep(.1,1.1,abs(d-splash.z+chop*.6)))*splash.w;
        float foam = smoothstep(.63,.84,max(max(wake,ripple),max(surf,pos.y*1.04)) + chop*.78);
        col = mix(col,vec3(.8,1.,.97),foam);
        if(side > .001) col = mix(col,blue*.5,smoothstep(.0,1.76,side)*.95+.05);
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'swell';
  mesh.position.y = SEA;
  return { mesh, u };
}

// Cone fades towards its rim and along its length. No lights, render targets
// or post-processing passes are needed, even when looking back into the lens.
export function beacon(kit) {
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 0.86, 34, 24, 1, true).translate(0, 17, 0).rotateZ(-Math.PI / 2),
    kit.track(new THREE.ShaderMaterial({
      uniforms: { level: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 v, n;
        varying float distanceAlong;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position,1.);
          v = -mv.xyz;
          n = normalMatrix * normal;
          distanceAlong = uv.y;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float level;
        varying vec3 v, n;
        varying float distanceAlong;
        void main() {
          float a = abs(dot(normalize(n),normalize(v)));
          float fade = 1. - smoothstep(.0,1.,distanceAlong);
          gl_FragColor = vec4(1.,.72,.34, pow(a,.65) * .47 * fade * level);
        }`,
    })),
  );
  beam.name = 'beacon';
  beam.position.set(0, TOWER.lamp - TOWER.floor, 0);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), kit.track(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 p;
      void main(){
        p = uv-.5;
        vec4 mv = modelViewMatrix * vec4(0.,0.,0.,1.);
        float k = length(modelViewMatrix[0].xyz);
        mv.xy += position.xy * k * 14.;
        mv.z += k * 1.65;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 p;
      void main(){
        float d = dot(p,p);
        gl_FragColor = vec4(1.,.58,.14,.64*exp(-d*26.)+.81*exp(-d*130.));
      }`,
  })));
  glow.frustumCulled = false;
  beam.add(glow);
  return beam;
}
