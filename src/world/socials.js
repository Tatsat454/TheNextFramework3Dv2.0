// Left to right across Sam's mail hall. Both the signs and the postcards use these routes.
export const SOCIALS = [
  { id:"linkedin", name:"LinkedIn", label:"LinkedIn", url:"https://www.linkedin.com/in/tatsat-upadhyay", address:"Tatsat Upadhyay", color:"#126ec3", action:"Connect on LinkedIn" },
  { id:"github", name:"GitHub", label:"GitHub", url:"https://github.com/Tatsat454", address:"@Tatsat454", color:"#383451", action:"Explore my code" },
  { id:"email", name:"Write to Tatsat", label:"Email", url:"mailto:tat.upadhyay@gmail.com", address:"tat.upadhyay@gmail.com", color:"#d44238" },
  { id:"instagram", name:"Instagram", label:"Instagram", url:"https://www.instagram.com/pplcallmetat/", address:"@pplcallmetat", color:"#d33a78", action:"Visit Instagram" },
  { id:"blog", name:"The Next Framework", label:"Blog", url:"https://thenextframework.blog/", address:"thenextframework.blog", color:"#087974", action:"Read the blog" },
];

export const stations = SOCIALS.map((route,i) => ({
  route, x:(i-2)*2.65, z:-2.4 + .39*(i-2)**2, yaw:(2-i)*.19
}));

export function walk(p, dx, dz) {
  p.x += dx;
  p.z += dz;
  const scale = Math.max(1, Math.hypot(p.x,p.z)/8.65);
  p.x /= scale;
  p.z /= scale;
  for (const m of stations) {
    // Leave space to see Sam's face and the address plates from the front.
    // Preserve a walkable aisle between each pair of boxes.
    const x=p.x-m.x, z=p.z-m.z;
    const clearance=m.route.id==="email"?3.25:2.45;
    const d=Math.hypot(x/1.12,z/clearance);
    if (d < 1) {
      p.x=m.x+(d ? x/d : 0);
      p.z=m.z+(d ? z/d : clearance);
    }
  }
}

// Dragging right looks right and dragging down looks down, matching followCamera.js.
export function turn(from, dx, dy) {
  return {
    yaw:from.yaw-dx*.005,
    pitch:Math.max(-1.12,Math.min(1.32,from.pitch-dy*.004))
  };
}
