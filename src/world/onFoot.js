import { createHumanExplorer } from "./human.js";
import { WORLD_SIZE } from "./layout.js";

const edge = WORLD_SIZE / 2 - 2;
const bounds = {minX:-edge, maxX:edge, minZ:-edge, maxZ:edge};

// Both foot and vehicle travel have the same world position interface. Leave
// the kart where the player parked it while they explore, including indoors.
export function createOnFoot({vehicle, terrain, groundHeight, colliders, spawn}) {
  const dry = (x,z) => groundHeight(x,z) >= terrain.waterAt(x,z) - .43;
  const valid = (pos,x,z) => {
    const floor=groundHeight(x,z);
    const step=Math.hypot(x-pos.x,z-pos.z);
    return floor >= terrain.waterAt(x,z) - .43 && floor <= pos.y + Math.max(.09,step*1.28);
  };
  const human=createHumanExplorer({walkSpeed:5.6,sprintSpeed:10.8,canStep:valid});
  const parked={x:0,z:0,radius:vehicle.radius};
  const obstacles=[parked, ...colliders];
  const group=human.group;
  let walking=true;

  function stepTo(x,z,heading) {
    human.spawn(x,groundHeight(x,z),z,heading);
    walking=group.visible=true;
  }
  function free(x,z,radius){
    if(Math.max(Math.abs(x),Math.abs(z))>edge || !dry(x,z))return false;
    return !colliders.some(c=>(x-c.x)**2+(z-c.z)**2 < (radius+c.radius)**2);
  }
  function beside(origin,heading,distance,radius){
    for(const turn of [-.5,.5,1,0,-.75,.75,-.25,.25]){
      const a=heading+turn*Math.PI;
      const x=origin.x+distance*Math.sin(a),z=origin.z+distance*Math.cos(a);
      if(free(x,z,radius) && Math.abs(groundHeight(x,z)-groundHeight(origin.x,origin.z))<1.2) return {x,z};
    }
  }
  function park(x,z,heading){
    parked.x=x;
    parked.z=z;
    vehicle.park(x,z,heading);
  }
  function walkFrom({x,z,heading},bringKart=false){
    if(bringKart){
      const spot=beside({x,z},heading,3.35,vehicle.radius);
      if(spot) park(spot.x,spot.z,heading);
    }
    // When returning from a room, the original parking spot may be in
    // front of the door. Avoid materializing inside the kart.
    if(Math.hypot(x-parked.x,z-parked.z)<vehicle.radius+.6){
      const spot=beside(parked,heading,2.65,.62);
      if(spot) ({x,z}=spot);
    }
    stepTo(x,z,heading);
  }
  function nearKart(){
    return human.position.distanceTo(vehicle.position)<5.3;
  }
  function toggle(){
    if(vehicle.ride.id!=="car") return false;
    if(walking){
      if(!nearKart())return false;
      group.visible=walking=false;
    }else{
      const {position:p,heading}=vehicle;
      if(!vehicle.state.grounded || !dry(p.x,p.z))return false;
      const spot=beside(p,heading,2.65,.62);
      if(!spot)return false;
      park(p.x,p.z,heading);
      stepTo(spot.x,spot.z,heading);
    }
    return true;
  }
  function returnToKart(){
    const spot=beside(parked,vehicle.heading,2.65,.62);
    if(spot)stepTo(spot.x,spot.z,vehicle.heading);
    else walkFrom(spawn,true);
  }
  function boardForFlight(){
    if(!walking)return;
    const {x,z}=human.position;
    vehicle.teleport(x,z,human.heading);
    walking=group.visible=false;
  }
  function update(dt,input,heading){
    human.update(dt,input,heading,groundHeight,obstacles,bounds);
  }
  walkFrom(spawn,true);
  return {
    group, nearKart, toggle, returnToKart, boardForFlight, update, walkFrom,
    get walking(){return walking;},
    get actor(){return walking?human:vehicle;}
  };
}
