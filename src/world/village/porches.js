import * as T from "three";
import { assembly } from "../observatory/surfaces.js";
import { createEntrance, exitPose } from "../doors.js";

// Each front faces local +Z, even when its road is diagonal. The landing
// rests on the terrain at the door, rather than the buried center of the house.
export function porch(building, mat, terrain, {id, radius, depth, yaw = 0, color, rise = 0}) {
  const angle = building.rotation.y + yaw;
  const scale = building.scale.x;
  const {x,y,z} = building.position;
  const u = Math.sin(angle), v = Math.cos(angle);
  const at = distance => ({x:x+distance*u, z:z+distance*v});
  const base = at(depth*scale);
  const landing = Math.max(rise, (terrain.heightAt(base.x,base.z)-y)/scale+.04);
  const root = new T.Group();
  root.rotation.y = yaw;
  root.position.set(depth*Math.sin(yaw),landing,depth*Math.cos(yaw));
  building.add(root);

  const wood="#6e3930", brass="#ffbe53", milk="#fff2ba";
  const trim=assembly(mat);
  trim.box(0,1.38,0,1.67,2.9,.25,wood);
  trim.box(0,1.37,.14,1.38,2.73,.06,"#342243");
  for (const s of [-1,1]) {
    trim.box(.76*s,1.37,.18,.14,2.8,.18,wood);
    trim.box(.66*s,1.37,.185,.043,2.71,.05,brass,2);
    trim.box(.76*s,.28,.18,.18,.35,.23,brass);
  }
  trim.box(0,2.82,.17,1.88,.19,.36,wood);
  trim.box(0,2.82,.365,.62,.105,.043,milk,2);
  trim.box(0,.025,.32,1.92,.18,.95,wood);
  trim.box(0,-.36,.64,2.09,.6,1.13,"#836051");
  if(rise) for(let i=0;i<3;i++) trim.box(0,-.4-i*.26,1.26+i*.42,2.1,.4,.52,"#9690a7");
  // A pair of eyes peeks out from inside.
  for(const s of [-1,1]) trim.box(s*.17,1.54,.183,.11,.21,.03,"#8efff7",2);
  trim.finish(root,"Porch").castShadow=true;

  const door=assembly(mat);
  door.box(.69,1.38,0,1.38,2.68,.12,color);
  door.box(.69,1.9,.073,.96,.97,.07,wood);
  door.box(.69,1.9,.12,.81,.83,.03,"#ffd781",2);
  door.box(.69,1.9,.15,.065,.83,.051,wood);
  door.box(.69,1.9,.15,.82,.065,.052,wood);
  door.box(.69,.71,.07,.97,.56,.04,color);
  door.add(new T.IcosahedronGeometry(.107),brass,1,1.14,1.17,.14);
  const leaf=door.finish(root,"Front door");
  leaf.position.set(-.69,0,.3);
  leaf.castShadow=true;

  const threshold=radius+2;
  const area={id,x,y:y+landing*scale,z,direction:{x:-u,z:-v}};
  const approach=createEntrance(area,amount=>{ leaf.rotation.y=-amount*1.58; },
    {open:threshold+7, threshold, width:1.9*scale, seconds:.5});
  return {
    id, approach, at, threshold, heading: Math.atan2(-u,-v),
    near(p) {
      const dx=p.x-x,dz=p.z-z,front=dx*u+dz*v;
      return front>threshold-2 && front<threshold+6 && Math.abs(dx*v-dz*u)<2.72 &&
        Math.abs(p.y-area.y)<7;
    },
    returnPose:exitPose(area,threshold+2.7,threshold),
  };
}
