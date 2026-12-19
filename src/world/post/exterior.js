import * as T from "three";
import { gold, cream, navy, paint, kit, textSign } from "./art.js";
import { halo, TAU } from "../observatory/surfaces.js";

export function createPostExterior(area,heightAt,colliders) {
  const group=new T.Group();
  const {x,z}=area.direction;
  group.rotation.y=Math.atan2(-x,-z);
  group.position.set(area.x+3*x,area.y+.14,area.z+3*z);
  colliders.push({x:group.position.x,z:group.position.z,radius:6.25});
  const a=kit(paint());
  a.drum(.16,6.62,.45,navy,0);
  a.drum(2.78,6,5.2,"#fbc385",0,6,32);
  for(const y of [.46,.76,5.23,5.58]) a.drum(y,6.23,.2,gold);
  a.oval(0,5.55,0,6.34,3.71,6.34,"#235582");
  for(let i=0;i<16;i++){
    const yaw=i*TAU/16, u=Math.sin(yaw), w=Math.cos(yaw);
    a.add(new T.CylinderGeometry(.2,.24,4.65,10),navy,0,6*u,2.96,6*w);
    if(i>1 && i<15){
      a.box(6*u,2.9,6*w,1.53,2.82,.18,navy,0,yaw);
      for(const s of [-1,1]) a.box(6.12*u+s*.33*w,2.9,6.12*w-s*.33*u,.52,2.48,.09,"#ffce77",2,yaw);
    }
    for(let j=0;j<7;j++){
      const p=k=>new T.Vector3(u*6.37*Math.cos(k*.22),5.54+3.72*Math.sin(k*.22),w*6.37*Math.cos(k*.22));
      a.rod(p(j),p(j+1),.058,gold);
    }
  }
  a.drum(9.22,.73,.3,gold);
  a.star(0,10.23,0,1.36,"#ffdd73");
  a.round(0,2.5,5.81,4.22,5.08,1.15,.49,navy);
  for(const s of [-1,1]){
    a.round(s*.887,2.18,6.42,1.69,4.03,.233,.1,"#b73e39");
    a.box(s*.872,2.87,6.556,1.31,1.88,.109,"#ffd78c",2);
    a.oval(s*.24,1.57,6.64,.129,.129,.134,gold,1);
    a.oval(s*2.54,3,5.91,.33,.55,.33,"#ffda8a",2);
    halo(group,s*2.54,3,6.22,3.7,"#ffb34c",.85);
  }
  a.round(0,5.19,6.136,8.22,1.34,.602,.26,gold,1);
  a.round(0,5.19,6.29,8.03,1.16,.453,.16,navy);
  textSign(group,"Celestial Post Office",0,5.19,6.53,7.47,.97);
  a.envelope(0,6.98,5.97,2.08);
  for(const s of [-1,1]) for(let i=0;i<3;i++) a.oval(s*(1.47-i*.099),7.44-i*.341,5.95,.84-i*.15,.18,.23,cream,0,s*.32);
  a.finish(group,"Celestial Post Office").castShadow=true;
  return {group};
}
