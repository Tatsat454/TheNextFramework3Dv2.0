import * as THREE from "three";
import { damp } from "./noise.js";

export function createFollowCamera(camera, domElement) {
  const rideFov = camera.fov;
  const focus = new THREE.Vector3();
  const smoothedFocus = new THREE.Vector3();
  const lookAhead = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const shakeOffset = new THREE.Vector3();
  let doorway = null;
  const state = {
    theta: 0.62,
    phi: 1.25,
    radius: 26,
    targetTheta: 0.62,
    targetPhi: 1.25,
    targetRadius: 26,
    chase: false,
    chaseTheta: 0,
    shake: 0,
    intro: 0,
    introDuration: 3.2,
    dragging: false,
    lastX: 0,
    lastY: 0,
    idle: 0,
    flyLook: false,
    pointerId: null,
  };

  const look = (dx, dy) => {
    state.targetTheta -= dx * 0.006;
    // Allow looking further up indoors/outdoors (was capped too low for dungeon ceilings)
    state.targetPhi = THREE.MathUtils.clamp(state.targetPhi - dy * 0.0045, 0.28, state.flyLook ? 1.79 : 1.52);
    state.idle = 0;
  };

  const releaseLook = () => {
    const id = state.pointerId;
    state.pointerId = null;
    state.dragging = false;
    if (id != null && domElement.hasPointerCapture(id)) domElement.releasePointerCapture(id);
  };

  // One finger owns the orbit. Stick and altitude touches stay independent.
  domElement.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || state.dragging) return;
    if (!state.flyLook) state.chase = false;
    state.dragging = true;
    state.pointerId = event.pointerId;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    domElement.setPointerCapture(event.pointerId);
  });

  domElement.addEventListener("pointermove", (event) => {
    if (state.pointerId !== event.pointerId) return;
    look(event.clientX - state.lastX, event.clientY - state.lastY);
    state.lastX = event.clientX;
    state.lastY = event.clientY;
  });
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
    domElement.addEventListener(type, event => {
      if (state.pointerId === event.pointerId) releaseLook();
    });
  }
  domElement.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      state.targetRadius = THREE.MathUtils.clamp(state.targetRadius * Math.exp(event.deltaY * 0.0012), 12, 70);
    },
    { passive: false }
  );

  return {
    state,
    toggleChase() {
      state.chase = !state.chase;
    },
    setFlyLook(on) {
      if (state.flyLook === on) return;
      releaseLook();
      state.flyLook = on;
    },
    releaseLook,
    setDoorway(pose) {
      doorway = pose.clearance ? pose : null;
      if (!doorway) return;
      state.intro = 0;
      state.chase = false;
      state.phi = state.targetPhi = 1.25;
    },
    alignTo(heading) {
      const theta = heading + Math.PI;
      state.targetTheta = theta;
      state.theta = theta;
      state.chaseTheta = theta;
    },
    enterIndoor() {
      state.intro = 0;
      // Start over-the-shoulder close; walking will ease the camera out.
      state.targetRadius = 18;
      state.radius = 4.1;
      state.targetPhi = 1.08;
      state.phi = 1.08;
    },
    exitIndoor() {
      state.targetRadius = 26;
      state.radius = 26;
      state.targetPhi = 1.25;
      state.phi = 1.25;
    },
    nudgeYaw(delta) {
      state.targetTheta += delta;
      state.theta += delta;
      state.chaseTheta += delta;
    },
    lookHeading() {
      if (state.inShot || state.flyLook || state.walking) return state.theta - Math.PI;
      return Math.atan2(smoothedFocus.x - camera.position.x, smoothedFocus.z - camera.position.z);
    },
    shake(amount) {
      state.shake = Math.min(1.4, state.shake + amount);
    },
    startIntro() {
      state.intro = 0.0001;
    },
    snap(target, height = 0) {
      focus.copy(target);
      focus.y += height;
      smoothedFocus.copy(focus);
      offset.setFromSphericalCoords(state.radius, state.phi, state.theta);
      camera.position.copy(smoothedFocus).add(offset);
    },
    update(dt, target, heading, velocity, options = {}) {
      // Preserve the horizontal view in the side panel. Interior cameras
      // own their lenses, and boarding restores the original driving lens.
      if(!options.indoor && (options.walking || state.walking)) {
        const walkFov=THREE.MathUtils.radToDeg(2*Math.atan(.66/camera.aspect));
        const fov=options.walking ? THREE.MathUtils.clamp(walkFov,rideFov,80) : rideFov;
        if(camera.fov!==fov){
          camera.fov=fov;
          camera.updateProjectionMatrix();
        }
      }
      state.walking=!!options.walking;
      lookAhead.set(velocity.x * (options.indoor ? 0.12 : 0.32), 0, velocity.y * (options.indoor ? 0.12 : 0.32));
      if(options.walking) lookAhead.multiplyScalar(.27);
      lookAhead.clampLength(0, options.soar ? 2 : options.indoor ? 1.8 : 7);
      focus.copy(target).add(lookAhead);
      focus.y += options.temple ? 2.55 : options.arcade ? 2.45 : options.indoor ? 1.55 : options.soar ? 0.4 : options.walking ? 1.55 : 1.2;
      smoothedFocus.x = damp(smoothedFocus.x, focus.x, options.soar ? 13 : options.indoor ? 10 : 5, dt);
      smoothedFocus.y = damp(smoothedFocus.y, focus.y, options.soar ? 11 : options.indoor ? 8 : 3, dt);
      smoothedFocus.z = damp(smoothedFocus.z, focus.z, options.soar ? 13 : options.indoor ? 10 : 5, dt);

      let theta;
      let phi;
      let radius;
      if (options.indoor) {
        state.theta = damp(state.theta, state.targetTheta, 10, dt);
        // Free vertical look — previous 0.95–1.35 clamp locked the camera height
        state.phi = damp(state.phi, THREE.MathUtils.clamp(state.targetPhi, 0.42, 1.5), 10, dt);
        const speed = Math.hypot(velocity.x, velocity.y);
        const walkOut = THREE.MathUtils.smoothstep(speed, 0.35, 5.2);
        // Idle/enter: close (~4). Walking: pull out (~11). Wheel still nudges within range.
        const wheelT = THREE.MathUtils.clamp((state.targetRadius - 12) / 58, 0, 1);
        const speedRadius = THREE.MathUtils.lerp(4.0, 11.2, walkOut);
        const indoorTargetRadius = THREE.MathUtils.clamp(speedRadius + (wheelT - 0.35) * 5.5, 3.6, 13.5);
        state.radius = damp(state.radius, indoorTargetRadius, 5.5, dt);
        theta = state.theta;
        phi = state.phi;
        radius = state.radius;
        if (options.temple) {
          radius = 7.6 + (wheelT - .103) * 4 + walkOut * .55;
          phi = THREE.MathUtils.clamp(phi + .32, .77, 1.66);
        } else if (options.arcade) {
          radius = 6.7 + (wheelT-.103)*3.3 + walkOut*.32;
          phi = THREE.MathUtils.clamp(phi+.36,.79,1.71);
        }
      } else if(options.walking) {
        state.theta=damp(state.theta,state.targetTheta,12,dt);
        state.phi=damp(state.phi,state.targetPhi,10,dt);
        // Frame the whole wordmark on arrival, then settle behind the walker.
        const portrait=THREE.MathUtils.clamp(20/camera.aspect-26,0,13);
        const distance=THREE.MathUtils.clamp(state.targetRadius*.37,5.4,16)+(options.arrival??0)*(6.5+portrait);
        state.radius=damp(state.radius,distance+Math.min(.85,velocity.length()*.08),6,dt);
        theta=state.theta;
        phi=state.phi;
        radius=state.radius;
      } else if (options.soar) {
        // Keep the horizon level while the saucer banks independently.
        state.theta = damp(state.theta, state.targetTheta, 15, dt);
        state.phi = damp(state.phi, state.targetPhi, 15, dt);
        state.radius = damp(state.radius, state.targetRadius, 6, dt);
        theta = state.theta;
        phi = state.phi;
        radius = state.radius;
      } else if (state.chase && !state.dragging) {
        state.chaseTheta = damp(state.chaseTheta, heading + Math.PI, 3.5, dt);
        theta = state.chaseTheta;
        phi = 1.2;
        radius = 15;
      } else {
        // Kart default: click-drag orbit
        state.chaseTheta = heading + Math.PI;
        state.theta = damp(state.theta, state.targetTheta, 6, dt);
        state.phi = damp(state.phi, state.targetPhi, 6, dt);
        state.radius = damp(state.radius, state.targetRadius, 6, dt);
        theta = state.theta;
        phi = state.phi;
        radius = state.radius;
      }

      if (state.intro > 0) {
        state.intro += dt;
        const t = Math.min(1, state.intro / state.introDuration);
        const ease = 1 - Math.pow(1 - t, 3);
        theta += (1 - ease) * -1.6;
        phi += (1 - ease) * -0.55;
        radius += (1 - ease) * 120;
        if (t >= 1) state.intro = 0;
      }

      state.viewTheta = theta;
      offset.setFromSphericalCoords(radius, phi, theta);
      // When facing away from an exit, a normal chase orbit would start
      // inside the building. Stop short of its front and ease out as we leave.
      if (doorway && !options.indoor) {
        const dx = smoothedFocus.x - doorway.x, dz = smoothedFocus.z - doorway.z;
        const nx = Math.sin(doorway.heading), nz = Math.cos(doorway.heading);
        const space = doorway.clearance + dx * nx + dz * nz;
        const behind = -(offset.x * nx + offset.z * nz);
        if (space > state.targetRadius || Math.abs(dx * nz - dz * nx) > 10 || space < 0) {
          doorway = null;
        } else if (behind > space) {
          offset.multiplyScalar(space / behind);
          state.radius = offset.length();
        }
      }
      camera.position.copy(smoothedFocus).add(offset);
      if (!options.indoor && options.groundHeight) {
        const floor = options.groundHeight(camera.position.x,camera.position.z);
        camera.position.y = Math.max(camera.position.y, floor + 1.3);
      } else if (options.temple) {
        const horizontal = Math.hypot(camera.position.x,camera.position.z);
        if (horizontal > 17.6) {
          camera.position.x *= 17.6 / horizontal;
          camera.position.z *= 17.6 / horizontal;
        }
      } else if (options.arcade) {
        // Shorten along the orbit ray so the camera never enters the dispensers or the glass.
        const delta = offset;
        let fraction = 1;
        for (const [axis,min,max] of [["x",-11.05,11.05],["z",-12.98,6.38],["y",.95,9.55]]) {
          const d = delta[axis];
          if (Math.abs(d) < .001) continue;
          fraction = Math.min(fraction, ((d>0 ? max : min)-smoothedFocus[axis])/d);
        }
        camera.position.copy(smoothedFocus).addScaledVector(offset, Math.max(.05,fraction));
      } else if (options.indoor) {
        camera.position.x = THREE.MathUtils.clamp(camera.position.x, -12.8, 12.8);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, -14.6, 14.6);
        camera.position.y = THREE.MathUtils.clamp(camera.position.y, 1.15, 12.5);
      }

      state.shake = damp(state.shake, 0, 5, dt);
      if (state.shake > 0.01) {
        shakeOffset.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(state.shake * 0.9);
        camera.position.add(shakeOffset);
      }

      state.inShot = !!options.override?.direct;
      if (state.inShot) {
        const { position, lookAt, handoff } = options.override;
        camera.position.lerp(position, 1 - handoff);
        camera.lookAt(focus.copy(lookAt).lerp(smoothedFocus, handoff));
        return;
      }
      if (options.override) {
        state.overrideActive = true;
        state.overrideBlend = damp(state.overrideBlend ?? 0, 1, options.override.speed ?? 5.5, dt);
        if (!state.overridePos) {
          state.overridePos = new THREE.Vector3();
          state.overrideLook = new THREE.Vector3();
        }
        state.overridePos.copy(options.override.position);
        state.overrideLook.copy(options.override.lookAt);
      } else if (state.overrideActive) {
        state.overrideBlend = damp(state.overrideBlend, 0, 5.5, dt);
        if (state.overrideBlend < 0.005) {
          state.overrideActive = false;
          state.overrideBlend = 0;
        }
      }

      if (state.overrideActive && state.overrideBlend > 0) {
        camera.position.lerp(state.overridePos, state.overrideBlend);
        smoothedFocus.lerp(state.overrideLook, state.overrideBlend);
      }

      camera.lookAt(smoothedFocus);
    },
  };
}
