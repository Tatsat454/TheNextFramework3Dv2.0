import * as T from "three";
import { mulberry32 } from "../noise.js";
import {
  TAU, GOLD, BRASS, BRONZE, LAPIS, INK, IVORY, METAL, LIGHT, TILE, STONE,
  assembly, polar, halo,
} from "./surfaces.js";

function nightSky(root, material, random) {
  const sky = new T.Mesh(new T.SphereGeometry(108, 64, 32), new T.ShaderMaterial({
    side:T.BackSide, uniforms:material.uniforms,
    vertexShader: /* glsl */ `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 ray;
      uniform float daylight, clock;
      void main() {
        vec3 d = normalize(ray);
        float t = max(d.y, 0.);
        vec3 sky = mix(vec3(.025, .058, .21), vec3(.003, .006, .036), smoothstep(.04, .66, t));
        float band = d.y - .21 + .1*sin(6.*d.x+4.*d.z+.042*clock) + .05*d.z;
        float glow = exp(-abs(band)*9.);
        sky += glow*mix(vec3(.09, .04, .24), vec3(.009, .225, .33), .5+.5*sin(d.z*5.+d.x*3.));
        sky += vec3(.32, .10, .11) * exp(-13.*t);
        sky += daylight * vec3(.48, .19, .046) * exp(-4.*t);
        gl_FragColor = vec4(sky, 1.);
        #include <colorspace_fragment>
      }
    `,
  }));
  sky.name = "Night beyond the arcade";
  root.add(sky);

  const points = [], colors = [];
  for (let i = 0;i<4200;i++) {
    const a = random()*TAU, y = random(), r = Math.sqrt(1-y*y);
    points.push(88*r*Math.sin(a), 88*y, 88*r*Math.cos(a));
    const b = .25 + random()**3 * .74;
    colors.push(b*.84, b*.94, b);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const stars = new T.Points(g, new T.PointsMaterial({size:.27, vertexColors:true, fog:false}));
  root.add(stars);
  // Nested silhouettes are outside the open arcade, visible at eye level.
  for (let layer = 0; layer<3; layer++) {
    const r = 72-layer*15, ridge = [];
    for (let i = 0;i<192;i++) {
      const a = i*TAU/192;
      const h = 9-layer*3 + Math.sin(5*a+layer*1.9)*2.5 + Math.sin(a*13+layer)*1.8 + random()*2;
      ridge.push(polar(a, r, h));
    }
    const p = [];
    ridge.forEach((v, i) => {
      const w = ridge[(i+1)%ridge.length];
      p.push(v.x, v.y, v.z, w.x, w.y, w.z, w.x, -15, w.z, v.x, v.y, v.z, w.x, -15, w.z, v.x, -15, v.z);
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({color:["#514786", "#303768", "#162448"][layer], side:T.DoubleSide}));
    root.add(mesh);
  }
  return stars;
}

function floor(b, exhibits, random) {
  b.drum(-.22, 20, .32, INK, STONE);
  b.drum(-1.55, 50, .25, "#0c142c", STONE);
  // Concentric wedge tiles avoid an axis-aligned grid under the compass.
  const slate = ["#344470", "#303e65", "#354368", "#37496e", "#303d63"];
  for (let row = 0;row<7;row++) {
    const r = 1.8 + row*1.72;
    const n = row<2 ? 20 : row<5 ? 40 : 60;
    for (let i = 0;i<n;i++) {
      const a = (i+(row%2)*.5)*TAU/n;
      const g = new T.RingGeometry(r, r+1.697, 5, 1, a, TAU/n-.018/r);
      b.add(g, slate[Math.floor(random()*slate.length)], TILE, 0, 0, 0, 0, -Math.PI/2);
    }
  }
  for (const r of [2.55, 2.76, 4.93, 5.06, 11.98, 12.22, 13.56]) b.ring(r, .005, .026, BRASS);
  for (let i = 0;i<120;i++) {
    const a = TAU*i/120;
    const length = i%5 ? .13 : i%15 ? .3 : .51;
    b.spoke(a, 4.91-length/2, .012, i%5 ? .026 : .065, .018, length, GOLD);
    if (i%3===0) b.spoke(a, 12.10, .018, .08, .02, .21, GOLD);
  }
  for (let i = 0;i<16;i++) {
    const a = i*TAU/16;
    const p = polar(a, 2.8, .022), q = polar(a, i%2 ? 3.6 : 4.34, .022);
    for (const sign of [-1, 1]) {
      const corner = polar(a+sign*.095, 3.16, .022);
      const g = new T.BufferGeometry().setFromPoints([p, corner, q]);
      g.computeVertexNormals();
      b.add(g, sign===1?BRASS:GOLD, METAL, 0, 0, 0);
    }
  }
  // An inset border and a low parapet mark the actual edge of the playable ring.
  b.drum(-.49, 19.5, .73, "#142749", STONE);
  for (let i = 0;i<80;i++) {
    const a = i*TAU/80;
    b.spoke(a, 13.97, .08, 1.086, .16, .4, LAPIS, STONE);
    b.spoke(a, 13.97, .17, 1.085, .046, .36, BRASS);
    if (i%2===0) {
      b.spoke(a, 14, .53, .22, .92, .22, BRONZE);
      b.add(new T.OctahedronGeometry(.18), GOLD, METAL, ...polar(a, 14, 1.03).toArray());
    }
  }
  for (const h of [.43, .86]) b.ring(14, h, .048, BRASS, METAL, 160);
  for (const {x, z} of exhibits) {
    const a = Math.atan2(x, z), r = Math.hypot(x, z);
    for (const sign of [-1, 1]) {
      const d = (r-2.02+4.99)/2, dx = sign*.17;
      b.box(Math.sin(a)*d+dx*Math.cos(a), .023, Math.cos(a)*d-dx*Math.sin(a),
        .048, .025, r-2.02-4.99, GOLD, METAL, a);
    }
    for (const [radius, h, tint, finish] of [[2.16, .025, BRASS, METAL], [2.07, .044, INK, STONE], [1.48, .065, BRONZE, METAL]]) {
      b.add(new T.CylinderGeometry(radius, radius, h, 48), tint, finish, x, h/2, z);
    }
  }
}

function arcade(b, root) {
  const bays = 16;
  const colRadius = 18.85;
  const archWidth = colRadius*Math.sin(Math.PI/bays);
  const depth = colRadius*Math.cos(Math.PI/bays);
  for (let i = 0;i<bays;i++) {
    const a = i*TAU/bays, s = Math.sin(a), c = Math.cos(a);
    const col = a+Math.PI/bays;
    const shaft = (h, r, height, tint, kind = METAL, top = r) =>
      b.add(new T.CylinderGeometry(top, r, height, 12), tint, kind, ...polar(col, colRadius, h).toArray(), col);
    shaft(.28, 1.2, 1.08, INK, STONE);
    shaft(.92, 1.09, .22, BRASS);
    shaft(1.29, 1, .54, LAPIS, STONE, .76);
    shaft(4.33, .76, 5.68, "#635779", STONE, .57);
    shaft(7.4, .68, .66, BRONZE, METAL, 1.06);
    shaft(7.81, 1.12, .19, GOLD);
    for (const y of [1.55, 1.77, 6.96, 7.14]) shaft(y, y<2 ? .8 : .71, .094, GOLD);
    for (let k = 0;k<8;k++) {
      const t = col + k*TAU/8;
      b.rod(polar(col, colRadius, 1.78).add(polar(t, .74, 0)), polar(col, colRadius, 6.95).add(polar(t, .57, 0)), .055, INK, STONE);
    }
    // A gilded pennant hangs from alternating columns. Cut the tails in cloth,
    // leaving the stargazing bays open and the dial unobstructed.
    if (i%2===1 && i!==bays-1) {
      const t = col, mount = polar(t, 17.94, 0);
      const at = (x, y, d = 0)=>new T.Vector3(mount.x+x*Math.cos(t)-d*Math.sin(t), y, mount.z-x*Math.sin(t)-d*Math.cos(t));
      const outline = new T.Shape();
      outline.moveTo(-.75, 7.22);
      for (const [x, y] of [[-.75, 3.65], [0, 3.13], [.75, 3.65], [.75, 7.22]]) outline.lineTo(x, y);
      b.add(new T.ShapeGeometry(outline), "#285c77", STONE, mount.x, 0, mount.z, t);
      b.rod(at(-.99, 7.22), at(.99, 7.22), .074, GOLD);
      for (const sign of [-1, 1]) {
        b.rod(at(sign*.66, 7.1, .028), at(sign*.66, 3.74, .028), .024, GOLD);
        b.rod(at(sign*.66, 3.74, .028), at(0, 3.28, .028), .024, GOLD);
      }
      const medallion = at(0, 5.43, .04);
      b.add(new T.TorusGeometry(.42, .025, 5, 24), GOLD, METAL, ...medallion.toArray(), t);
      const jewel = new T.OctahedronGeometry(.26).scale(.74, 3.3, .35);
      b.add(jewel, GOLD, METAL, ...medallion.toArray(), t);
    }
    // Voussoirs, keystone and a second, recessed band of gilt.
    for (let j = 0;j<17;j++) {
      const t = (j+.5)*Math.PI/17, key = j===8;
      const dx = archWidth*Math.cos(t), y = 7.82+archWidth*Math.sin(t);
      const block = (r, w, h, d, tint, kind)=>b.box(s*r+c*dx, y, c*r-s*dx, w, h, d, tint, kind, a, t-Math.PI/2);
      block(depth, .79, key?1.69:1.19, 1.38, key?BRASS:i%2?"#3a3d65":"#44456b", key?METAL:STONE);
      block(depth-.72, .73, key?1.34:.10, .14, key?GOLD:BRASS, METAL);
    }
    for (const [y, h, d, tint, kind] of [[12.52, 1.38, 1.67, LAPIS, STONE], [11.96, .12, 1.93, GOLD, METAL], [13, .21, 2, BRASS, METAL]]) {
      b.spoke(a, depth, y, 7.72, h, d, tint, kind);
    }
    // Pendant glass lanterns, hung at alternating lengths.
    const y = i%2 ? 6.65 : 8.58;
    b.rod(polar(a, depth, y), polar(a, depth, 11.2), .034, BRASS);
    for (const sign of [-1, 1]) {
      b.add(new T.CylinderGeometry(.4, .16, .37, 6), BRASS, METAL, ...polar(a, depth, y+.68*sign).toArray(), a, sign>0?0:Math.PI);
    }
    b.add(new T.CylinderGeometry(.3, .3, 1.02, 6), "#ffcc72", LIGHT, ...polar(a, depth, y).toArray(), a);
    halo(root, s*(depth-.36), y, c*(depth-.36), 3.6, "#ff923f", .95);
    // Openwork hemispherical ribs rising to the crown.
    let prev = polar(col, 18.5, 13);
    for (let j = 1;j<=10;j++) {
      const t = j/10*1.28;
      const v = polar(col, 18.5*Math.cos(t), 13+9*Math.sin(t));
      b.rod(prev, v, .17, BRASS);
      prev = v;
    }
  }
  for (const [r, h] of [[16.04, 17.48], [10.8, 20.28], [5.32, 21.63], [5.32, 21.98]]) b.ring(r, h, .115, BRASS);
  for (let i = 0;i<32;i++) b.spoke(i*TAU/32, 5.32, 21.79, .14, .56, .26, GOLD);
}

export function makeRotunda(root, material, exhibits) {
  const random = mulberry32(4571);
  const stars = nightSky(root, material, random);
  const b = assembly(material);
  floor(b, exhibits, random);
  arcade(b, root);
  b.finish(root, "Fluted arcade and compass pavement");
  const dust = [];
  for (let i = 0;i<420;i++) {
    const point = polar(random()*TAU, 2+random()*13, .2+random()*13);
    dust.push(...point.toArray());
  }
  const motes = new T.Points(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(dust, 3)),
    new T.PointsMaterial({color:IVORY, size:.038, fog:false, transparent:true, opacity:.64, depthWrite:false}));
  root.add(motes);
  return (time) => {
    stars.rotation.y = time * .002;
    motes.rotation.y = time * .015;
  };
}
