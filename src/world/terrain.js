import * as THREE from "three";
import { createNoise2D, fbm, mulberry32, smoothstep, lerp } from "./noise.js";
import { createStylizedMaterial, shared } from "./shading.js";
import { WORLD_SIZE } from "./layout.js";
import { landmarks, shoreField, ribbon, watercourses, carveWater, carveLake } from "./lumen.js";
export { WORLD_SIZE };

export const GRID = 641;
export const SEA_FLOOR = -9;
export const BEACH_TOP = 1.9;
const TERRACE = 2.7;

function gauss(x, z, cx, cz, sigma) {
  const dx = x - cx;
  const dz = z - cz;
  return Math.exp(-(dx * dx + dz * dz) / (2 * sigma * sigma));
}

function terrace(h) {
  if (h < BEACH_TOP) return h;
  const t = (h - BEACH_TOP) / TERRACE;
  const level = Math.floor(t);
  const frac = t - level;
  return BEACH_TOP + (level + smoothstep(0.66, 0.9, frac)) * TERRACE;
}

export function createTerrain() {
  const random = mulberry32(20261026);
  const warp = createNoise2D(random), hillNoise = createNoise2D(random);
  const half = WORLD_SIZE/2, cell=WORLD_SIZE/(GRID-1), count=GRID*GRID;
  const features=landmarks();
  const {areas,spawn,lighthouse}=features;
  const shore=shoreField(GRID);
  const road=ribbon(GRID,features.paths,18);
  const channels=ribbon(GRID,watercourses(features),16);
  const zones=[
    { ...spawn, radius:13, fade:14, height:10 },
    { ...lighthouse, radius:6, fade:6, height:3.6 },
    ...areas.map(a=>({...a,radius:a.radius+1,fade:a.id==="isle"?21:12}))
  ];

  function landscape(x,z,edge){
    const d=edge+warp(x*.061,z*.061)*1.24+warp(x*.023,z*.023)*2.24;
    if(d<0) return Math.max(SEA_FLOOR,d*.52);
    const west=1-smoothstep(-197,-70,x), north=1-smoothstep(-36,88,z);
    const east=smoothstep(83,186,x), field=1-smoothstep(-105,10,z);
    const ridge=gauss(x,z,-99,-131,62)*22+gauss(x,z,-163,-59,48)*7;
    const rough=fbm(hillNoise,x*.014,z*.014,3)*3.75;
    const land=8.8+west*north*10+ridge+field*east*8.8+gauss(x,z,-39,-241,41)*13
      +gauss(x,z,-26,127,31)*5+rough-4*smoothstep(94,186,z)-6.2*east*(1-field);
    const cliffs=Math.min(1,west*north+.75*gauss(x,z,1,123,41)+.54*field);
    const beach=lerp(9,3,cliffs);
    const upland=lerp(land,terrace(land),.38+.52*cliffs);
    return lerp(Math.min(1.85,d*.29),Math.max(1.9,upland),smoothstep(beach-2,beach+lerp(21,5,cliffs),d));
  }

  const gardenArea = areas.find((a) => a.id === "garden");
  const gardenScale = 1.25;
  const gardenRy = gardenArea ? Math.atan2(-gardenArea.direction.x, -gardenArea.direction.z) : 0;
  const gardenCos = Math.cos(gardenRy);
  const gardenSin = Math.sin(gardenRy);

  const heights = new Float32Array(count);
  const pathMask = new Float32Array(count);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const index = j * GRID + i;
      const x = -half + i * cell;
      const z = -half + j * cell;
      const distance=road.gap[index];
      const onPath=1-smoothstep(2.55,4.25,distance);
      let h=landscape(x,z,shore[index]);
      if(channels.gap[index]<15) {
        // At a sharp drop the grid interpolates over the lip. Recess the
        // bed there to keep rock from poking through the moving curtain.
        const drop=Math.abs(channels.level[index+GRID]-channels.level[index-GRID]);
        const recess=smoothstep(1,4,drop)*(1-smoothstep(3.5,6,channels.gap[index]));
        h=carveWater(h,channels.gap[index],channels.level[index]-recess*1.8);
      }
      if(distance<17) {
        // A road's wide shoulder can cut through the lip of an elevated
        // river. Keep the channel intact and blend back to the roadbed.
        const shoulder=(1-smoothstep(4.85,17,distance))*smoothstep(4.5,10.5,channels.gap[index]);
        h=lerp(h,road.level[index],shoulder);
      }
      for(const zone of zones){
        const d2=(x-zone.x)**2+(z-zone.z)**2;
        if(d2<(zone.radius+zone.fade)**2){
          h=lerp(h,zone.height,1-smoothstep(zone.radius,zone.radius+zone.fade,Math.sqrt(d2)));
        }
      }
      if (gardenArea && Math.abs(x-gardenArea.x)<35 && Math.abs(z-gardenArea.z)<35) {
        const gdx = (x - gardenArea.x) / gardenScale;
        const gdz = (z - gardenArea.z) / gardenScale;
        const lx = gdx * gardenCos - gdz * gardenSin;
        const lz = gdx * gardenSin + gdz * gardenCos;
        // Carve a large, organic, natural lagoon around the Lotus Garden (no square edges!)
        const noiseWarp =
          hillNoise(x * 0.065 + 19, z * 0.065 - 11) * 0.18 +
          hillNoise(x * 0.14 - 7, z * 0.14 + 5) * 0.08;
        const ellipDist = Math.hypot(lx / 19.5, (lz - 1.2) / 15.5) + noiseWarp;
        let pondMask = 1 - smoothstep(0.68, 1.02, ellipDist);
        if (pondMask > 0) {
          // Keep a natural rounded dry-land peninsula where the road meets the foreground bridge
          const bridgeRampDist = Math.hypot((lx - 6.2) / 4.2, (lz - 11.8) / 3.8);
          const arrivalDist = Math.hypot(lx / 5.8, (lz - 16.0) / 4.8);
          const keepDry = Math.max(
            1 - smoothstep(0.62, 1.05, bridgeRampDist),
            1 - smoothstep(0.62, 1.05, arrivalDist),
            onPath * smoothstep(9.0, 12.2, lz)
          );
          pondMask *= 1 - Math.min(1, keepDry);
          h = lerp(h, -2.65, pondMask);
        }
      }
      heights[index] = h;
      pathMask[index] = onPath;
    }
  }

  carveLake(GRID,heights,channels,features.lake);
  carveLake(GRID,heights,channels,features.northLake);

  const heightAtIndex = (i, j) => heights[Math.min(GRID - 1, Math.max(0, j)) * GRID + Math.min(GRID - 1, Math.max(0, i))];
  const normals = new Float32Array(3*count);
  const grass = new Float32Array(count);
  const slope = new Float32Array(count);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const index = j * GRID + i;
      const nx = (heightAtIndex(i - 1, j) - heightAtIndex(i + 1, j)) / (2 * cell);
      const nz = (heightAtIndex(i, j - 1) - heightAtIndex(i, j + 1)) / (2 * cell);
      const ny = 1 / Math.hypot(nx, 1, nz);
      // Reuse the centered gradient at tile edges, including on the coast.
      normals[index*3] = nx*ny;
      normals[index*3+1] = ny;
      normals[index*3+2] = nz*ny;
      slope[index] = 1 - ny;
      const x = -half + i * cell;
      const z = -half + j * cell;
      const h = heights[index];
      const patch = 0.82 + 0.18 * hillNoise(x * 0.07 + 40, z * 0.07);
      let pad = 0;
      for (const area of areas) {
        pad = Math.max(pad, 1 - smoothstep(area.radius - 0.5, area.radius + 0.6, Math.hypot(x - area.x, z - area.z)));
      }
      if (channels.gap[index]<5.6) pad=1;
      grass[index] = Math.min(1, smoothstep(BEACH_TOP - 0.1, BEACH_TOP + 0.7, h) * (1 - smoothstep(0.18, 0.32, slope[index])) * (1 - pathMask[index]) * (1 - pad) * patch);
    }
  }

  const sample = (array, x, z) => {
    const fx = (x + half) / cell;
    const fz = (z + half) / cell;
    if (fx < 0 || fz < 0 || fx >= GRID - 1 || fz >= GRID - 1) return array === heights ? SEA_FLOOR : 0;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const tx = fx - i;
    const tz = fz - j;
    const a = array[j * GRID + i];
    const b = array[j * GRID + i + 1];
    const c = array[(j + 1) * GRID + i];
    const d = array[(j + 1) * GRID + i + 1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  };

  const heightAt = (x, z) => sample(heights, x, z);
  const grassAt = (x, z) => sample(grass, x, z);
  const pathAt = (x, z) => sample(pathMask, x, z);
  const slopeAt = (x, z) => sample(slope, x, z);
  const gradientAt = (x, z, out = new THREE.Vector2()) => {
    const e = 0.6;
    out.set((heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e));
    return out;
  };

  const data = new Uint16Array(count * 4);
  for (let index = 0; index < count; index++) {
    data[index * 4] = THREE.DataUtils.toHalfFloat(heights[index]);
    data[index * 4 + 1] = THREE.DataUtils.toHalfFloat(grass[index]);
    data[index * 4 + 2] = THREE.DataUtils.toHalfFloat(pathMask[index]);
    data[index * 4 + 3] = THREE.DataUtils.toHalfFloat(slope[index]);
  }
  const texture = new THREE.DataTexture(data, GRID, GRID, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  shared.uTerrainData.value = texture;
  shared.uWorldSize.value = WORLD_SIZE;
  shared.uGrid.value = GRID;

  const positions = new Float32Array(count * 3);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const index = j * GRID + i;
      positions[index * 3] = -half + i * cell;
      positions[index * 3 + 1] = heights[index];
      positions[index * 3 + 2] = -half + j * cell;
    }
  }
  const positionAttribute=new THREE.BufferAttribute(positions,3);
  const normalAttribute=new THREE.BufferAttribute(normals,3);

  const material = createStylizedMaterial({
    fragmentMain: /* glsl */ `
      vec4 data = terrainData(vWorldPosition.xz);
      float h = vWorldPosition.y;
      vec2 xz = vWorldPosition.xz;
      float edgeNoise = snoise(xz * 0.35) * 0.08;
      vec3 sand = mix(uSandWet, uSand, smoothstep(0.1, 1.0, h));
      sand *= 0.97 + 0.05 * snoise(xz * vec2(0.5, 1.3));
      float strata = smoothstep(0.46, 0.54, fract(h * 0.16 + snoise(xz * 0.05) * 0.3));
      vec3 rock = mix(uRockDark, uRock, strata);
      float highland = smoothstep(1.9, 2.6, h + edgeNoise * 4.0);
      vec3 base = mix(sand, mix(uDirt, rock, 0.55), highland);
      base = mix(base, grassColor(xz) * 0.84, smoothstep(0.4, 0.48, data.g + edgeNoise));
      float dirt = smoothstep(0.4, 0.5, data.b + edgeNoise);
      base = mix(base, uDirt * (0.95 + 0.07 * snoise(xz * 0.45)), dirt);
      float rockMix = (1.0 - smoothstep(0.72, 0.78, normal.y + edgeNoise)) * highland;
      rock = mix(rock,vec3(.56,.295,.165)*(.85+.21*strata),smoothstep(13.,34.,h));
      base = mix(base, rock, rockMix);
      outColor = stylize(base, normal, vWorldPosition, 0.0, shadowMask);
    `,
  });

  // Share normals at the seams. Only visible patches submit triangles, and
  // the water shader can read sea-floor depth without drawing submerged tiles.
  const mesh=new THREE.Group();
  mesh.name="Lumen Isle";
  const block=80;
  for(let j=0;j<GRID-1;j+=block)for(let i=0;i<GRID-1;i+=block){
    const faces=[];
    let min=Infinity,max=-Infinity;
    for(let z=j;z<j+block;z++)for(let x=i;x<i+block;x++){
      const a=z*GRID+x,b=a+1,c=a+GRID,d=c+1;
      const high=Math.max(heights[a],heights[b],heights[c],heights[d]);
      if(high<-.35) continue;
      min=Math.min(min,heights[a],heights[b],heights[c],heights[d]);
      max=Math.max(max,high);
      faces.push(a,c,b,b,c,d);
    }
    if(!faces.length)continue;
    const tile=new THREE.BufferGeometry();
    tile.setAttribute("position",positionAttribute);
    tile.setAttribute("normal",normalAttribute);
    tile.setIndex(faces);
    tile.boundingBox=new THREE.Box3(new THREE.Vector3(i*cell-half,min,j*cell-half),
      new THREE.Vector3((i+block)*cell-half,max,(j+block)*cell-half));
    tile.boundingSphere=tile.boundingBox.getBoundingSphere(new THREE.Sphere());
    const patch=new THREE.Mesh(tile,material);
    patch.receiveShadow=patch.castShadow=true;
    mesh.add(patch);
  }

  return {
    mesh,
    texture,
    heightAt,
    grassAt,
    pathAt,
    slopeAt,
    gradientAt,
    features,
    streamAt: (x,z)=>sample(channels.gap,x,z)<6,
    waterAt: (x,z)=>sample(channels.gap,x,z)<5.75 ? Math.max(0,sample(channels.level,x,z)) : 0,
  };
}
