// In the arrival view +X is to the player's left and +Z points toward the railway.
export const CABINETS = [
  {id:"astro", label:"ASTRO BLASTER", action:"Fire", color:"#39ecff", x:5.16, z:1.16},
  {id:"brick", label:"BRICK SMASH", action:"Launch", color:"#ffbe42", x:1.73, z:2.1},
  {id:"racer", label:"TURBO DRIFT", action:"Boost", color:"#ff416e", x:-1.73, z:2.1},
  {id:"hopper", label:"PIXEL HOPPER", action:"Jump", color:"#b58bff", x:-5.16, z:1.16},
].map((def) => ({...def, yaw: Math.PI + Math.atan2(def.x, 11)}));

export const BOUNDS = {minX:-10.45, maxX:10.45, minZ:-11.6, maxZ:5.8};
export const EXIT = {id:"exit", color:"#51ffba"};
export const nearExit = ({x,z}) => Math.abs(x)<2.23 && z<-10.22;
// Preserve the outer cabinet edges on narrow portrait displays.
export const arcadeFov = aspect => Math.min(108, Math.max(53, Math.atan(.565/aspect)*360/Math.PI));
export const SPAWN = {x:0, z:-5.45};
export const localPoint = ({x,z,yaw}, across, forward) => ({
  x:x + Math.cos(yaw)*across + Math.sin(yaw)*forward,
  z:z - Math.sin(yaw)*across + Math.cos(yaw)*forward,
});

// Rounded footprints follow the rotated bodies, including the projecting control decks.
export const COLLIDERS = CABINETS.flatMap(def => [-.78,0,.78].flatMap(x =>
  [-.36,.47].map(z => ({...localPoint(def,x,z), radius:.67}))
));

export function cabinetAt(point) {
  let selected = null, shortest = 2.55;
  for (const def of CABINETS) {
    const dx = point.x - def.x, dz = point.z - def.z;
    const forward = dx*Math.sin(def.yaw) + dz*Math.cos(def.yaw);
    if (forward < .62) continue;
    const distance = Math.hypot(dx - 1.7*Math.sin(def.yaw), dz - 1.7*Math.cos(def.yaw));
    if (distance < shortest) {
      selected = def;
      shortest = distance;
    }
  }
  return selected;
}

// Hide an intervening machine when orbiting from the window side of the aisle.
export function obscuresPlayer(def, camera, player) {
  const vx = player.x-camera.x, vz = player.z-camera.z;
  const t = ((def.x-camera.x)*vx + (def.z-camera.z)*vz) / Math.max(.001, vx*vx+vz*vz);
  if (t >= 1 || t < -.3) return false;
  const u = Math.max(0,t);
  if (camera.y + (player.y+1.1-camera.y)*u > 4.75) return false;
  return Math.hypot(camera.x+vx*u-def.x, camera.z+vz*u-def.z) < 1.86;
}
