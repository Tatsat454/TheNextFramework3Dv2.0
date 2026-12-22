import { exitPose, templeDoors } from "./doors.js";
import { makeBellmanPlaque, keepTaxiTrim } from "./observatory/bellman.js";
import { buildObservatory, obstructs } from "./observatory.js";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createGlows } from "./props.js";
import { createHumanExplorer } from "./human.js";
import { createEmissiveMaterial, createSolidMaterial, createStylizedMaterial, flatten, shared } from "./shading.js";

const STATUE_DEFS = [
  {
    id: "power",
    file: "/statue-lightning.glb",
    label: "PJM Power",
    name: "PJM Electricity · AI Power Demand",
    bio: "Extended a Solow growth model on PJM's forecast — Northern Virginia's electricity demand nearly triples by 2045 due to AI data center clustering.",
    url: "https://docs.google.com/document/d/1RdxttWFKVUh-v5Mpnh5NdulgkWqoU-2Z/edit?usp=sharing&ouid=107914389794548838716&rtpof=true&sd=true",
    color: "#ffd23f",
    x: -8.65,
    z: -.3,
  },
  {
    id: "stocks",
    file: "/statue-stocks.glb",
    label: "Markets",
    name: "Stock Market & Startup Success",
    bio: "Analyzed 923 startups and market trends to test what predicts acquisition vs. shutdown and how funding scales across milestones.",
    url: "https://docs.google.com/document/d/1p5DEkt8RaFbv2ApwcXwB4Nx1NX4POlWb5OOID0KcHL4/edit?tab=t.0",
    color: "#2ee87a",
    x: 8.65,
    z: -.3,
  },
  {
    id: "pokemon",
    file: "/statue-pokemon.glb",
    label: "Game AI",
    name: "Pokémon Reinforcement Learning Model",
    bio: "Trained an autonomous RL agent on GameBoy Pokémon to master battle strategy, state evaluation, and long-horizon exploration.",
    url: "https://github.com/Tatsat454",
    color: "#ffa578",
    x: -6.7,
    z: 7.15,
  },
  {
    id: "robots",
    file: "/statue-robot.glb",
    label: "Flo Robot",
    name: "Flo the Autonomous Helper Robot",
    bio: "Designed and 3D-printed Flo, a low-cost home robot that picks up clothes, carries them to a basket, and docks itself to recharge.",
    url: "https://github.com/Tatsat454/FloTheRobot",
    color: "#14e4ff",
    x: 6.7,
    z: 7.15,
  },
  {
    id: "bellman",
    file: "/statue-bellman.glb",
    label: "Taxi DDC",
    name: "DDC Taxi Driver · Bellman Equation",
    bio: "Dynamic discrete choice model on 83K+ NYC taxi trips solving the Bellman equation V(s) = maxₐ [R(s,a) + γ Σₛ′ P(s′|s,a)V(s′)] for driver routing.",
    url: "https://drive.google.com/file/d/12_YDLHcJTAI3FRRCVqYile0xuvCYIPNO/view",
    color: "#d9b0ff",
    x: 0.0,
    z: 10.4,
  },
];

let cachedAssets = null;

export async function loadTempleTemplate() {
  if (cachedAssets) return cachedAssets;
  const loader = new GLTFLoader();
  const [templeGltf, ...statueGltfs] = await Promise.all([
    loader.loadAsync("/temple.glb"),
    ...STATUE_DEFS.map((s) => loader.loadAsync(s.file)),
  ]);
  const statues = {};
  STATUE_DEFS.forEach((def, idx) => {
    statues[def.id] = statueGltfs[idx].scene;
  });
  cachedAssets = {
    temple: templeGltf.scene,
    statues,
  };
  return cachedAssets;
}

function createGoldMaterial() {
  return createStylizedMaterial({
    uniforms: {
      uColor: { value: new THREE.Color("#e8ad3a") },
    },
    fragmentPars: "uniform vec3 uColor;",
    fragmentMain: /* glsl */ `
      vec3 viewDir = normalize(cameraPosition - vWorldPosition);
      vec3 light = uIndoor > 0.5 ? normalize(vec3(0.0, 3.55, 0.0) - vWorldPosition) : uSunDirection;
      vec3 halfVec = normalize(light + viewDir);
      float spec = pow(max(dot(normal, halfVec), 0.0), 24.0) * 0.45;
      outColor = stylize(uColor, normal, vWorldPosition, 0.0, shadowMask) + vec3(1.0, 0.85, 0.45) * spec + uColor * uNight * 0.18 * (1.0-step(0.5, uIndoor));
    `,
  });
}

function createPortalRing(colorHex, radius = 1.6) {
  const group = new THREE.Group();
  const ringMat = createEmissiveMaterial(colorHex);
  const torus = new THREE.Mesh(flatten(new THREE.TorusGeometry(radius, 0.08, 10, 28)), ringMat);
  torus.rotation.x = Math.PI / 2;
  torus.position.y = 0.08;
  group.add(torus);
  return { group, torus };
}

export function createTempleOfTribulations(area, _heightAt, colliders, assets, onStateChange) {
  // 1. Exterior Group (lives on the Island)
  const exteriorGroup = new THREE.Group();

  // 2. Separate Dungeon World Group (lives at origin (0,0,0) when inside the Sanctuary!)
  const dungeonGroup = new THREE.Group();
  dungeonGroup.visible = false;

  // Exterior Temple Scale = 1.35x bigger as requested, rotated 180 degrees!
  const EXT_SCALE = 1.35;
  const entranceVec = new THREE.Vector2(-area.direction.x, -area.direction.z).normalize();
  const yaw = Math.atan2(-entranceVec.x, -entranceVec.y) + Math.PI;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const templeMaterials = {
    Temple_Marble_Cream: createSolidMaterial("#f3e5ce"),
    Temple_Marble_Dark: createSolidMaterial("#d8c2a3"),
    Temple_Floor_Marble: createSolidMaterial("#ede1cb"),
    Temple_Royal_Blue: createSolidMaterial("#1c3f7a"),
    Temple_Royal_Blue_Dark: createSolidMaterial("#132b56"),
    Temple_Gold_Trim: createGoldMaterial(),
    Temple_Bronze_Wood: createSolidMaterial("#54331c"),
    Temple_Torch_Flames: createEmissiveMaterial("#ffae38"),
    Temple_Skylight_Glass: createEmissiveMaterial("#88c8ff"),
  };

  const styleModel = (root) => {
    root.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry = flatten(child.geometry.clone());
      child.material = templeMaterials[child.name] || templeMaterials.Temple_Marble_Cream;
      const isEmissive = child.name.includes("Torch_Flames") || child.name.includes("Skylight_Glass");
      child.castShadow = !isEmissive;
      child.receiveShadow = !isEmissive;
      child.frustumCulled = false;
    });
  };

  // ============================================================================
  // A. EXTERIOR TEMPLE ON THE EXPANDED NORTHERN ISLAND (1.35x Bigger, Rotated 180°)
  // ============================================================================
  const exteriorRoot = new THREE.Group();
  exteriorRoot.position.set(area.x, area.y, area.z);
  exteriorRoot.rotation.y = yaw;
  exteriorRoot.scale.setScalar(EXT_SCALE);
  exteriorGroup.add(exteriorRoot);

  let moveDoor;
  if (assets?.temple) {
    const extModel = assets.temple.clone(true);
    styleModel(extModel);
    moveDoor = templeDoors(extModel);
    exteriorRoot.add(extModel);
  }

  const toExteriorWorld = (lx, ly, lz) =>
    new THREE.Vector3(
      area.x + (lx * cosY + lz * sinY) * EXT_SCALE,
      area.y + ly * EXT_SCALE,
      area.z + (-lx * sinY + lz * cosY) * EXT_SCALE
    );

  // Exterior Torch Glows
  const extGlowCoords = [
    [-3.1, 5.2, -6.1],
    [3.1, 5.2, -6.1],
    [-6.5, 5.2, -6.1],
    [6.5, 5.2, -6.1],
    [-8.7, 5.2, -4.3],
    [-8.7, 5.2, 2.0],
    [8.7, 5.2, -4.3],
    [8.7, 5.2, 2.0],
    [0.0, 1.5, -11.4],
  ];
  exteriorGroup.add(
    createGlows(
      extGlowCoords.map(([lx, ly, lz]) => toExteriorWorld(lx, ly, lz)),
      { color: "#ffae38", size: 520, day: 0.45 }
    )
  );

  // Solid Exterior Colliders around the entire Temple Podium AND Stairs so the car cannot enter or bounce on stairs
  const addExtCollider = (lx, lz, radius) => {
    const w = toExteriorWorld(lx, 0, lz);
    colliders.push({ x: w.x, z: w.z, radius: radius * EXT_SCALE });
  };
  // Podium front & back edges (lx from -11.4 to +11.4)
  for (let lx = -11.4; lx <= 11.41; lx += 1.9) {
    addExtCollider(lx, -8.5, 1.45);
    addExtCollider(lx, 8.7, 1.45);
    addExtCollider(lx, 0.0, 2.2);
  }
  // Podium left & right edges (lz from -8.5 to +8.7)
  for (let lz = -6.8; lz <= 7.0; lz += 1.9) {
    addExtCollider(-11.4, lz, 1.45);
    addExtCollider(11.4, lz, 1.45);
  }
  // Full Staircase solid block (lx from -4.8 to +4.8, lz from -11.2 to -8.6)
  for (let lx = -4.5; lx <= 4.51; lx += 1.5) {
    addExtCollider(lx, -10.8, 1.25);
    addExtCollider(lx, -9.5, 1.25);
  }

  // ============================================================================
  // B. SEPARATE INDOOR SANCTUARY DUNGEON WORLD + HUMAN EXPLORER + 5 STATUES
  // ============================================================================
  const room = buildObservatory(dungeonGroup, STATUE_DEFS);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Human Explorer Character inside the Dungeon World!
  const human = createHumanExplorer();
  dungeonGroup.add(human.group);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.62,32),
    new THREE.MeshBasicMaterial({color: 0x090e24, transparent: true, opacity: .48, depthWrite: false}));
  shadow.rotation.x = -Math.PI / 2;
  dungeonGroup.add(shadow);

  // Material palette for the 5 Project Statues
  const statuePalette = {
    Pedestal_Marble: createSolidMaterial("#f3e5ce"),
    Pedestal_Blue: createSolidMaterial("#1c3f7a"),
    Pedestal_Gold: createGoldMaterial(),
    Statue_Glow_Yellow: createEmissiveMaterial("#ffd438"),
    Statue_Glow_Cyan: createEmissiveMaterial("#24e8ff"),
    Statue_Dark_Coil: createSolidMaterial("#263044"),
    Statue_Glow_Green: createEmissiveMaterial("#2ee87a"),
    Statue_Red: createEmissiveMaterial("#ff4a4a"),
    Statue_Dark_Grid: createSolidMaterial("#263044"),
    Statue_GameBoy_Shell: createSolidMaterial("#dcdad2"),
    Statue_Glow_Screen: createEmissiveMaterial("#9bbc0f"),
    Statue_Pikachu_Yellow: createSolidMaterial("#ffd426"),
    Statue_Pikachu_Red: createSolidMaterial("#ee3232"),
    Statue_Dark_Parts: createSolidMaterial("#1e1e24"),
    Statue_Robot_Shell: createSolidMaterial("#f0f4fa"),
    Statue_Robot_Visor: createSolidMaterial("#1a2234"),
    Statue_Robot_Accent: createEmissiveMaterial("#ff3d8a"),
    Statue_Taxi_Yellow: createSolidMaterial("#ffc824"),
    Statue_Glow_Equation: createEmissiveMaterial("#ffe066"),
    Statue_Dark_Wheels: createSolidMaterial("#1e222b"),
  };

  const resolveStatueMaterial = (meshName) => {
    const clean = meshName.replace(/\.?\d{3}$/, "");
    return statuePalette[clean] || templeMaterials.Temple_Gold_Trim;
  };

  const interactiveStatues = [];
  const clickableMeshes = [];
  const dungeonGlows = [];
  const dungeonColliders = [{ x: 0, z: 0, radius: 2.13 }];

  for (const def of STATUE_DEFS) {
    const floorY = 0.068;
    const holder = new THREE.Group();
    holder.position.set(def.x, floorY, def.z);
    // Turn the two flat reliefs partway toward the entrance as well as the hub.
    holder.rotation.y = Math.atan2(-def.x, -def.z - (def.z < 0 ? 11 : 0));
    holder.scale.setScalar(1.12);
    dungeonGroup.add(holder);

    const floatingParts = [];
    let plaque=null;
    const template = assets?.statues?.[def.id];
    if (template) {
      const statueScene = template.clone(true);
      statueScene.traverse((child) => {
        if (!child.isMesh) return;
        child.geometry = flatten(child.geometry.clone());
        if(child.name==="Statue_Glow_Equation") keepTaxiTrim(child.geometry);
        child.material = resolveStatueMaterial(child.name);
        child.castShadow = true;
        child.receiveShadow = true;
        child.frustumCulled = false;
        child.userData.statueId = def.id;
        clickableMeshes.push(child);
        if (!child.name.startsWith("Pedestal_")) {
          floatingParts.push({ mesh: child, baseY: child.position.y });
        }
      });
      holder.add(statueScene);
      if(def.id==="bellman"){
        plaque=makeBellmanPlaque();
        plaque.renderOrder=10;
        plaque.userData.statueId=def.id;
        holder.add(plaque);
        clickableMeshes.push(plaque);
      }
    }

    const aura = createPortalRing(def.color, 1.25);
    holder.add(aura.group);

    dungeonGlows.push(new THREE.Vector3(def.x, floorY + 2.8, def.z));
    dungeonColliders.push({ x: def.x, z: def.z, radius: 1.15 });

    interactiveStatues.push({
      ...def,
      holder,
      floatingParts,
      plaque,
      aura: aura.torus,
      y: floorY + 1.5,
      near: false,
      fired: false,
    });
  }

  dungeonGroup.add(createGlows(dungeonGlows, { color: "#ffcb83", size: 160, day: .5 }));
  const dungeonSurfaceAt = () => 0;
  const bounds = { radius: 13.32 };
  let reveal = 0;
  let nearMachine = false;
  let surveying = false;
  let surveyBlend = 0;
  let surveyBearing = 0;
  const toggleMap = () => {
    room.atlas.toggle();
    surveying = room.atlas.aligned;
    if (surveying && activeCamera) {
      surveyBearing = Math.atan2(activeCamera.position.x - human.position.x, activeCamera.position.z - human.position.z);
    }
  };
  const shot = { position: new THREE.Vector3(), lookAt: new THREE.Vector3(), direct: true };
  const temple = {
    atlas: room.atlas,
    projects: STATUE_DEFS,
    get mapReady() { return surveyBlend === 1 && surveying; },
    get nearMachine() { return nearMachine; },
    get revealing() { return reveal > 0; },
    get surveying() { return surveying; },
    camera() {
      if (surveyBlend > 0) {
        // Preserve the player's heading. Zoom out for portrait instead of crossing the dome.
        shot.position.set(7.6*Math.sin(surveyBearing),20.4,1.65 + 7.6*Math.cos(surveyBearing));
        shot.lookAt.set(0, 1.34, 1.65);
        shot.handoff = 1 - THREE.MathUtils.smoothstep(surveyBlend,0,1);
        return shot;
      }
      if (!reveal) return null;
      // Quarter orbit to a straight-on view, easing into the live follow camera.
      const t = 1 - THREE.MathUtils.smoothstep(reveal, 0, 4.2);
      const angle = -.87 * (1 - t);
      const radius = 9.8 + 6.3*t;
      shot.position.set(Math.sin(angle)*radius, 6.98 - t*3.08, -Math.cos(angle)*radius);
      shot.lookAt.set(0, 3.35 - .75*t, -8.6*t*t);
      shot.handoff = THREE.MathUtils.smoothstep(t, .8, 1);
      return shot;
    },
    setVisibility(camera) {
      const p = human.position;
      const zoom = THREE.MathUtils.lerp(1, Math.min(.93, camera.aspect*.76),
        THREE.MathUtils.smoothstep(surveyBlend,0,1));
      if (camera.zoom !== zoom) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
      room.aim(camera, p, reveal > 0 || surveyBlend > .6);
      for (const s of interactiveStatues) {
        s.holder.visible = reveal > 0 || !obstructs(camera.position, p, s.x, s.z, 1.15, 4.3);
      }
    },
  };
  const skip = () => { reveal = 0; surveying = false; };
  window.addEventListener("wheel", skip, {passive:true});
  let inDungeon = false;
  let nearExteriorStairs = false;
  let opened = null;
  let prompt = null;
  let activeCamera = null;

  // "noopener" makes window.open return null even when the tab opens successfully.
  const openLink = (url) => {
    const link = document.createElement("a");
    link.href = url;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    link.click();
  };

  const enterDungeon = () => {
    if (inDungeon) return;
    inDungeon = true;
    nearExteriorStairs = false;
    prompt = null;
    nearMachine = false;
    human.spawn(0, 0, -8.6, 0);
    reveal = motion.matches ? 0 : 4.92;
    onStateChange?.({
      inDungeon: true,
      indoorMode: 1,
      temple,
      subtitle: "The ancient observatory",
      dungeonGroup,
      human,
    });
  };

  const exitDungeon = () => {
    if (!inDungeon) return;
    inDungeon = false;
    nearMachine = false;
    opened = null;
    tap = null;
    surveyBlend = 0;
    skip();
    for (const statue of interactiveStatues) statue.near = statue.fired = false;
    prompt = null;
    onStateChange?.({
      inDungeon: false,
      dungeonGroup,
      returnPose: exitPose(area, 14.2 * EXT_SCALE),
    });
  };

  // A project is credited on approach or on a deliberate click from across the room.
  const openExhibit = (statue) => {
    room.atlas.visit(statue.id);
    statue.fired = true;
    prompt = null;
    openLink(statue.url);
    opened = { ...statue, blocked: false };
    return true;
  };

  // Separate scene taps from camera drags and mobile controls.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let tap = null;
  window.addEventListener("pointerdown", (event) => {
    tap = null;
    if (!inDungeon || event.button !== 0) return;
    if (reveal) return skip();
    if (event.target.tagName === "CANVAS") {
      tap = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  });
  window.addEventListener("pointermove", (event) => {
    if (tap?.id === event.pointerId && Math.hypot(event.clientX-tap.x, event.clientY-tap.y) > 6) {
      tap = null;
      surveying = false;
    }
  });
  window.addEventListener("pointercancel", () => { tap = null; });
  window.addEventListener("pointerup", (event) => {
    if (tap?.id !== event.pointerId) return;
    tap = null;
    if (!inDungeon || !activeCamera || event.button !== 0) return;
    if (event.target?.closest?.("#hud, #intro, #toast, #menu, #dialogue, #dungeon-loader")) return;
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, activeCamera);
    const hits = raycaster.intersectObjects(clickableMeshes, false).filter(hit =>
      interactiveStatues.some(s => s.holder.visible && s.id === hit.object.userData.statueId)
    );
    const instrument = !room.cutaway && raycaster.intersectObject(room.machine, true)
      .find(hit => hit.object.isMesh);
    if (instrument && (!hits.length || instrument.distance < hits[0].distance)) {
      toggleMap();
      return;
    }
    if (hits.length > 0) {
      const statueId = hits[0].object.userData.statueId;
      const statue = interactiveStatues.find((s) => s.id === statueId);
      if (statue) openExhibit(statue);
    }
  });

  window.addEventListener("keydown", (event) => {
    if (inDungeon && event.code === "Escape") {
      exitDungeon();
    }
  });

  return {
    moveDoor,
    group: exteriorGroup,
    dungeonGroup,
    human,
    isInsideDungeon: () => inDungeon,
    exitHall: exitDungeon,
    takeOpened() {
      const val = opened;
      opened = null;
      return val;
    },
    socialState() {
      return prompt;
    },
    openPrompt() {
      if (!inDungeon && nearExteriorStairs) {
        enterDungeon();
        return true;
      }
      if (!inDungeon) return false;
      if (reveal) {
        skip();
        return true;
      }
      if (nearMachine || surveying) {
        toggleMap();
        return true;
      }
      const active = interactiveStatues.find((s) => s.near);
      return active ? openExhibit(active) : false;
    },
    talk() {
      return this.openPrompt();
    },
    talkState() {
      if (!inDungeon && nearExteriorStairs) {
        return {
          name: "Temple of Tribulations",
          line: "Enter the Grand Research Sanctuary",
          hint: "Approach the doors or press E",
          prompt: false,
        };
      }
      // The project card already contains the title, summary and interaction hint.
      return null;
    },
    updateDungeonPlayer(dt, input, cameraHeading) {
      if (!inDungeon) return;
      if (input.forward || input.backward || input.left || input.right || input.jump) {
        if (reveal) cameraHeading = 0;
        skip();
      }
      if (motion.matches) reveal = 0;
      surveyBlend = motion.matches ? Number(surveying)
        : THREE.MathUtils.clamp(surveyBlend + dt*(surveying ? 1.05 : -1.8), 0, 1);
      reveal = Math.max(0, reveal - dt);
      human.update(dt, input, cameraHeading, dungeonSurfaceAt, dungeonColliders, bounds);
    },
    update(time, dt = 0.016, carPosition, camera) {
      activeCamera = camera;

      if (!inDungeon) {
        if (!carPosition) return;
        // Trigger the prompt box anywhere on the Temple Island Circle!
        const distFromIslandCenter = Math.hypot(carPosition.x - area.x, carPosition.z - area.z);
        nearExteriorStairs = distFromIslandCenter < area.radius + 3.5;
        prompt = null;
        return;
      }

      // Inside the Sanctuary Dungeon World:
      room.update(dt, motion.matches);
      const p = human.position;
      shadow.position.set(p.x,.095,p.z);
      shadow.scale.setScalar(1 / (1 + p.y * .34));

      // 1. Animate the 5 Project Statues
      interactiveStatues.forEach((statue, idx) => {
        const bob = motion.matches ? 0 : Math.sin(time * 1.8 + idx * 1.3) * .09;
        for (const fp of statue.floatingParts) {
          fp.mesh.position.y = fp.baseY + bob;
        }
        const auraScale = statue.near ? 1.18 + (motion.matches ? 0 : Math.sin(time * 4) * .04) : 1;
        statue.aura.scale.setScalar(auraScale);
      });

      // 2. Check proximity to the 5 Project Statues
      let nearest = null;
      let nearestDist = 4.05;
      for (const statue of interactiveStatues) {
        const d = Math.hypot(p.x - statue.x, p.z - statue.z);
        if (d < nearestDist) {
          nearest = statue;
          nearestDist = d;
        }
      }
      for (const statue of interactiveStatues) {
        statue.near = statue === nearest;
        if(statue.plaque) statue.plaque.material.depthTest=!statue.near || surveying;
        if (statue !== nearest) statue.fired = false;
      }

      nearMachine = !nearest && Math.hypot(p.x,p.z) <= 4.95;
      if (nearest) room.atlas.visit(nearest.id);
      if (nearest && !nearest.fired && !surveying) {
        prompt = {
          name: nearest.name,
          bio: nearest.bio,
          project: nearest.id,
          color: nearest.color,
          url: nearest.url,
        };
      } else {
        prompt = null;
      }
    },
  };
}
