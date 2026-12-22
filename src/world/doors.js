import * as THREE from "three";

// Distances from each area origin along its approach road, in world units.
// Thresholds sit just outside the kart's collision radius at the foot of the steps.
// The post building itself is recessed three units behind its area origin.
const entrances = {
  isle:   { open: 30, threshold: 16, width: 3.6, seconds: .88 },
  market: { open: 21, threshold: 11, width: 3.1, seconds: .55 },
  stones: { open: 12.8, threshold: 5.5, width: 2.25, seconds: .52 },
};

// The approach direction points into the building. Keep the same landing
// position on exit, but face out along the road, including diagonal porches.
export function exitPose(area, distance, threshold = entrances[area.id]?.threshold) {
  const {x, z} = area.direction;
  return {
    x: area.x - distance * x,
    z: area.z - distance * z,
    heading: Math.atan2(-x, -z),
    // Standalone rooms may have no exterior doorway to avoid.
    clearance: threshold == null ? undefined : distance - threshold + 1.5,
  };
}

export function doorMotion(move, seconds) {
  let progress = 0;
  return (opening, dt, reduced, minimum = 0) => {
    const next = reduced ? Number(opening) : opening
      ? Math.max(minimum, Math.min(1, progress + dt / seconds))
      : Math.max(0, progress - dt / seconds);
    if (progress === next) return;
    progress = next;
    move(progress * progress * (3 - 2 * progress));
  };
}

export function createEntrance(area, move, settings = entrances[area.id]) {
  const {open, threshold, width, seconds} = settings;
  const animate = doorMotion(move, seconds);
  const {x, z} = area.direction;
  let opening = false, armed = false;
  return (position, dt, reduced) => {
    const dx = position.x - area.x, dz = position.z - area.z;
    const front = -dx*x - dz*z;
    const side = Math.abs(dx*z - dz*x);
    const low = Math.abs(position.y - area.y) < 7;
    const margin = opening ? 2 : 0;
    opening = low && front > threshold - 3 && front < open + margin && side < width * 2.5 + margin;
    // A boosted kart should still see fully open doors before reaching the steps.
    const minimum = THREE.MathUtils.clamp((open - front) / (open - threshold - 1), 0, 1);
    animate(opening, dt, reduced, minimum);

    // Only an approach from the road can enter. Driving past the facade, spawning
    // inside the trigger, flying overhead or backing out cannot retrigger it.
    if (!opening) armed = false;
    else if (front > threshold + .6) armed = true;
    if (front > threshold) return false;
    const enter = armed && side <= width;
    armed = false;
    return enter;
  };
}

// The temple export batches by material. Separate only the two leaves and
// their gold inlays, keeping the same vertex buffers, normals and materials.
export function templeDoors(model) {
  const hinges = [-1, 1].map(side => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.55, 0, 5.8);
    model.add(pivot);
    return pivot;
  });
  for (const name of ["Temple_Bronze_Wood", "Temple_Gold_Trim"]) {
    const mesh = model.getObjectByName(name);
    if (!mesh) continue;
    const geometry = mesh.geometry; // flattened before rigging
    const p = geometry.attributes.position;
    const fixed = [], panels = [[], []];
    const onDoor = i => Math.abs(p.getX(i)) >= .74 && Math.abs(p.getX(i)) <= 1.66 &&
      p.getZ(i) >= 4.42 && p.getZ(i) <= 5.89 && p.getY(i) > 2.18 && p.getY(i) < 6.87;
    for (let i = 0; i < p.count; i += 3) {
      const part = onDoor(i) && onDoor(i+1) && onDoor(i+2) ? panels[Number(p.getX(i)>0)] : fixed;
      part.push(i, i+1, i+2);
    }
    geometry.setIndex(fixed);
    panels.forEach((indices, i) => {
      const leaf = mesh.clone();
      leaf.geometry = new THREE.BufferGeometry();
      for (const [key, attr] of Object.entries(geometry.attributes)) leaf.geometry.setAttribute(key, attr);
      leaf.geometry.setIndex(indices);
      leaf.position.sub(hinges[i].position);
      hinges[i].add(leaf);
    });
  }
  // Cover the seam between the two inset panels with a moving brass stile.
  const trim = model.getObjectByName("Temple_Gold_Trim");
  if (trim) {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(.18,4.65,.165), trim.material);
    stile.rotation.y = THREE.MathUtils.degToRad(62);
    stile.position.set(1.55,4.525,0).applyAxisAngle(new THREE.Vector3(0,1,0),stile.rotation.y);
    hinges[0].add(stile);
  }
  const move = amount => {
    // The original panels are modelled 62 degrees inward.
    const angle = THREE.MathUtils.degToRad(62 - 87 * amount);
    hinges[0].rotation.y = -angle;
    hinges[1].rotation.y = angle;
  };
  move(0);
  return move;
}

export function arcadeDoors(model) {
  const sliders = [];
  model.traverse(node => {
    if (/^(Glass_door_|Door_handle_|Door_center_mullion)/.test(node.name)) {
      sliders.push({node, x: node.position.x, side: node.position.x < 0 ? -1 : 1});
    }
  });
  return amount => {
    for (const {node, x, side} of sliders) {
      // Only the portion of the pane outside the wall pocket remains visible.
      if (node.name.startsWith("Glass_door_")) {
        node.scale.x = 1 - amount;
        node.visible = amount < 1;
        node.position.x = x + side * .625 * amount;
      } else node.position.x = x + side * 1.18 * amount;
    }
  };
}
