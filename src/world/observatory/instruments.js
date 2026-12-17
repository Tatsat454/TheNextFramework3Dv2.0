import * as T from "three";
import {
  TAU, GOLD, BRASS, BRONZE, LAPIS, INK, IVORY, METAL, LIGHT, STONE, assembly, polar, halo, radialLight,
} from "./surfaces.js";

function gear(b, r, y, teeth) {
  b.drum(y, r, .13, BRONZE);
  b.ring(r*.97, y+.06, .036, GOLD);
  for (let i = 0;i<teeth;i++) b.spoke(i*TAU/teeth, r, y, r*2.8/teeth, .135, .18, BRASS);
}

// The surface patterns are evaluated once per vertex in local space. Every planet
// keeps its markings as its carrier turns around the central spindle.
function globe(group, r, palette, pattern, material) {
  const g = new T.SphereGeometry(r, 48, 32);
  const pos = g.attributes.position;
  const paints = new Float32Array(pos.count*4);
  const colors = palette.map(c=>new T.Color(c));
  for (let i = 0;i<pos.count;i++) {
    const x = pos.getX(i)/r, y = pos.getY(i)/r, z = pos.getZ(i)/r;
    const wave = Math.sin(5*x+4*z+Math.cos(y*11)) + Math.sin(8*y-4*z)+.45*Math.sin(13*x+12*y);
    const band = Math.sin(y*19+.55*wave) + .5*Math.cos(y*33);
    let value = pattern==="bands" ? band : wave;
    if (pattern==="ocean") value = Math.abs(y)>.86 ? 2 : wave>.52 ? .88 : wave<-.36 ? -1 : 0;
    const color = colors[value>1.28 ? 3 : value>.47 ? 2 : value>-.35 ? 1 : 0];
    color.toArray(paints, 4*i);
    paints[4*i+3]=pattern==="sun"?LIGHT:STONE;
  }
  g.setAttribute("pigment", new T.BufferAttribute(paints, 4));
  const mesh = new T.Mesh(g, material);
  group.add(mesh);
  return mesh;
}

function sunCore(root, material) {
  const sun = globe(root, .86, ["#ff9b1b", "#ffbd3d", "#ffda6d", "#fff39e"], "sun", material);
  sun.position.y = 3.55;
  const cage = assembly(material);
  for (let i = 0;i<3;i++) cage.add(new T.TorusGeometry(.895, .025, 6, 64), BRASS, METAL, 0, 0, 0, i*Math.PI/3);
  cage.ring(.9, 0, .033, BRASS);
  cage.finish(sun, "Solar meridians");
  halo(sun, 0, 0, 0, 7.5, "#ff8a1d", .83);
  halo(sun, 0, 0, 0, 4.3, "#ffce56", .85);
  return sun;
}

const PLANETS = [
  {r:1.33, y:3.25, size:.22, phase:1.05, speed:.48, palette:["#b8431b", "#e1752c", "#ffb061", "#ffdf91"]},
  {r:1.84, y:4.24, size:.32, phase:-1.21, speed:.33, palette:["#114d93", "#1aafcf", "#a7c977", "#fffbdf"], pattern:"ocean"},
  {r:2.36, y:2.58, size:.32, phase:.42, speed:.26, palette:["#60195e", "#c75170", "#fa9979", "#ffc49c"], pattern:"bands"},
  {r:2.89, y:3.82, size:.44, phase:1.92, speed:.19, palette:["#aa4a24", "#ee9355", "#ffd492", "#fff0cc"], pattern:"bands", ringed:true},
  {r:3.5, y:3.04, size:.38, phase:-1.56, speed:.13, palette:["#174280", "#327ab5", "#69dce7", "#def5f4"], pattern:"bands"},
];

function planetaryArm(root, material, def, target) {
  const {r, y, size, phase, speed, palette, pattern, ringed}=def;
  const arm = assembly(material);
  arm.drum(y-.04, .29, .13, GOLD, METAL, .29, 20);
  arm.box(0, y-.035, r/2, .085, .082, r, BRASS, METAL);
  arm.rod(new T.Vector3(0, y-.29, 0), new T.Vector3(0, y-.04, r*.86), .028, BRASS);
  arm.rod(new T.Vector3(0, y-.15, r), new T.Vector3(0, y+.32, r), .043, GOLD);
  const carrier = arm.finish(root, "Carrier · "+target.id);
  const planet = globe(carrier, size, palette, pattern, material);
  planet.position.set(0, y+.24, r);
  planet.rotation.z = ringed ? .39 : -.2;
  if (ringed) {
    const band = assembly(material);
    for (const [a, b, c] of [[.55, .62, BRASS], [.64, .81, IVORY], [.83, .87, GOLD]]) {
      band.add(new T.RingGeometry(a, b, 64), c, METAL, 0, 0, 0, 0, -Math.PI/2);
    }
    band.finish(planet, "Planetary rings");
  }
  const bearing = Math.atan2(target.x, target.z);
  let angle = phase;
  return (dt, aligned, reduced) => {
    if (aligned) {
      const delta = bearing-angle;
      const shortest = Math.atan2(Math.sin(delta), Math.cos(delta));
      angle = reduced ? bearing : angle + shortest * (1-Math.exp(-3.6*dt));
    } else if (!reduced) {
      angle = (angle+dt*speed)%TAU;
      planet.rotation.y+=dt*.32;
    } else angle = phase;
    carrier.rotation.y = angle;
  };
}

export function makeOrrery(root, material, exhibits) {
  const machine = new T.Group();
  machine.name = "The meridian orrery";
  root.add(machine);
  const base = assembly(material);
  base.drum(.12, 2.21, .24, INK, STONE, 2.13);
  base.ring(2.12, .21, .062, GOLD);
  base.drum(.41, 2.03, .36, BRONZE, METAL, 1.77, 16);
  base.drum(.87, 1.71, .7, LAPIS, STONE, 1.71, 16);
  for (let i = 0;i<16;i++) {
    const a = i*TAU/16;
    base.spoke(a, 1.73, .86, .135, .76, .14, BRASS);
    base.add(new T.OctahedronGeometry(.122), "#68f9fc", LIGHT, ...polar(a+TAU/32, 1.7, .88).toArray());
  }
  base.ring(1.72, .55, .057, GOLD);
  base.ring(1.72, 1.16, .075, GOLD);
  base.drum(1.26, 1.77, .15, BRASS, METAL, 1.84);
  base.drum(1.88, .83, .53, BRASS, METAL, .36, 16);
  base.drum(3.44, .128, 3.2, BRASS);
  base.add(new T.OctahedronGeometry(.19), GOLD, METAL, 0, 5.15, 0);
  for (const {r, y} of PLANETS) base.ring(r, y-.065, .021, BRASS);
  base.finish(machine, "Bronze plinth and orbital tracks");

  const works = assembly(material);
  gear(works, 1.67, 1.44, 48);
  gear(works, 1.22, 1.62, 36);
  for (let i = 0;i<36;i++) works.spoke(i*TAU/36, 1.42, 1.52, .048, .028, .27, GOLD);
  const gears = works.finish(machine, "Drive gears");
  const sun = sunCore(machine, material);
  const arms = PLANETS.map((p, i)=>planetaryArm(machine, material, p, exhibits[i]));

  const inclinometer = assembly(material);
  for (const r of [2.11, 2.33]) inclinometer.ring(r, 0, .041, GOLD);
  for (let i = 0;i<72;i++) inclinometer.spoke(i*TAU/72, 2.22, 0, i%6 ? .021 : .06, .041, i%6 ? .105 : .31, GOLD);
  const hoop = inclinometer.finish(machine, "Graduated ecliptic");
  hoop.position.y = 3.58;
  hoop.rotation.set(.36, 0, .85, "YXZ");
  return {
    machine,
    update(dt, aligned, reduced) {
      for (const turn of arms) turn(dt, aligned, reduced);
      if (reduced) return;
      gears.rotation.y+=dt*(aligned ? .038 : .38);
      sun.rotation.y-=dt*.18;
      hoop.rotation.y-=dt*(aligned ? .013 : .092);
    },
  };
}

// A second clock runs in a vertical plane on the north edge of the rotunda.
export function makeEclipseDial(root, material) {
  const frame = new T.Group();
  frame.position.set(0, 8.05, 17.9);
  frame.rotation.x = -Math.PI/2;
  root.add(frame);
  const rim = assembly(material);
  rim.drum(0, 4.13, .36, INK, STONE);
  rim.drum(.21, 3.59, .12, LAPIS, STONE);
  for (const r of [2.92, 3.04, 3.99, 4.15]) rim.ring(r, .22, .063, GOLD);
  for (let i = 0;i<12;i++) {
    const a = TAU*i/12;
    rim.spoke(a, 4.34, .15, .11, .17, .59, GOLD);
    rim.add(new T.OctahedronGeometry(.16), IVORY, LIGHT, ...polar(a, 4.69, .14).toArray());
  }
  rim.finish(frame, "Twelve hours");
  const face = assembly(material);
  for (let i = 0;i<96;i++) {
    const a = TAU*i/96;
    face.spoke(a, 3.72, .33, .061, .07, i%8 ? .21 : .45, GOLD);
    if (i%8===0) face.add(new T.OctahedronGeometry(.136), GOLD, METAL, ...polar(a, 3.3, .34).toArray());
  }
  for (let i = 0;i<32;i++) face.spoke(i*TAU/32, 2.41, .36, .072, .052, i%2 ? .46 : .75, BRASS);
  face.ring(2.01, .36, .038, GOLD);
  face.drum(.38, 1.95, .13, "#ffb845", LIGHT);
  const wheel = face.finish(frame, "Rotating hour wheel");
  const moon = assembly(material);
  moon.drum(.54, 1.88, .14, "#101432", STONE);
  moon.ring(1.87, .6, .043, BRASS);
  const shutter = moon.finish(frame, "Eclipse shutter");
  // Keep the radial light parallel to the face to avoid slicing through the moon.
  const wash = new T.Mesh(new T.PlaneGeometry(7, 7), new T.MeshBasicMaterial({
    map:radialLight(), color:0xffbe54, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
  }));
  wash.rotation.x = -Math.PI/2;
  wash.position.set(-1.45, .73, -.1);
  frame.add(wash);
  let open = 0;
  return (dt, complete, reduced) => {
    if (!reduced) wheel.rotation.y+=dt*.059;
    open = reduced ? Number(complete) : T.MathUtils.damp(open, Number(complete), 1.1, dt);
    shutter.position.set(.49+open*2.5, 0, .17+open*1.1);
    shutter.scale.setScalar(1-.84*open);
    wash.material.opacity = .43+.47*open;
    wash.position.x = -1.45*(1-open);
    material.uniforms.daylight.value = open;
  };
}
