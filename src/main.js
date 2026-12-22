import { createOnFoot } from "./world/onFoot.js";
import { exitPose } from "./world/doors.js";
import { createVisits } from "./world/village/visits.js";
import "./style.css";
import { createChart } from "./world/chart.js";
import { createWetlandPalms } from "./world/wetlandPalms.js";
import { createIslandLife } from "./world/islandLife.js";
import { postOffice } from "./world/post/office.js";
import { createGodstorm } from "./world/godstorm.js";
import { GATE } from "./world/godstorm/battle.js";
import { arcadeFov } from "./world/arcade/layout.js";
import * as THREE from "three";
import { mulberry32 } from "./world/noise.js";
import { shared } from "./world/shading.js";
import { createTerrain } from "./world/terrain.js";
import { createWesternFalls } from "./world/waterfall.js";
import { createWater } from "./world/water.js";
import { createSky } from "./world/sky.js";
import { createGrass } from "./world/grass.js";
import { createVegetation } from "./world/vegetation.js";
import { createProps } from "./world/props.js";
import { createLetters } from "./world/letters.js";
import { createParticles, createFireflies } from "./world/particles.js";
import { createFlightInput } from "./world/flightInput.js";
import { createVehicle } from "./world/vehicle.js";
import { createFollowCamera } from "./world/followCamera.js";
import { createCycles } from "./world/cycles.js";
import { createAreas } from "./world/areas.js";
import { createMinimap } from "./world/minimap.js";
import { createMusicEngine } from "./world/music.js";
import { createMobileControls } from "./world/mobileControls.js";

const canvas = document.querySelector("#view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 2400);

const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -55;
sun.shadow.camera.right = 55;
sun.shadow.camera.top = 55;
sun.shadow.camera.bottom = -55;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 320;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);
scene.add(new THREE.AmbientLight(0xfff2dc, 0.42));

const random = mulberry32(7);
const islandRoot = new THREE.Group();
scene.add(islandRoot);

const terrain = createTerrain();
const { features } = terrain;
islandRoot.add(terrain.mesh);

const water = createWater();
islandRoot.add(water);

const sky = createSky();
scene.add(sky.mesh);

const grass = createGrass();
islandRoot.add(grass.mesh);

const lettersOrigin = { x: features.spawn.x, z: features.spawn.z - 7 };
const colliders = [];
const avoid = [
  { x: features.spawn.x, z: features.spawn.z, radius: 19 },
  { x: features.lighthouse.x, z: features.lighthouse.z, radius: 8 },
  { x: features.dock.x, z: features.dock.z, radius: 9 },
  ...features.areas.map((area) => ({ x: area.x, z: area.z, radius: area.radius + 9 })),
  ...features.areas.map((area) => ({ x: area.entrance.x, z: area.entrance.z, radius: 9 })),
];
if (features.bridge) {
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    avoid.push({
      x: features.bridge.a.x + (features.bridge.b.x - features.bridge.a.x) * t,
      z: features.bridge.a.z + (features.bridge.b.z - features.bridge.a.z) * t,
      radius: 9,
    });
  }
}

const particles = createParticles();
islandRoot.add(particles.points);

const life = createIslandLife(terrain,colliders,avoid);
islandRoot.add(life.group);
for (const c of colliders) avoid.push({x:c.x,z:c.z,radius:c.radius+2.5});
const props = createProps({ terrain, random, colliders, avoid });
islandRoot.add(props.group);

const areas = await createAreas({ terrain, colliders, particles, camera });
islandRoot.add(areas.group);
scene.add(areas.dungeonGroup);

const exits = life.homes.map(home => home.at(home.threshold + 7));
const vegetation = createVegetation({ terrain, random, colliders, avoid, exits });
islandRoot.add(vegetation.group);
islandRoot.add(createWetlandPalms(terrain,colliders));
islandRoot.add(createWesternFalls(terrain,colliders));

const surfaces = [...props.surfaces, ...areas.surfaces];
const groundHeight = (x, z) => {
  let height = terrain.heightAt(x, z);
  for (const surface of surfaces) height = Math.max(height, surface(x, z));
  return height;
};

const cameraFloor = (x,z) => Math.max(terrain.waterAt(x,z),groundHeight(x,z));
const letters = createLetters({ text: "FRAMEWORK", origin: lettersOrigin, heightAt: groundHeight });
islandRoot.add(letters.group);

islandRoot.add(createFireflies({ terrain, random }));

const vehicle = await createVehicle({
  spawn: { x: features.spawn.x, z: features.spawn.z + 5 },
  heading: Math.PI,
  groundHeight,
  terrain,
  colliders,
  particles,
});
islandRoot.add(vehicle.group);

const spawnPoint = { x: features.spawn.x, z: features.spawn.z + 5, heading: Math.PI };
const foot = createOnFoot({vehicle,terrain,groundHeight,colliders,spawn:spawnPoint});
islandRoot.add(foot.group);
const follow = createFollowCamera(camera, canvas);
function alignOutside() {
  const target=foot.actor;
  follow.setFlyLook(vehicle.ride.id==="ufo");
  follow.alignTo(target.heading);
  follow.snap(target.position,foot.walking?1.5:1.2);
}
alignOutside();
const cycles = createCycles(sky);

shared.uRevealCenter.value.set(foot.actor.position.x, foot.actor.position.z);

const keys = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  boost: false,
  jump: false,
  action: false,
  down: false,
};

const input = {
  ...keys,
  reset: false,
  steerAxis: 0,
  throttleAxis: 0,
};

const syncInputFromKeys = () => {
  input.forward = keys.forward;
  input.backward = keys.backward;
  input.left = keys.left;
  input.right = keys.right;
  input.boost = keys.boost;
  input.jump = keys.jump;
  input.action = keys.action;
  input.down = keys.down;
  input.steerAxis = 0;
  input.throttleAxis = 0;
};

const clearKeys = () => {
  flightInput.reset();
  for (const key of Object.keys(keys)) keys[key] = false;
  syncInputFromKeys();
  input.reset = false;
};

const cycleRideFromUi = () => {
  if (!started || areas.isInsideDungeon() || storm.active) return;
  clearKeys();
  foot.boardForFlight();
  rideToast = vehicle.cycleRide();
  if (rideToast.id === "ufo") {
    follow.state.intro = 0;
    // Lift the first flight view enough to see the thunderhead above the road.
    follow.state.targetPhi = Math.hypot(vehicle.position.x-GATE.x, vehicle.position.z-GATE.z)<38 ? 1.73 : 1.36;
    rideToast = null;
    hud.toast.classList.remove("is-visible");
    toastTimer = 0;
  } else follow.state.targetPhi = 1.25;
  follow.alignTo(vehicle.heading);
  follow.setFlyLook(vehicle.ride?.id === "ufo");
  if (mobile.enabled && vehicle.ride.id === "ufo") mobile.hide();
};

const rideButton=document.querySelector("#ride-kart");
function switchKart(){
  if(!started || areas.isInsideDungeon() || activeHuman || storm.active || visits.active || office.active || chart.active) return;
  if(!foot.toggle())return;
  clearKeys();
  setMenuOpen(false);
  follow.state.intro=0;
  follow.state.chase=false;
  alignOutside();
}
rideButton.addEventListener("click",switchKart);

const tryInteract = () => {
  if (!started) return false;
  if (visits.nearby) { visits.visitNeighbor(); return true; }
  if (atOffice()) { enterPost(); return true; }
  if (areas.openPrompt()) return true;
  return !!areas.talk();
};

const mobile = createMobileControls({
  onCycleRide: () => cycleRideFromUi(),
  onInteract: () => {
    tryInteract();
  },
});
const keyMap = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "backward",
  ArrowDown: "backward",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
};

const hud = {
  intro: document.querySelector("#intro"),
  start: document.querySelector("#start"),
  time: document.querySelector("#time"),
  speed: document.querySelector("#speed"),
  hud: document.querySelector("#hud"),
  toast: document.querySelector("#toast"),
  toastEyebrow: document.querySelector("#toast-eyebrow"),
  toastName: document.querySelector("#toast-name"),
  toastTagline: document.querySelector("#toast-tagline"),
  toastProgress: document.querySelector("#toast-progress"),
  toastProgressFill: document.querySelector("#toast-progress-fill"),
  dialogue: document.querySelector("#dialogue"),
  dialogueName: document.querySelector("#dialogue-name"),
  dialogueLine: document.querySelector("#dialogue-line"),
  dialogueHint: document.querySelector("#dialogue-hint"),
  menu: document.querySelector("#menu"),
  menuToggle: document.querySelector("#menu-toggle"),
  menuPanel: document.querySelector("#menu-panel"),
  menuMusicPause: document.querySelector("#menu-music-pause"),
  menuMusicOff: document.querySelector("#menu-music-off"),
  menuMusicRestart: document.querySelector("#menu-music-restart"),
  menuMusicNext: document.querySelector("#menu-music-next"),
  menuNowPlaying: document.querySelector("#menu-now-playing"),
  exitDungeon: document.querySelector("#exit-dungeon"),
  dungeonLoader: document.querySelector("#dungeon-loader"),
  dungeonLoaderBar: document.querySelector("#dungeon-loader-bar"),
  dungeonLoaderTitle: document.querySelector("#dungeon-loader-title"),
  dungeonLoaderSub: document.querySelector("#dungeon-loader-sub"),
};

let activeHuman = null;
let activeTemple = null;
let activeArcade = null;
const atlasAction = document.querySelector("#atlas-action");
const atlasActionLabel = atlasAction.querySelector("span");
const atlasHint = document.querySelector("#atlas-hint");
const atlasLabel = document.querySelector("#atlas-label");
const atlasTotal = document.querySelector("#atlas-total");
atlasAction.addEventListener("click", () => {
  if (activeTemple?.nearMachine || activeTemple?.surveying) tryInteract();
});

const mapLinks = document.querySelector("#atlas-links");
const projected = new THREE.Vector3();
function updateMapLinks(temple) {
  const hideLinks = !temple.mapReady;
  if (mapLinks.hidden !== hideLinks) mapLinks.hidden = hideLinks;
  if (!temple.mapReady) return;
  if (!mapLinks.childElementCount) {
    for (const project of temple.projects) {
      const a = document.createElement("a");
      a.textContent = project.label + " ↗";
      a.title = project.name;
      a.setAttribute("aria-label", project.name + " (opens in new tab)");
      a.href = project.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.setProperty("--star", project.color);
      a.addEventListener("click", () => temple.atlas.visit(project.id));
      mapLinks.appendChild(a);
    }
  }
  camera.updateMatrixWorld();
  temple.projects.forEach(({ x, z, id }, i) => {
    projected.set(x, 0, z).project(camera);
    const marker = mapLinks.children[i];
    marker.style.left = (50 + projected.x * 50) + "%";
    marker.style.top = (50 - projected.y * 50) + "%";
    marker.classList.toggle("discovered", temple.atlas.seen.has(id));
  });
}

function updateAtlas(temple, hasProject) {
  updateMapLinks(temple);
  const { atlas, nearMachine, revealing } = temple;
  document.body.classList.toggle("revealing", revealing);
  const setText = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };
  setText(atlasTotal, atlas.seen.size + " / " + temple.projects.length);
  setText(atlasLabel, atlas.complete ? "Eclipse lifted" : "Constellations");
  const hideAction = revealing || !(nearMachine || temple.surveying);
  if (atlasAction.hidden !== hideAction) atlasAction.hidden = hideAction;
  setText(atlasActionLabel, atlas.aligned ? "Resume orbits" : "Align planets");
  const controls = mobile.enabled ? "Use the stick to walk" : "WASD to walk";
  let hint = controls + "  ·  Drag to look around";
  if (temple.surveying) hint = "Move or drag to return to the floor";
  else if (atlas.complete) hint = "All five constellations are lit. The eclipse has ended.";
  else if (atlas.aligned) hint = "Follow each light path to its project";
  else if (nearMachine) hint = "Trace the five paths to the exhibits";
  else if (atlas.seen.size) hint = "Visit each project to light its constellation";
  setText(atlasHint, hasProject && !atlas.complete ? "" : hint);
}

const music = createMusicEngine();
function parkOutside(pose,bringKart=false) {
  if(foot.walking) foot.walkFrom(pose,bringKart);
  else vehicle.teleport(pose.x,pose.z,pose.heading);
  follow.setDoorway(pose);
  alignOutside();
}
const visits = createVisits({
  homes:life.homes, clearKeys, follow, leave:parkOutside,
  arrive:()=>{
    setMenuOpen(false);
    mobile.hide();
    toastTimer=0;
    hud.toast.classList.remove("is-visible");
  }
});
const office = postOffice({clearKeys,follow, onExit: () => {
  // Park back on the approach so a moving vehicle cannot coast into the office again.
  parkOutside(exitPose(postArea,postArea.radius-3));
}});
const postArea = areas.areas.find(a => a.id==="stones");
const atOffice = () => started && !areas.isInsideDungeon() && !storm.active &&
  Math.hypot(foot.actor.position.x-postArea.x,foot.actor.position.z-postArea.z)<postArea.radius+1 &&
  Math.abs(foot.actor.position.y-postArea.y)<7;
function enterPost(){
  setMenuOpen(false);
  mobile.hide();
  hud.toast.classList.remove("is-visible");
  toastTimer=0;
  office.enter();
}
const storm = createGodstorm({
  world:islandRoot, terrain, sky, camera, vehicle, follow, cycles, music, mobile, clearKeys,
});
const flightInput = createFlightInput(canvas,
  () => started && !storm.active && isUfoRide() && !hud.menu.classList.contains("is-open"),
  () => setMenuOpen(true));
const minimap = createMinimap({ canvas: document.querySelector("#minimap"), terrain, areas: areas.areas });
const chart=createChart({
  features,props,areas,grass,sky,scene,renderer,player:foot,clearKeys,follow,
  canOpen:()=>started && !areas.isInsideDungeon() && !office.active && !visits.active && !storm.active && !hud.menu.classList.contains("is-open"),
  jump:i=>travel(i)
});
let currentArea = null;
let toastTimer = 0;
let rideToast = null;

const destination = area => area
    ? { x: area.x - area.direction.x * (area.radius - 3), z: area.z - area.direction.z * (area.radius - 3), heading: Math.atan2(area.direction.x, area.direction.z) }
    : spawnPoint;
const travel = (index) => {
  if(areas.isInsideDungeon() || activeHuman) return;
  clearKeys();
  parkOutside(destination(areas.areas[index]),true);
  follow.shake(0.4);
};

let started = false;
let revealTime = -1;

const setKey = (code, value) => {
  const action = keyMap[code];
  if (!action) return false;
  keys[action] = value;
  return true;
};

const isUfoRide = () => !areas.isInsideDungeon() && vehicle.ride?.id === "ufo";
const isShiftKey = (code) => code === "ShiftLeft" || code === "ShiftRight";

window.addEventListener("keydown", (event) => {
  if (!started) {
    if (event.code === "Enter" || event.code === "Space") start();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (isUfoRide() && hud.menu.classList.contains("is-open")) return;
  if (setKey(event.code, true)) event.preventDefault();
  if (event.repeat) return;
  if (isShiftKey(event.code)) {
    // UFO: descend. Kart: boost.
    if (isUfoRide()) keys.down = true;
    else keys.boost = true;
    event.preventDefault();
  }
  if (event.code === "Space") {
    // UFO: ascend. Kart: jump.
    keys.jump = true;
    event.preventDefault();
  }
  if (event.code === "KeyR") {
    if(foot.walking && !areas.isInsideDungeon()){
      foot.returnToKart();
      alignOutside();
      event.preventDefault();
      return;
    }
    if (!isUfoRide() && !areas.isInsideDungeon()) {
      input.reset = true;
      event.preventDefault();
    }
  }
  if (event.code === "KeyF" && !isUfoRide()) {
    event.preventDefault();
    switchKart();
  }
  if (event.code === "KeyF" && isUfoRide()) {
    event.preventDefault();
    keys.action = true;
  }
  if (event.code === "KeyC" && !foot.walking && !isUfoRide()) follow.toggleChase();
  if (event.code === "KeyT") cycles.skip();
  if (event.code === "KeyE") {
    tryInteract();
  }
  if (event.code === "KeyV" && !areas.isInsideDungeon()) {
    cycleRideFromUi();
  }
  if (event.code === "KeyL" && !areas.isInsideDungeon()) vehicle.toggleLights();
  const digit = /^Digit([0-4])$/.exec(event.code);
  if (digit) travel(Number(digit[1]) - 1);
});
window.addEventListener("keyup", (event) => {
  setKey(event.code, false);
  if (isShiftKey(event.code)) {
    keys.boost = false;
    keys.down = false;
  }
  if (event.code === "Space") keys.jump = false;
});
window.addEventListener("blur", () => {
  clearKeys();
  follow.releaseLook();
});

hud.time.addEventListener("click", () => cycles.skip());

const syncMusicButton = () => {
  const track = music.track;
  if (hud.menuNowPlaying) {
    if (music.muted) hud.menuNowPlaying.textContent = "Music off";
    else if (music.paused) hud.menuNowPlaying.textContent = track ? `Paused · ${track.title} — ${track.artist}` : "Paused";
    else if (track) hud.menuNowPlaying.textContent = `Now playing · ${track.title} — ${track.artist}`;
    else hud.menuNowPlaying.textContent = "Music ready";
  }
  if (hud.menuMusicPause) {
    hud.menuMusicPause.textContent = music.playing ? "⏸" : "▶";
    hud.menuMusicPause.setAttribute("aria-label", music.playing ? "Pause" : "Play");
    hud.menuMusicPause.title = music.playing ? "Pause" : "Play";
    hud.menuMusicPause.classList.toggle("is-active", music.playing);
  }
  hud.menuMusicOff?.classList.toggle("is-active", music.muted);
};

music.onTrackChange(() => syncMusicButton());

const setMenuOpen = (open) => {
  if (!hud.menu || !hud.menuToggle || !hud.menuPanel) return;
  if (open) {
    clearKeys();
    follow.releaseLook();
    if (isUfoRide()) showMenuPage("controls");
    showControlMode(isUfoRide() ? "air" : "land");
  }
  hud.menu.classList.toggle("is-open", open);
  hud.menuToggle.setAttribute("aria-expanded", String(open));
  if (open) hud.menuPanel.removeAttribute("hidden");
  else hud.menuPanel.setAttribute("hidden", "");
};

const showMenuPage = (page) => {
  for (const tab of document.querySelectorAll(".menu-tab")) {
    const active = tab.dataset.page === page;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  }
  for (const panel of document.querySelectorAll(".menu-page")) {
    panel.classList.toggle("is-active", panel.dataset.page === page);
  }
};

const showControlMode = (mode) => {
  for (const tab of document.querySelectorAll(".menu-subtab")) {
    tab.classList.toggle("is-active", tab.dataset.mode === mode);
  }
  for (const panel of document.querySelectorAll(".menu-mode")) {
    panel.classList.toggle("is-active", panel.dataset.mode === mode);
  }
};

hud.menuToggle?.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  setMenuOpen(!hud.menu.classList.contains("is-open"));
});

hud.menuPanel?.addEventListener("click", (event) => {
  const flightAction = event.target.closest?.("[data-flight]")?.dataset.flight;
  if (flightAction && isUfoRide()) {
    setMenuOpen(false);
    if (flightAction === "kart") cycleRideFromUi();
    if (flightAction === "beam") vehicle.toggleLights();
    if (flightAction === "boost") keys.action = true;
    if (flightAction === "interact") tryInteract();
    return;
  }
  const tab = event.target.closest?.(".menu-tab");
  if (tab?.dataset.page) {
    showMenuPage(tab.dataset.page);
    return;
  }
  const sub = event.target.closest?.(".menu-subtab");
  if (sub?.dataset.mode) showControlMode(sub.dataset.mode);
});

hud.menuMusicPause?.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  music.togglePause().then(syncMusicButton);
});

hud.menuMusicOff?.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  music.turnOff();
  syncMusicButton();
});

hud.menuMusicRestart?.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  music.restart().then(syncMusicButton);
});

hud.menuMusicNext?.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  music.next().then(syncMusicButton);
});

window.addEventListener("pointerdown", (event) => {
  if (!hud.menu?.classList.contains("is-open") || hud.menu.contains(event.target)) return;
  setMenuOpen(false);
});

window.addEventListener(
  "keydown",
  (event) => {
    if (!started || storm.active || event.code !== "Escape" || event.repeat) return;
    const open = hud.menu.classList.contains("is-open");
    if (!open && !isUfoRide()) return;
    setMenuOpen(!open);
    event.preventDefault();
    event.stopImmediatePropagation();
  },
  true
);

function start({ silent = false } = {}) {
  if (started) return;
  started = true;
  hud.intro.classList.add("is-hidden");
  hud.hud.classList.add("is-visible");
  revealTime = 0;
  follow.startIntro();
  if (silent) music.turnOff();
  else music.start().then(syncMusicButton);
  if (mobile.enabled) {
    mobile.show();
  }
}
hud.start.addEventListener("click", () => start());
hud.toast.addEventListener("click", () => {
  if (areas.openPrompt()) return;
  const url = hud.toast.dataset.url;
  if (url) window.open(url, "_blank", "noopener,noreferrer");
});
hud.dialogue.addEventListener("click", () => {
  if (visits.nearby) visits.visitNeighbor();
  else if (atOffice()) enterPost();
  else areas.talk();
});
const setExitChipVisible = (visible) => {
  if (!hud.exitDungeon) return;
  hud.exitDungeon.classList.toggle("is-visible", visible);
  if (visible) hud.exitDungeon.removeAttribute("hidden");
  else hud.exitDungeon.setAttribute("hidden", "");
};

hud.exitDungeon?.addEventListener("click", () => {
  areas.exitHall();
});

const runDungeonTransition = (transition) => {
  if (!hud.dungeonLoader) {
    applyWorldSwitch(transition);
    return;
  }
  if (hud.dungeonLoaderTitle) {
    hud.dungeonLoaderTitle.textContent = transition.inDungeon
      ? (transition.title || "Temple of Tribulations")
      : "Returning to Island";
  }
  if (hud.dungeonLoaderSub) {
    hud.dungeonLoaderSub.textContent = transition.inDungeon
      ? (transition.subtitle || "Summoning Research Sanctuary & Human Form…")
      : "Restoring Island World & Vehicle…";
  }
  if (hud.dungeonLoaderBar) hud.dungeonLoaderBar.style.width = "12%";
  hud.dungeonLoader.classList.add("is-active");
  hud.dungeonLoader.setAttribute("aria-hidden", "false");

  setTimeout(() => {
    if (hud.dungeonLoaderBar) hud.dungeonLoaderBar.style.width = "72%";
    applyWorldSwitch(transition);
  }, 180);

  setTimeout(() => {
    if (hud.dungeonLoaderBar) hud.dungeonLoaderBar.style.width = "100%";
  }, 460);

  setTimeout(() => {
    hud.dungeonLoader.classList.remove("is-active");
    hud.dungeonLoader.setAttribute("aria-hidden", "true");
    if (hud.dungeonLoaderBar) hud.dungeonLoaderBar.style.width = "0%";
  }, 680);
};

const applyWorldSwitch = (transition) => {
  shared.uIndoor.value = transition.inDungeon ? (transition.indoorMode ?? 1) : 0;
  flightInput.reset();
  if (transition.inDungeon) {
    islandRoot.visible = false;
    transition.dungeonGroup.visible = true;
    activeHuman = transition.human;
    activeTemple = transition.temple ?? null;
    activeArcade = transition.arcade ?? null;
    document.body.classList.toggle("market-arcade", !!activeArcade);
    document.body.classList.toggle("observatory", !!activeTemple);
    camera.fov = activeTemple ? 57 : activeArcade ? arcadeFov(camera.aspect) : 40;
    camera.near = activeArcade ? .15 : .5;
    camera.updateProjectionMatrix();
    setExitChipVisible(true);
    follow.setFlyLook(false);
    follow.alignTo(activeHuman.heading);
    follow.enterIndoor();
    follow.snap(activeHuman.position, activeArcade ? 2.45 : 0);
    follow.update(0, activeHuman.position, activeHuman.heading, activeHuman.velocity, { indoor: true, arcade: !!activeArcade });
    hud.toastEyebrow.textContent = transition.toastEyebrow || "Sanctuary Dungeon · Human Form";
    hud.toastName.textContent = transition.title || "Temple of Tribulations";
    hud.toastName.style.color = transition.toastColor || "#ffd23f";
    hud.toastTagline.textContent =
      transition.toastTagline ||
      "WASD walk · Shift sprint · Space jump · Esc to leave. Approach a statue and press E or Click!";
    hud.toast.classList.add("is-visible");
    hud.toast.classList.remove("is-link", "has-progress", "is-story");
    delete hud.toast.dataset.url;
    delete hud.toast.dataset.live;
    toastTimer = 5.5;
    if (activeTemple || activeArcade) {
      hud.toast.classList.remove("is-visible");
      toastTimer = 0;
    }
  } else {
    transition.dungeonGroup.visible = false;
    islandRoot.visible = true;
    activeHuman = null;
    activeTemple = null;
    activeArcade = null;
    camera.near = .5;
    document.body.classList.remove("market-arcade");
    mapLinks.hidden = true;
    document.body.classList.remove("observatory", "revealing");
    camera.zoom = 1;
    camera.fov = 40;
    camera.updateProjectionMatrix();
    setExitChipVisible(false);
    follow.exitIndoor();
    if (transition.returnPose) parkOutside(transition.returnPose);
    else alignOutside();
    follow.shake(0.3);
  }
};

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  if (activeArcade) camera.fov = arcadeFov(camera.aspect);
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const sunOffset = new THREE.Vector3();
const carPoint = new THREE.Vector3();
let lastTime = performance.now();
let elapsed = 0;
let timeLabel = "";
let speedLabel = "";

function tick(now) {
  const dt = Math.min((now - lastTime) / 1000, 1 / 20);
  lastTime = now;
  elapsed += dt;
  shared.uTime.value = elapsed;

  if (chart.active) {
    life.update(elapsed);
    chart.draw();
    requestAnimationFrame(tick);
    return;
  }
  if (visits.active) {
    visits.render(dt,renderer);
    requestAnimationFrame(tick);
    return;
  }
  if (office.active) {
    office.render(dt,renderer);
    requestAnimationFrame(tick);
    return;
  }
  if (storm.active) {
    storm.update(dt);
    renderer.render(scene,camera);
    requestAnimationFrame(tick);
    return;
  }
  cycles.update(dt);

  const inDungeon = areas.isInsideDungeon();

  if (started) {
    syncInputFromKeys();
    keys.action = false;
    if (inDungeon) {
      if (mobile.enabled && (activeTemple || (activeArcade && !activeArcade.playing))) {
        mobile.show();
        mobile.applyTo(input);
        if (input.steerAxis > .15) input.right = true;
        if (input.steerAxis < -.15) input.left = true;
      } else if (mobile.enabled) mobile.hide();
      follow.setFlyLook(false);
      areas.updateDungeonPlayer(dt, input, follow.lookHeading());
      input.reset = false;
    } else if(foot.walking) {
      if(mobile.enabled){
        mobile.show();
        mobile.applyTo(input);
        if(input.steerAxis>.15) input.right=true;
        if(input.steerAxis<-.15) input.left=true;
      }
      const steps=dt>1/50?2:1;
      for(let i=0;i<steps;i++)foot.update(dt/steps,input,follow.lookHeading());
      letters.collide(foot.actor.position,foot.actor.velocity,.55);
      input.reset=false;
    } else {
      const flying = vehicle.ride.id === "ufo";
      if (flying) {
        mobile.hide();
        flightInput.applyTo(input);
      } else if (mobile.enabled) {
        mobile.show();
        mobile.applyTo(input);
      }
      const steps = dt > 1 / 50 ? 2 : 1;
      follow.setFlyLook(flying);
      const look = {
        heading: follow.lookHeading(),
        turnCamera: (delta) => follow.nudgeYaw(delta),
      };
      for (let s = 0; s < steps; s++) {
        vehicle.update(dt / steps, input, look);
        input.reset = false;
      }
      if (vehicle.state.impact > 4) follow.shake(vehicle.state.impact * 0.035);
      const letterImpact = flying ? 0 : letters.collide(vehicle.position, vehicle.velocity, vehicle.radius);
      if (letterImpact > 3) follow.shake(letterImpact * 0.03);
    }
  }
  if (!inDungeon) {
    letters.update(dt, isUfoRide() && vehicle.lights ? vehicle.position : null);
    particles.update(dt);
    life.update(elapsed);
    props.update(dt, elapsed, shared.uNight.value);
  }
  const area = areas.update(dt, elapsed, foot.actor.position);
  const canEnter = started && !inDungeon && !activeHuman && !hud.menu.classList.contains("is-open");
  visits.approach(foot.actor.position,dt,canEnter);
  if (visits.active) {
    visits.render(dt,renderer);
    requestAnimationFrame(tick);
    return;
  }
  if (canEnter && areas.crossedDoor) {
    clearKeys();
    if (areas.crossedDoor === postArea) enterPost();
    else areas.openPrompt();
  }
  const transition = started ? areas.takeTeleport?.() : null;
  if (transition) {
    runDungeonTransition(transition);
  }
  const opened = started ? areas.takeOpened() : null;
  const prompt = started ? areas.socialState() : null;
  let talk = started ? areas.talkState() : null;
  if (visits.nearby) {
    talk = { name:visits.nearby.place, prompt:true,
      hint:"Visit "+visits.nearby.name+"  ·  "+(mobile.enabled?"Approach or tap":"Approach or press E") };
  } else if (atOffice()) {
    talk = {name:postArea.name, prompt:true, hint:mobile.enabled?"Approach the doors or tap":"Approach the doors or press E"};
  }
  hud.dialogue.classList.toggle("post-door", !!visits.nearby || atOffice());
  if (talk) {
    hud.dialogueName.textContent = talk.name;
    hud.dialogueLine.textContent = talk.prompt ? "" : talk.line;
    hud.dialogueHint.textContent = talk.hint || "E to talk";
    hud.dialogue.classList.add("is-visible");
  } else {
    hud.dialogue.classList.remove("is-visible");
  }
  if (area !== currentArea && !inDungeon) {
    currentArea = area;
    if (area && started && !opened && !prompt && !((area.id === "market" || area===postArea) && talk)) {
      hud.toastEyebrow.textContent = "Now arriving";
      hud.toastName.textContent = area.name;
      hud.toastName.style.color = area.color;
      hud.toastTagline.textContent = area.tagline;
      hud.toast.classList.add("is-visible");
      hud.toast.classList.remove("is-link", "has-progress", "is-story");
      delete hud.toast.dataset.url;
      hud.toast.removeAttribute("title");
      toastTimer = 3.5;
    }
  }
  if (rideToast) {
    hud.toastEyebrow.textContent = "Now riding";
    hud.toastName.textContent = rideToast.name;
    hud.toastName.style.color = rideToast.color;
    hud.toastTagline.textContent = "WASD drive · Shift boost · Space jump · V switch";
    hud.toast.classList.add("is-visible");
    hud.toast.classList.remove("is-link", "has-progress", "is-story");
    delete hud.toast.dataset.url;
    hud.toast.removeAttribute("title");
    toastTimer = 2.4;
    rideToast = null;
  }
  const hideToast = () => {
    hud.toast.classList.remove("is-visible", "is-link", "has-progress", "is-story");
    delete hud.toast.dataset.url;
    delete hud.toast.dataset.live;
    hud.toast.removeAttribute("title");
  };

  if (opened) {
    hud.toastEyebrow.textContent = "Opening";
    hud.toastName.textContent = opened.name;
    hud.toastName.style.color = opened.color;
    hud.toastTagline.textContent = activeTemple ? "Open again in a new tab" : opened.blocked ? "Click to open" : "See you over there";
    hud.toast.dataset.url = opened.url;
    delete hud.toast.dataset.live;
    hud.toast.title = "Click to open in a new tab";
    hud.toast.classList.add("is-visible", "is-link");
    hud.toast.classList.remove("has-progress", "is-story");
    toastTimer = opened.blocked ? 6 : 2.6;
  } else if (prompt) {
    hud.toastEyebrow.textContent = prompt.project
      ? (mobile.enabled ? "Constellation lit" : "Constellation lit  ·  E to open")
      : "Click the box or press E to open";
    hud.toastName.textContent = prompt.name;
    hud.toastName.style.color = prompt.color;
    hud.toastTagline.textContent = prompt.bio || "Opens in a new tab";
    hud.toast.dataset.url = prompt.url;
    hud.toast.dataset.live = "1";
    hud.toast.title = "Click to open in a new tab";
    hud.toast.classList.add("is-visible", "is-link");
    hud.toast.classList.toggle("is-story", Boolean(prompt.bio));
    hud.toast.classList.remove("has-progress");
    toastTimer = 0;
  } else {
    if (hud.toast.dataset.live) {
      hideToast();
      toastTimer = 0;
    } else if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) hideToast();
    }
  }

  if (revealTime >= 0) {
    revealTime += dt;
    const t = Math.min(1, revealTime / 3.4);
    shared.uRevealRadius.value = 5 + Math.pow(t, 1.5) * 560;
    if (t >= 1) revealTime = -1;
  }

  const activeTarget = inDungeon && activeHuman ? activeHuman : foot.actor;
  const onFoot=foot.walking && !inDungeon;
  rideButton.hidden=!canEnter || isUfoRide() || (onFoot && !foot.nearKart()) || office.active;
  const rideLabel=onFoot?"Drive kart":"Step out";
  if(rideButton.lastElementChild.textContent!==rideLabel) rideButton.lastElementChild.textContent=rideLabel;
  hud.hud.classList.toggle("on-foot",onFoot);
  follow.update(dt, activeTarget.position, activeTarget.heading, activeTarget.velocity, {
    soar: !inDungeon && vehicle.ride?.id === "ufo",
    walking:onFoot,
    arrival:onFoot ? 1-THREE.MathUtils.smoothstep(
      Math.hypot(activeTarget.position.x-spawnPoint.x,activeTarget.position.z-spawnPoint.z),2,13
    ) : 0,
    groundHeight: cameraFloor,
    indoor: inDungeon,
    temple: !!activeTemple,
    arcade: !!activeArcade,
    override: activeTemple ? activeTemple.camera() : inDungeon ? areas.getCameraOverride?.() : null,
  });
  activeArcade?.setVisibility(camera);
  if (activeTemple) {
    activeTemple.setVisibility(camera);
    updateAtlas(activeTemple, !!(prompt || opened));
  }
  sky.mesh.position.copy(camera.position);

  carPoint.copy(activeTarget.position);
  if (!inDungeon) grass.update(carPoint, carPoint);
  sunOffset.copy(shared.uSunDirection.value).multiplyScalar(140);
  sun.target.position.set(Math.round(carPoint.x), Math.round(carPoint.y), Math.round(carPoint.z));
  sun.position.copy(sun.target.position).add(sunOffset);

  const label = cycles.name;
  if (label !== timeLabel) {
    timeLabel = label;
    hud.time.textContent = label;
  }
  const speedVal = activeTarget.speed;
  const speed = `${Math.round(speedVal * 3.6)}`;
  if (speed !== speedLabel) {
    speedLabel = speed;
    hud.speed.textContent = speed;
  }

  if (!inDungeon && !isUfoRide()) {
    minimap.draw(foot.actor.position, foot.actor.heading, 0, currentArea);
  }

  hud.hud.classList.toggle("airborne", started && isUfoRide());
  storm.updateGate(elapsed, started && !inDungeon && isUfoRide() && !hud.menu?.classList.contains("is-open"));
  if (storm.active) {
    hideToast();
    toastTimer=0;
    revealTime=-1;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

// A shareable entrance to the hall. Default visits still start on the island.
const arcadeEntry = document.documentElement.classList.contains("arcade-entry");
const doorstep = visits.find(new URLSearchParams(location.search).get("visit"));
if (doorstep) {
  start({silent:true});
  follow.state.intro=0;
  shared.uRevealRadius.value=1200;
  revealTime=-1;
  parkOutside({...doorstep.at(doorstep.threshold+7.5),heading:doorstep.heading},true);
} else if (document.documentElement.classList.contains("lumen-entry")) {
  start({silent:true});
  follow.state.intro=0;
  shared.uRevealRadius.value=1200;
  revealTime=-1;
  chart.show();
} else if (document.documentElement.classList.contains("post-entry")) {
  start({silent:true});
  travel(areas.areas.indexOf(postArea));
  follow.state.intro=0;
  shared.uRevealRadius.value=600;
  revealTime=-1;
  enterPost();
} else if (document.documentElement.classList.contains("storm-entry")) {
  // Shareable approach. The normal route still requires finding and entering the cloud.
  start({silent:true});
  cycleRideFromUi();
  rideToast=null;
  const view=new URLSearchParams(location.search).get("godstorm");
  const falls=view==="falls";
  if(view==="bank"){
    // Look across the upper river from the end of the west road.
    const end=features.roads.falls.at(-1);
    vehicle.teleport(end.x-3,end.z,-Math.PI/2);
    vehicle.position.y=end.y+3.2;
    follow.state.phi=follow.state.targetPhi=1.18;
    follow.state.radius=follow.state.targetRadius=21;
  }else if(view==="lake" || view==="north"){
    const {x,y,z}=view==="north" ? features.northLake : features.lake;
    vehicle.teleport(x-7,z+10,Math.PI);
    vehicle.position.y=y+14;
    follow.state.phi=follow.state.targetPhi=.81;
  }else{
    // Spawn inside the existing gate to preview combat without changing the island route.
    const approach=view==="fight"?0:falls?7:25;
    vehicle.teleport(GATE.x+(falls?6:0),GATE.z+approach,Math.PI);
    vehicle.position.y=falls?12:GATE.y;
    follow.state.phi=follow.state.targetPhi=falls?1.52:1.46;
  }
  follow.alignTo(vehicle.heading);
  follow.snap(vehicle.position);
  follow.update(0,vehicle.position,vehicle.heading,vehicle.velocity,{soar:true});
  shared.uRevealRadius.value=600;
  revealTime=-1;
} else if (arcadeEntry || document.documentElement.classList.contains("temple-entry")) {
  start({silent:true});
  travel(areas.areas.findIndex(a => a.id === (arcadeEntry ? "market" : "isle")));
  areas.update(0, 0, foot.actor.position);
  areas.openPrompt();
  const arrival = areas.takeTeleport();
  if (arrival) applyWorldSwitch(arrival);
} else {
  follow.update(0, foot.actor.position, foot.actor.heading, foot.actor.velocity,{walking:true});
}
renderer.compile(scene, camera);
requestAnimationFrame((now) => {
  lastTime = now;
  tick(now);
});

if (import.meta.env.DEV) {
  window.__island = { vehicle, follow, cycles, terrain, shared, start, input, travel, camera, areas, render: () => renderer.render(scene, camera) };
}
