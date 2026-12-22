import * as T from "three";
import { createHumanExplorer } from "../human.js";

const bounds={minX:-4.18,maxX:4.18,minZ:-2.16,maxZ:7.69};
const solids=[
  {x:-1.014,z:1.117,radius:.75},
  {x:-4.031,z:2.343,radius:.54},
  {x:4.163,z:1.851,radius:.54},
  {x:3.79,z:7.15,radius:.47},
  {x:-3.79,z:7.15,radius:.47},
];
// Insets include the explorer's boots, so contact doesn't let the camera
// push them through table corners, the two benches, or the workshop.
export function clearFloor(_p,x,z) {
  if (x < -1.99 && z < 1.31) return false;
  if (x > -.33 && x < 3.11 && z < .22) return false;
  if (Math.abs(x)>1.51 && z>7.02) return false;
  return true;
}
const floor=(x,z)=>Math.hypot(x/2.97,(z-.65)/2.36)<1?.076:0;
const box=(x,y,z,w,h,d)=>new T.Box3(new T.Vector3(x,y,z),new T.Vector3(w,h,d));
const walls=box(-4.51,.51,-2.5,4.51,4.79,8.13);
const furniture=[
  box(-4.72,0,-3.31,-2.23,3.73,.91),
  box(-1.98,0,.34,-.07,2.86,1.95),
  box(.01,0,-2,2.87,2.71,-.11),
  box(2,0,-3.36,4.7,4.79,-2.42),
  box(-4.72,0,1.68,-3.4,1.88,3.02),
  box(3.49,0,1.19,4.72,1.88,2.52)
];

const blockers=[walls,...furniture];

export function createRoomWalk(){
  const explorer=createHumanExplorer({walkSpeed:3.85,sprintSpeed:5.65,canStep:clearFloor});
  const camera=new T.PerspectiveCamera(59,1,.06,55);
  const ray=new T.Ray(), hit=new T.Vector3();
  const shadow=new T.Mesh(new T.CircleGeometry(.477,24),new T.MeshBasicMaterial({
    color:"#140d2a",transparent:true,opacity:.38,depthWrite:false
  }));
  shadow.rotation.x=-Math.PI/2;
  let yaw=0, pitch=.258, distance=4.1;

  function pose(dt,aspect){
    const p=explorer.position;
    const fov=T.MathUtils.clamp(2*Math.atan(.66/aspect)*180/Math.PI,59,84);
    if(camera.aspect!==aspect || camera.fov!==fov){
      camera.aspect=aspect;
      camera.fov=fov;
      camera.updateProjectionMatrix();
    }
    // Shorten the camera arm immediately at walls. Ease back out when clear.
    ray.origin.set(p.x,p.y+1.52,p.z);
    ray.direction.setFromSphericalCoords(1,Math.PI/2-pitch,yaw);
    let reach=4.35;
    for(const b of blockers){
      if(ray.intersectBox(b,hit)) reach=Math.min(reach,ray.origin.distanceTo(hit)-.094);
    }
    reach=Math.max(.09,reach);
    distance=Math.min(reach,T.MathUtils.damp(distance,reach,7,dt));
    ray.at(distance,camera.position);
    camera.lookAt(ray.origin);
    camera.updateMatrixWorld();
    explorer.group.visible=distance>1.12;
    shadow.position.set(p.x,floor(p.x,p.z)+.018,p.z);
  }
  function reset(){
    explorer.spawn(.18,0,4.24,Math.PI);
    pitch=.258;
    yaw=0;
    distance=4.1;
    pose(0,1);
  }
  function look(dx,dy){
    yaw-=dx*.006;
    pitch=T.MathUtils.clamp(pitch-dy*.0045,-.37,1.09);
  }
  function step(dt,input,aspect){
    yaw+=(Number(!!input.turnLeft)-Number(!!input.turnRight))*dt*1.93;
    explorer.update(dt,input,yaw-Math.PI,floor,solids,bounds);
    pose(dt,aspect);
  }
  function distanceTo(index){
    const {x,z}=explorer.position;
    if(index===0) return Math.hypot(x+1.014,z-1.117);
    // Use the front edge of the desk for interaction, not the toy's pivot
    // behind it. The resident stands right beside the corner of this table.
    if(index===1) return Math.hypot(x-1.38,z+.26);
    return Math.hypot(x,z-8.49);
  }
  function inReach(index){
    return index>=0 && distanceTo(index)<(index===2?2.35:3.5);
  }
  function nearest(){
    if(inReach(2))return 2;
    const i=distanceTo(0)<distanceTo(1)?0:1;
    return inReach(i)?i:-1;
  }
  return {explorer,camera,shadow,reset,look,step,inReach,nearest};
}
