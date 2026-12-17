import * as T from "three";
import { makeRotunda } from "./observatory/rotunda.js";
import { makeOrrery, makeEclipseDial } from "./observatory/instruments.js";
import { GOLD, BRASS, LIGHT, METAL, STONE, makeSurface, assembly, polar, halo } from "./observatory/surfaces.js";

// Each line drawing is a clue to its exhibit (bolt, ticker, D-pad, robot, route).
const FIGURES = {
  power: [[.5, 1], [-.68, .03], [.06, .03], [-.52, -1], [.76, .21], [.07, .21], [.5, 1]],
  stocks: [[-1, -.6], [-.57, .04], [-.16, -.29], [.28, .35], [.57, .13], [1, .84]],
  pokemon: [[-.31, .89], [.31, .89], [.31, .31], [.91, .31], [.91, -.31], [.31, -.31], [.31, -.89], [-.31, -.89], [-.31, -.31], [-.91, -.31], [-.91, .31], [-.31, .31], [-.31, .89]],
  robots: [[0, .99], [0, .53], [-.8, .53], [-.8, -.55], [.8, -.55], [.8, .53], [0, .53]],
  bellman: [[-.95, -.45], [-.36, -.45], [-.36, .44], [.27, .44], [.27, -.13], [.92, -.13], [.92, .76]],
};

function makeChart(root, material, exhibit) {
  const {id, x, z, color}=exhibit;
  const angle = Math.atan2(x, z), r = Math.hypot(x, z);
  const center = polar(angle, r+.48, 5.62);
  const group = new T.Group();
  group.position.copy(center);
  root.add(group);
  const frame = assembly(material);
  frame.add(new T.CircleGeometry(1.34, 48), "#101d3a", STONE, 0, 0, .06);
  frame.add(new T.TorusGeometry(1.38, .038, 6, 64), GOLD, METAL, 0, 0, 0);
  frame.add(new T.TorusGeometry(1.24, .016, 5, 48), BRASS, METAL, 0, 0, 0);
  for (let k = 0;k<4;k++) {
    const a = k*Math.PI/2;
    frame.add(new T.OctahedronGeometry(.102), GOLD, METAL, Math.cos(a)*1.39, Math.sin(a)*1.39, 0);
  }
  const seal = frame.finish(group, "Celestial seal · "+id);
  const shape = assembly(material);
  const nodes = FIGURES[id].map(([x, y])=>new T.Vector3(x, y, 0));
  for (let i = 1;i<nodes.length;i++) shape.rod(nodes[i-1], nodes[i], .019, color, LIGHT, 6);
  if (id==="robots") nodes.push(new T.Vector3(-.32, 0, 0), new T.Vector3(.32, 0, 0));
  for (const node of nodes) shape.add(new T.OctahedronGeometry(.077), "#fff2c3", LIGHT, ...node.toArray());
  const figure = shape.finish(group, "Star pattern · "+id);
  // Uncharted constellations show individual stars. Charting joins the dots.
  const stars = assembly(material);
  for (const node of nodes) stars.add(new T.OctahedronGeometry(.086), "#ffe6ac", LIGHT, ...node.toArray());
  const dots = stars.finish(group, "Uncharted stars · "+id);
  const light = halo(group, 0, 0, -.12, 4.6, color, .25);
  group.scale.setScalar(.79);

  const route = assembly(material);
  for (let d = 3.02;d<r-2.18;d+=.42) {
    route.spoke(angle, d, .052, .075, .03, .28, color, LIGHT);
  }
  route.add(new T.TorusGeometry(1.96, .035, 6, 64), color, LIGHT, x, .075, z, 0, Math.PI/2);
  const trail = route.finish(root, "Light path · "+id);
  const up = new T.Vector3(0, 1, 0);
  const flip = new T.Quaternion().setFromAxisAngle(up, Math.PI);
  return {
    aim(camera) {
      group.quaternion.copy(camera.quaternion).multiply(flip);
    },
    update(time, seen, aligned) {
      const lit = seen || aligned;
      dots.visible = !lit;
      seal.visible = lit;
      trail.visible = lit;
      light.visible = lit;
      light.material.opacity = seen ? .41 : .22;
      figure.scale.setScalar(seen ? 1+.035*Math.sin(time*2.5) : .78);
      figure.visible = lit;
      group.position.y = center.y+.085*Math.sin(time+angle);
    },
  };
}

export function makeAtlas(exhibits) {
  const seen = new Set();
  let aligned = false;
  return {
    seen,
    get aligned(){ return aligned; },
    get complete(){ return seen.size===exhibits.length; },
    toggle(){ aligned = !aligned; },
    visit(id){
      if (!exhibits.some(entry=>entry.id===id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    },
  };
}

// Test the camera-to-shoulder segment, not an infinite ray behind the player.
// Cut away an assembly only when it would actually cover the character.
export function obstructs(camera, target, x, z, radius, height) {
  const dx = camera.x-target.x, dz = camera.z-target.z;
  const t = T.MathUtils.clamp(((x-target.x)*dx+(z-target.z)*dz)/Math.max(.0001, dx*dx+dz*dz), 0, 1);
  if (t<=0 || target.y+1.3+(camera.y-target.y-1.3)*t>height) return false;
  return (target.x+dx*t-x)**2 + (target.z+dz*t-z)**2 < radius*radius;
}

export function buildObservatory(root, exhibits) {
  const material = makeSurface();
  const sky = makeRotunda(root, material, exhibits);
  const metal = makeSurface();
  metal.defines = {INSTRUMENT:1};
  metal.uniforms.clock = material.uniforms.clock;
  metal.uniforms.daylight = material.uniforms.daylight;
  const orrery = makeOrrery(root, metal, exhibits);
  const dial = makeEclipseDial(root, material);
  const charts = exhibits.map(def=>makeChart(root, material, def));
  const atlas = makeAtlas(exhibits);
  let time = 0;
  const solarGlows = orrery.machine.getObjectsByProperty("isSprite", true);
  return {
    atlas,
    machine:orrery.machine,
    cutaway:false,
    aim(camera, player, wideShot) {
      this.cutaway = !wideShot && obstructs(camera.position, player, 0, 0, 2.55, 5.6);
      metal.uniforms.cutaway.value = Number(this.cutaway);
      metal.uniforms.viewer.value.copy(player).y+=1.28;
      for (const glow of solarGlows) glow.visible = !this.cutaway;
      for (const chart of charts) chart.aim(camera);
    },
    update(dt, reduced) {
      if (!reduced) time+=dt;
      material.uniforms.clock.value = time;
      sky(time);
      orrery.update(dt, atlas.aligned, reduced);
      dial(dt, atlas.complete, reduced);
      charts.forEach((chart, i)=>chart.update(time, atlas.seen.has(exhibits[i].id), atlas.aligned));
    },
  };
}
