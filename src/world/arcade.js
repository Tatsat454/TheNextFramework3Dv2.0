import { neonPassage } from "./arcade/graphics.js";
import { arcadeDoors, exitPose } from "./doors.js";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createGlows } from "./props.js";
import { createHumanExplorer } from "./human.js";
import { bestScore, createArcadeGameOverlay } from "./minigames.js";
import { createEmissiveMaterial, createSolidMaterial, createStylizedMaterial } from "./shading.js";

import { createArcadeHall } from "./arcade/hall.js";
import { CABINETS, SPAWN, COLLIDERS, BOUNDS, EXIT, nearExit, cabinetAt } from "./arcade/layout.js";

export async function loadArcadeTemplate() {
  const gltf = await new GLTFLoader().loadAsync("/PS5_Arcade_Building.glb");
  return { exterior:gltf.scene };
}

function createGoldMaterial() {
  return createStylizedMaterial({
    uniforms: {
      uColor: { value: new THREE.Color("#e8ad3a") },
    },
    fragmentPars: "uniform vec3 uColor;",
    fragmentMain: /* glsl */ `
      vec3 lightDir = uIndoor > 0.5 ? normalize(vec3(0.0, 10.0, vWorldPosition.z) - vWorldPosition) : uSunDirection;
      vec3 viewDir = normalize(cameraPosition - vWorldPosition);
      vec3 halfVec = normalize(lightDir + viewDir);
      float spec = pow(max(dot(normal, halfVec), 0.0), 24.0) * 0.45;
      outColor = stylize(uColor, normal, vWorldPosition, 0.0, shadowMask) + vec3(1.0, 0.85, 0.45) * spec + uColor * uNight * 0.18;
    `,
  });
}

export function createMarketArcade(area, _heightAt, colliders, assets, onStateChange) {
  const exteriorGroup = new THREE.Group();
  const dungeonGroup = new THREE.Group();
  dungeonGroup.visible = false;

  // New PS5 arcade is ~10.4×7.6 footprint (vs old ~22×19). Scale up so it fills the plaza
  // without towering over the island skyline.
  const EXT_SCALE = 1.85;
  // Lift the pavilion above the Market Row plaza pad so cream podium vs peach tiles don't flicker.
  const EXT_LIFT = 0.2;
  // Facade / doors are authored facing +Z — aim that axis back down the approach road.
  const yaw = Math.atan2(-area.direction.x, -area.direction.z);
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const arcadeMaterials = {
    Arcade_Marble_Cream: createSolidMaterial("#fffbf5"),
    Arcade_Marble_Dark: createSolidMaterial("#f1d8a6"),
    Arcade_Floor_Cream: createSolidMaterial("#ede1cb"),
    Arcade_Royal_Slate: createSolidMaterial("#2b2850"),
    Arcade_Slate_Dark: createSolidMaterial("#242045"),
    Arcade_Coral_Rose: createSolidMaterial("#ff5b4a"),
    Arcade_Gold_Trim: createGoldMaterial(),
    Arcade_Bronze_Wood: createSolidMaterial("#dcb07a"),
    Arcade_Chrome: createSolidMaterial("#e8ecf8"),
    Arcade_Torch_Flames: createEmissiveMaterial("#ffae38"),
    Arcade_Glass: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    Arcade_Glow_Cyan: createEmissiveMaterial("#4fc3f7"),
    Arcade_Glow_Gold: createEmissiveMaterial("#ffd23f"),
    Arcade_Glow_Pink: createEmissiveMaterial("#ff6b9d"),
    Arcade_Glow_Green: createEmissiveMaterial("#a9d66b"),
    Arcade_Glow_White: createEmissiveMaterial("#fff1dc"),
    Arcade_Cab_Cyan: createSolidMaterial("#4fc3f7"),
    Arcade_Cab_Navy: createSolidMaterial("#2b2850"),
    Arcade_Cab_Amber: createSolidMaterial("#ffd23f"),
    Arcade_Cab_Crimson: createSolidMaterial("#ff5b4a"),
    Arcade_Cab_Magenta: createSolidMaterial("#ff6b9d"),
    Arcade_Cab_Violet: createSolidMaterial("#7c6cf0"),
    Arcade_Cab_Emerald: createSolidMaterial("#a9d66b"),
    Arcade_Cab_Teal: createSolidMaterial("#3ad1c4"),
    Arcade_Cab_Blue: createSolidMaterial("#4fc3f7"),
    Arcade_Cab_Orange: createSolidMaterial("#ff7a32"),
    Arcade_Cab_Black: createSolidMaterial("#2b2850"),
    Arcade_Carpet: createSolidMaterial("#f5ece0"),
    Arcade_Screen: createEmissiveMaterial("#141228"),
    Arcade_PS5_White: createSolidMaterial("#fffbf5"),
    Arcade_Copper: createSolidMaterial("#d87040"),
    Arcade_Coolant_Cyan: createEmissiveMaterial("#4fc3f7"),
    Arcade_Coolant_Pink: createEmissiveMaterial("#ff6b9d"),
  };

  // PS5_Arcade_Building.glb uses friendly material names; map them into the island palette.
  const exteriorMaterialAliases = {
    "Ice blue signage": "Arcade_Glow_Cyan",
    "Graphite base": "Arcade_Slate_Dark",
    "Ion blue neon": "Arcade_Glow_Cyan",
    "Arcade magenta": "Arcade_Glow_Pink",
    "Token gold": "Arcade_Gold_Trim",
    "Cool white facet": "Arcade_Chrome",
    "Midnight chassis": "Arcade_Royal_Slate",
    "Vent metal": "Arcade_Chrome",
    "Ceramic white": "Arcade_PS5_White",
    "Smoked blue glazing": "Arcade_Glass",
  };

  const resolveMaterial = (meshName, matName) => {
    const cleanMesh = (meshName || "").replace(/\.\d+$/, "");
    const cleanMat = (matName || "").replace(/\.\d+$/, "");
    const aliased = exteriorMaterialAliases[cleanMat] || exteriorMaterialAliases[cleanMesh];
    return (
      arcadeMaterials[aliased] ||
      arcadeMaterials[cleanMat] ||
      arcadeMaterials[cleanMesh] ||
      arcadeMaterials.Arcade_Marble_Cream
    );
  };

  // Keep floor bases behind near-coplanar neon/medallion overlays so they don't flicker while moving.
  const biasDepth = (material, factor, units) => {
    material.polygonOffset = true;
    material.polygonOffsetFactor = factor;
    material.polygonOffsetUnits = units;
  };
  biasDepth(arcadeMaterials.Arcade_Carpet, 4, 4);
  biasDepth(arcadeMaterials.Arcade_Marble_Cream, 1, 1);
  biasDepth(arcadeMaterials.Arcade_Floor_Cream, -2, -2);
  biasDepth(arcadeMaterials.Arcade_Cab_Black, -1, -1);
  for (const [name, material] of Object.entries(arcadeMaterials)) {
    if (/Glow_|Coolant_|Gold_Trim|Chrome/.test(name)) {
      biasDepth(material, -3, -3);
    }
  }

  const styleModel = (root) => {
    root.traverse((child) => {
      if (!child.isMesh) return;
      // Keep authored normals on the exterior PS5 shells — recomputing after flatten
      // was flipping faces so one wall looked deleted from the plaza approach.
      if (child.geometry.index) child.geometry = child.geometry.toNonIndexed();
      const check = `${child.name} ${child.material?.name || ""}`;
      const isGlass = /Glass|glazing|Smoked/i.test(check);
      if (isGlass) {
        child.material = arcadeMaterials.Arcade_Glass;
        child.castShadow = false;
        child.receiveShadow = false;
        child.renderOrder = 3;
        child.frustumCulled = false;
        return;
      }
      child.material = resolveMaterial(child.name, child.material?.name);
      if (child.material) {
        child.material.side = THREE.DoubleSide;
      }
      const isEmissive =
        /Glow_|Torch_Flames|Coolant_|Screen|Ion blue neon|Arcade magenta|Ice blue signage|Token gold/i.test(
          check
        );
      child.castShadow = !isEmissive;
      child.receiveShadow = !isEmissive;
      child.frustumCulled = false;
    });
  };

  // ============================================================================
  // A. EXTERIOR ARCADE PAVILION ON EXPANDED MARKET ROW ISLAND
  // ============================================================================
  const exteriorRoot = new THREE.Group();
  exteriorRoot.position.set(area.x, area.y + EXT_LIFT, area.z);
  exteriorRoot.rotation.y = yaw;
  exteriorRoot.scale.setScalar(EXT_SCALE);
  exteriorGroup.add(exteriorRoot);

  let moveDoor;
  if (assets?.exterior) {
    const extModel = assets.exterior.clone(true);
    styleModel(extModel);
    const slide = arcadeDoors(extModel);
    const passage = neonPassage(extModel);
    moveDoor = amount => {
      slide(amount);
      passage.visible = amount > 0;
      passage.material.color.setScalar(amount * amount);
    };
    exteriorRoot.add(extModel);
  }

  const toExteriorWorld = (lx, ly, lz) =>
    new THREE.Vector3(
      area.x + (lx * cosY + lz * sinY) * EXT_SCALE,
      area.y + EXT_LIFT + ly * EXT_SCALE,
      area.z + (-lx * sinY + lz * cosY) * EXT_SCALE
    );

  // Exterior neon beacons for the PS5 arcade silhouette (local model space).
  const extGlowCoords = [
    [0.0, 11.6, 3.2],
    [-4.4, 6.2, 3.4],
    [4.4, 6.2, 3.4],
    [-4.6, 3.4, 2.8],
    [4.6, 3.4, 2.8],
    [-3.8, 9.4, 0.0],
    [3.8, 9.4, 0.0],
  ];
  exteriorGroup.add(
    createGlows(
      extGlowCoords.map(([lx, ly, lz]) => toExteriorWorld(lx, ly, lz)),
      { color: "#4fc3f7", size: 520, day: 0.55 }
    )
  );
  exteriorGroup.add(
    createGlows(
      [
        toExteriorWorld(0.0, 12.4, 3.5),
        toExteriorWorld(-4.2, 5.0, 3.6),
        toExteriorWorld(4.2, 5.0, 3.6),
      ],
      { color: "#ff6b9d", size: 420, day: 0.4 }
    )
  );

  // Solid exterior colliders around the PS5 arcade shell (bbox ≈ ±5.2 x, -3.65..3.99 z).
  const addExtCollider = (lx, lz, radius) => {
    const w = toExteriorWorld(lx, 0, lz);
    colliders.push({ x: w.x, z: w.z, radius: radius * EXT_SCALE });
  };
  for (let lx = -5.0; lx <= 5.01; lx += 1.4) {
    addExtCollider(lx, -3.4, 1.15);
    addExtCollider(lx, 1.0, 1.35);
  }
  for (let lz = -3.2; lz <= 3.6; lz += 1.4) {
    addExtCollider(-5.0, lz, 1.15);
    addExtCollider(5.0, lz, 1.15);
  }
  // Soft front lip so karts don't clip the stairs / entry porch.
  for (let lx = -3.2; lx <= 3.21; lx += 1.3) {
    addExtCollider(lx, 3.7, 1.05);
  }

const human = createHumanExplorer();
  dungeonGroup.add(human.group);
  const overlay = createArcadeGameOverlay();
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.querySelector("#view");
  const hud = document.createElement("div");
  hud.className = "row-hud";
  hud.innerHTML = `
    <div class="row-controls">
      <button class="row-action" type="button"><kbd>E</kbd><span>Choose a game</span></button>
      <p><span>WASD to walk</span> · Drag to look · Tap a cabinet to play</p>
    </div>
    <dialog class="row-picker" aria-label="Choose a game">
      <header><strong>Choose a game</strong><button aria-label="Close game list" type="button">×</button></header>
      <p>PERSONAL BESTS</p>
      ${CABINETS.map(def=>`<button type="button" data-game="${def.id}" style="--accent:${def.color}">
        ${def.label}<span></span></button>`).join("")}
    </dialog>`;
  document.querySelector("#hud").appendChild(hud);
  const action = hud.querySelector(".row-action");
  const picker = hud.querySelector("dialog");
  const choices = [...picker.querySelectorAll("[data-game]")];
  const closePicker = () => { if (picker.open) picker.close(); };
  const updateScores = () => {
    choices.forEach(button=>{
      button.querySelector("span").textContent = String(bestScore(button.dataset.game)).padStart(5,"0");
    });
    hall.refreshRecords();
  };

  let inDungeon = false, nearExterior = false, time = 0;
  let hall, selected, activeCamera, press;
  const REVEAL = 2.8;
  const skip = () => { time = Math.max(time, REVEAL); };
  const controller = {
    get playing() { return overlay.isOpen() || picker.open; },
    setVisibility(camera) {
      activeCamera = camera;
      hall.setVisibility(camera,human.position);
    },
  };
  const select = def => {
    if (selected === def) return;
    selected = def;
    action.style.setProperty("--accent",def?.color ?? "#68e8ff");
    action.querySelector("span").textContent =
      def===EXIT ? "Return to island" : def ? "Play "+def.label : "Choose a game";
  };
  const play = def => {
    if (!inDungeon || !def || overlay.isOpen()) return;
    closePicker();
    skip();
    overlay.open(def,updateScores);
  };
  choices.forEach((button,i)=>button.addEventListener("click",()=>play(CABINETS[i])));
  picker.querySelector("header button").addEventListener("click",closePicker);
  picker.addEventListener("click",e=>{
    if (e.target !== picker) return;
    const r=picker.getBoundingClientRect();
    if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) closePicker();
  });

  const enter = () => {
    // Avoid building a second world or allocating a reflection buffer on island-only visits.
    hall ??= createArcadeHall(dungeonGroup);
    inDungeon = true;
    nearExterior = false;
    time = reduceMotion.matches ? REVEAL : 0;
    human.spawn(SPAWN.x,0,SPAWN.z,0);
    select(null);
    updateScores();
    onStateChange?.({
      inDungeon:true, indoorMode:2, dungeonGroup, human, arcade:controller,
      title:"Market Row Arcade", subtitle:"Tokyo after dark",
    });
  };
  const exitHall = () => {
    if (!inDungeon) return;
    closePicker();
    overlay.close();
    inDungeon = false;
    activeCamera = press = null;
    onStateChange?.({
      inDungeon:false, dungeonGroup,
      returnPose:exitPose(area,13.5*EXT_SCALE),
    });
  };
  const interact = () => {
    if (!inDungeon) {
      if (!nearExterior) return false;
      enter();
    } else if (!controller.playing) {
      skip();
      if (selected===EXIT) exitHall();
      else if (selected) play(selected);
      else {
        picker.showModal();
        choices[0].focus();
      }
    }
    return true;
  };
  action.addEventListener("click",interact);
  window.addEventListener("keydown",event=>{
    if (!inDungeon || overlay.isOpen()) return;
    if (picker.open) {
      event.stopImmediatePropagation();
      if (event.code === "Escape") {
        event.preventDefault();
        closePicker();
      }
      if (event.code === "ArrowDown" || event.code === "ArrowUp") {
        event.preventDefault();
        const i=choices.indexOf(document.activeElement);
        choices[(i+(event.code === "ArrowUp"?-1:1)+choices.length)%choices.length].focus();
      }
    } else if (event.code === "Escape" && !event.repeat && !document.querySelector("#menu.is-open")) {
      event.preventDefault();
      exitHall();
    }
  },true);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function pick(event) {
    if (!activeCamera) return null;
    const rect = canvas.getBoundingClientRect();
    pointer.set(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
    raycaster.setFromCamera(pointer,activeCamera);
    const hit = raycaster.intersectObjects(hall.targets.filter(m=>m.parent.visible),false)[0];
    return hit?.object.userData.cabinet;
  }
  canvas.addEventListener("pointerdown",event=>{
    if (!inDungeon || controller.playing || event.button!==0) return;
    press = {id:event.pointerId, x:event.clientX, y:event.clientY, def:pick(event)};
  });
  const moved = event => Math.hypot(event.clientX-press.x,event.clientY-press.y)>7;
  canvas.addEventListener("pointermove",event=>{
    if (press?.id === event.pointerId && moved(event)) {
      press = null;
      skip();
    }
  });
  canvas.addEventListener("pointercancel",()=>{press=null;});
  canvas.addEventListener("pointerup",event=>{
    if (press?.id !== event.pointerId) return;
    const def = moved(event) ? null : press.def;
    press = null;
    skip();
    if (def) play(def);
  });

  const shot = {direct:true, position:new THREE.Vector3(), lookAt:new THREE.Vector3(), handoff:0};
  return {
    moveDoor,
    group:exteriorGroup, dungeonGroup, human,
    isInsideDungeon:()=>inDungeon,
    exitHall, openPrompt:interact, talk:interact,
    takeOpened:()=>null, socialState:()=>null,
    talkState() {
      if (inDungeon || !nearExterior) return null;
      return {name:"Market Row Arcade",line:"Tokyo after dark · Four playable cabinets",hint:"Approach the doors or press E"};
    },
    getCameraOverride() {
      if (!inDungeon || time>=REVEAL || reduceMotion.matches) return null;
      const t=THREE.MathUtils.smoothstep(time,0,REVEAL);
      shot.position.set(7.1*(1-t), 4.58-.94*t, -4.3-7.6*t);
      shot.lookAt.set(.65*(1-t), 4.22-1.57*t, 2.3-5.4*t);
      shot.handoff=THREE.MathUtils.smoothstep(time,REVEAL*.57,REVEAL);
      return shot;
    },
    updateDungeonPlayer(dt,input,heading) {
      if (!inDungeon || controller.playing || !dungeonGroup.visible) return;
      if (input.forward || input.backward || input.left || input.right || input.jump) skip();
      human.update(dt,input,heading,()=>0,COLLIDERS,BOUNDS);
      select(nearExit(human.position) ? EXIT : cabinetAt(human.position));
    },
    update(_elapsed,dt,car) {
      if (!inDungeon) {
        nearExterior = Math.hypot(car.x-area.x,car.z-area.z) < area.radius+3;
        return;
      }
      if (!dungeonGroup.visible || controller.playing) return;
      time += dt;
      hall.update(time,selected,!reduceMotion.matches,human.position);
    },
  };
}
