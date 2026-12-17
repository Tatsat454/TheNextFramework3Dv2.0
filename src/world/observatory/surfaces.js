import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// All coordinates are in metres, +Y up. Each moving assembly is one draw call.
export const TAU = 2 * Math.PI;
export const GOLD = "#f2bc61", BRASS = "#bc7337", BRONZE = "#75412b";
export const LAPIS = "#203260", INK = "#101934", IVORY = "#e8c798";
export const STONE = 0, METAL = 1, LIGHT = 2, TILE = 3;
export const polar = (a, r, y) => new T.Vector3(Math.sin(a)*r, y, Math.cos(a)*r);

export function makeSurface() {
  return new T.ShaderMaterial({
    uniforms: {
      daylight: { value: 0 }, clock: { value: 0 },
      cutaway: { value: 0 }, viewer: { value: new T.Vector3() },
    },
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 pigment;
      varying vec4 paint;
      varying vec3 point, n;
      void main() {
        paint = pigment;
        vec4 p = modelMatrix * vec4(position, 1.);
        point = p.xyz;
        n = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 paint;
      varying vec3 point, n;
      uniform float daylight, clock;
      uniform vec3 viewer;
      uniform float cutaway;
      void main() {
        #ifdef INSTRUMENT
          // Keep the outer machinery visible around a clear line of sight to the player.
          if (cutaway > .5 && point.y > .22) {
            vec3 sight = viewer-cameraPosition;
            float t = dot(point-cameraPosition, sight)/max(.001, dot(sight, sight));
            float gap = length(point-(cameraPosition+t*sight));
            if (t < 1. && gap < .51 + 1.12*t) discard;
          }
        #endif
        vec3 N = normalize(n) * (gl_FrontFacing ? 1. : -1.);
        vec3 V = normalize(cameraPosition - point);
        vec3 L = vec3(0., 3.55, 0.) - point;
        float d = length(L);
        L /= max(d, 0.001);
        float radial = length(point.xz);
        float lamp = 1. / (1. + .082 * d*d);
        float rim = pow(1. - clamp(dot(N, V), 0., 1.), 3.);
        vec3 key = normalize(vec3(-.43, .81, .37));
        float moon = .5 + .5 * dot(N, key);
        float warm = lamp * (.18 + 1.55 * max(dot(N, L), 0.));
        float contact = mix(.48, 1., smoothstep(0., 1.4, point.y));
        vec3 cool = mix(vec3(.24, .27, .54), vec3(.88, 1.02, 1.36), moon*moon);
        vec3 sun = vec3(1., .56, .25);
        vec3 base = paint.rgb;
        vec3 rgb = base * (cool * contact + sun * (warm * 2.4 + daylight * .29));
        if (paint.a > 2.5) {
          // The tiled walkway picks up a pool of light from the mechanical sun.
          vec3 R = reflect(-V, N);
          float reflection = pow(max(0., dot(R, L)), 18.);
          float gild = .055 * reflection + .016 * pow(max(dot(R, key), 0.), 6.);
          float shade = mix(1., .32, smoothstep(10., 14.3, radial));
          float foot = smoothstep(1.73, 3.08, radial);
          vec2 p = point.xz;
          float vein = sin(p.x*3.1 + .84*p.y + 1.2*sin(1.7*p.y+.42*p.x) + .45*sin(6.*p.x+p.y*3.1));
          float marble = .96 + .048*vein + .05*pow(max(0., vein), 8.);
          float edge = smoothstep(8., 13., radial);
          float bounce = edge*pow(.5+.5*cos(16.*atan(p.x, p.y)), 5.);
          rgb = (base * marble * (cool*.75 + sun*(warm*4.4+daylight*.2)) + sun*gild + vec3(.02, .04, .09)*rim) * shade * foot;
          rgb += bounce*vec3(.073, .032, .012);
        } else if (paint.a > 1.5) {
          rgb = base * (1.13 + .07*sin(clock*1.7 + point.y));
        } else if (paint.a > .5) {
          // A narrow warm horizon and cool skylight reflected in chased brass.
          vec3 R = reflect(-V, N);
          float band = pow(1. - min(1., abs(R.y-.24)), 9.);
          float spec = pow(max(0., dot(R, key)), 32.) + pow(max(0., dot(R, L)), 22.)*lamp;
          rgb = base * (.28 + .65*moon*moon + 1.15*band + .56*rim + 1.4*warm)
              + vec3(1., .84, .52)*spec*.78;
        } else {
          rgb += vec3(.035, .08, .18)*rim*moon;
        }
        float haze = smoothstep(14., 42., length(cameraPosition-point))*.38;
        gl_FragColor = vec4(mix(rgb, vec3(.046, .078, .19), haze), 1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function assembly(material) {
  const parts = [];
  const euler = new T.Euler(0, 0, 0, "YXZ");
  const matrix = new T.Matrix4();
  const color = new T.Color();
  function add(g, tint, kind, x, y, z, yaw = 0, pitch = 0, roll = 0) {
    g.applyMatrix4(matrix.makeRotationFromEuler(euler.set(pitch, yaw, roll)).setPosition(x, y, z));
    const count = g.attributes.position.count;
    const rgba = new Float32Array(count * 4);
    color.set(tint);
    for (let i = 0; i<count; i++) {
      color.toArray(rgba, i*4);
      rgba[i*4 + 3] = kind;
    }
    g.setAttribute("pigment", new T.BufferAttribute(rgba, 4));
    g.deleteAttribute("uv");
    if (!g.index) g.setIndex(Array.from({length:count},(_, i)=>i));
    parts.push(g);
  }
  return {
    add,
    box(x, y, z, w, h, d, tint, kind = STONE, yaw = 0, roll = 0) {
      add(new T.BoxGeometry(w, h, d), tint, kind, x, y, z, yaw, 0, roll);
    },
    drum(y, r, h, tint, kind = METAL, top = r, sides = 64) {
      add(new T.CylinderGeometry(top, r, h, sides), tint, kind, 0, y, 0);
    },
    ring(r, y, thickness, tint = GOLD, kind = METAL, sides = 96) {
      add(new T.TorusGeometry(r, thickness, 6, sides), tint, kind, 0, y, 0, 0, Math.PI/2);
    },
    spoke(a, r, y, width, height, length, tint, kind = METAL) {
      add(new T.BoxGeometry(width, height, length), tint, kind, Math.sin(a)*r, y, Math.cos(a)*r, a);
    },
    rod(from, to, r, c = GOLD, kind = METAL, sides = 8) {
      const v = to.clone().sub(from);
      const g = new T.CylinderGeometry(r, r, v.length(), sides);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()));
      const mid = from.clone().lerp(to, .5);
      add(g, c, kind, mid.x, mid.y, mid.z);
    },
    finish(parent, name) {
      const geometry = mergeGeometries(parts);
      parts.length = 0;
      const mesh = new T.Mesh(geometry, material);
      mesh.name = name;
      parent.add(mesh);
      return mesh;
    },
  };
}

function glowMap() {
  const size = 96;
  const data = new Uint8Array(size*size*4);
  for (let y = 0; y<size; y++) for (let x = 0; x<size; x++) {
    const r = Math.min(1, Math.hypot(x+.5-size/2, y+.5-size/2)/(size/2));
    data.set([255, 255, 255, Math.round(255*((1-r)**3*.62 + (1-r)**11*.38))],(y*size+x)*4);
  }
  const map = new T.DataTexture(data, size, size);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

let haloTexture;
export function radialLight() {
  return haloTexture ??= glowMap();
}
export function halo(parent, x, y, z, size, color, opacity) {
  const glow = new T.Sprite(new T.SpriteMaterial({
    map: radialLight(), color, transparent:true, opacity, depthWrite:false,
    blending:T.AdditiveBlending, fog:false,
  }));
  glow.position.set(x, y, z);
  glow.scale.set(size, size, 1);
  parent.add(glow);
  return glow;
}
