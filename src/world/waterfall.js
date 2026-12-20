import * as T from "three";
import { shared, createStylizedMaterial, createTintedInstanceMaterial, setInstanceTints } from "./shading.js";
import { fallHeight, FALLS } from "./lumen.js";
import { currentGLSL } from "./current.js";
import { mulberry32 } from "./noise.js";

// Each outlet is specified in its parent's coordinates, flowing toward +Z.
// Interpolate in flight time so the water accelerates below the lip.
function curtains() {
  const points=[], uv=[], indices=[], phase=[];
  for (const drop of FALLS) {
    const {x,y,z,width,reach,bottom}=drop;
    const start=points.length/3;
    const columns=32, rows=16;
    for(let j=0;j<=rows;j++){
      const t=j/rows;
      for(let i=0;i<=columns;i++){
        const u=2*i/columns-1;
        const fold=(.052*Math.sin(u*11+z)+.019*Math.cos(u*23))*Math.sin(t*Math.PI);
        points.push(x+u*width*.5*(1-.12*Math.sin(t*Math.PI)),
          fallHeight(drop,t)+.06*(1.-t), z+reach*(t+fold-.023*u*u*t));
        uv.push(u,t);
        phase.push(z,Math.sqrt(y-bottom));
        const n=start+j*(columns+1)+i;
        if(i && j) indices.push(n-columns-2,n-1,n, n-columns-2,n,n-columns-1);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute("phase",new T.Float32BufferAttribute(phase,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=createStylizedMaterial({
    side:T.DoubleSide,
    vertexPars:"attribute vec2 phase; varying vec4 flow;",
    vertexMain:`
      flow=vec4(uv,phase);
      float arc=sin(uv.y*3.14159);
      transformed.z+=.14*arc*sin(uv.x*15.+phase.x+uv.y*8.-uTime*3.);
    `,
    fragmentPars:currentGLSL+"varying vec4 flow;",
    fragmentMain:`
      // The second texture coordinate is travel time, so the cells
      // stretch vertically as the falling water picks up speed.
      float u=flow.x, t=flow.y;
      vec2 uvFall=vec2(3.8*u+flow.z,flow.w*t-uTime*1.68);
      float swell=snoise(uvFall*vec2(.84,.47));
      float lane=snoise(uvFall*vec2(2.6,.23)+.13*swell);
      float cell=waterCells(uvFall+vec2(.11*swell,.13*lane));
      float sparkle=smoothstep(.5,.95,cell);
      float depth=smoothstep(-.55,.51,swell+.48*lane);
      vec3 deep=mix(vec3(.01,.255,.53),vec3(.036,.596,.772),depth);
      vec3 body=waterRamp(cell,deep,vec3(.19,.78,.91));
      body=mix(deep,body,.36+.21*depth+.28*sparkle);
      float thread=smoothstep(.43,.52,lane+.14*depth);
      float rim=smoothstep(.68,.92,abs(u)+.11*lane);
      float lip=1.-smoothstep(.025,.14,t+.035*lane);
      float impact=smoothstep(.82,1.,t+.052*lane+.088*cell);
      float white=max(impact,max(.76*rim,.7*lip));
      body=mix(body,vec3(.46,.96,1.),.48*thread);
      outColor=mix(body,vec3(.86,.98,1.),white)*currentLight(shadowMask);
    `,
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.receiveShadow=true;
  mesh.name="Falling water";
  return mesh;
}

// Low relief, broken concentric ripples on the receiving pool. Leave
// the patches between crests open to the existing pond and its reflections.
function ripples(){
  const points=[], uv=[], indices=[];
  for(const {x,z,width,reach,bottom} of FALLS){
    const w=width*.58, depth=reach*.89;
    const n=points.length/3;
    for(const a of [-1,1]) for(const b of [-1,1]){
      points.push(x+w*a,bottom+(bottom>0 ? .09 : .03),z+reach+depth*b);
      uv.push(a,b);
    }
    indices.push(n,n+1,n+2, n+2,n+1,n+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=createStylizedMaterial({
    side:T.DoubleSide,
    vertexPars:"varying vec2 p;",
    vertexMain:"p=uv;",
    fragmentPars:currentGLSL+"varying vec2 p;",
    fragmentMain:`
      vec2 q=p*vec2(1.6,1.);
      float n=snoise(4.*q-vec2(0.,uTime*.77));
      float cell=waterCells(q*3.+.14*n-vec2(0.,uTime*.86));
      float d=length(vec2(max(abs(p.x)-.49,0.)*2.65,p.y))+.09*n;
      float rings=impactRing(length(q-vec2(.59,0.)),.15)
                 +impactRing(length(q+vec2(.58,0.)),.62)
                 +impactRing(length(q),.37);
      float surf=1.-smoothstep(.23,.36,d-.28*cell);
      if(surf<.08 && (d>1. || rings<.14)) discard;
      vec3 foam=waterRamp(cell,vec3(.12,.72,.83),vec3(.65,.97,1.));
      outColor=mix(foam,vec3(.92,1.,1.),clamp(.32*surf+rings,0.,1.))*currentLight(1.);
    `,
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.name="Splash ripples";
  return mesh;
}

// The spray and water share the island clock. No per-frame allocations,
// particle pool reservations or CPU updates are needed.
function spray() {
  const random=mulberry32(104);
  const bursts=[], seeds=[];
  for(const {x,y,z,width,reach,bottom} of FALLS){
    const size=Math.min(width*.115,(y-bottom)*.15);
    const count=Math.ceil(10+width*5);
    for(let i=0;i<count;i++){
      const u=(i+random())/count;
      const foam=i%2===0;
      const radius=size*(foam ? .16+random()*.37 : .036+random()*.063);
      const position=new T.Vector3(x+width*.84*(u-.5),bottom+.07,z+reach+size*(random()-.17));
      const scale=new T.Vector3(radius*(foam?1.5:1),radius,radius);
      bursts.push(new T.Matrix4().makeScale(scale.x,scale.y,scale.z).setPosition(position));
      seeds.push(random(),.65+random()*.8,foam?0:size*(.4+random()*1.12));
    }
  }
  const geometry=new T.IcosahedronGeometry(1,0);
  geometry.setAttribute("burst",new T.InstancedBufferAttribute(new Float32Array(seeds),3));
  const material=createStylizedMaterial({
    vertexPars:"attribute vec3 burst;",
    vertexMain:`
      float age=fract(burst.x+uTime*burst.y);
      if(burst.z>0.){
        transformed*=sin(age*3.14159);
        transformed.y+=4.*age*(1.-age)*burst.z/instanceMatrix[1].y;
        transformed.z+=age*burst.z/instanceMatrix[2].z;
      }else{
        transformed.y+=.31*sin(age*6.28318);
      }
    `,
    fragmentMain:`
      outColor=mix(vec3(.26,.71,.83),vec3(.91,.99,1.),.6+.4*normal.y)*(1.-.67*uNight);
    `,
  });
  const mesh=new T.InstancedMesh(geometry,material,bursts.length);
  mesh.name="Bubbles and spray";
  bursts.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius+=3;
  return mesh;
}

// Irregular rock shelves frame each spillway without blocking the channel.
function ledges(terrain,colliders){
  const stones=[
    [-5.6,-20.4,1.54],[4.8,-20.1,1.05],[6.2,-19.6,1.8],
    [-5.3,-15,1.23],[-4.7,-13.6,.61],[5.1,-14.6,.92],
    [-6.1,-9.8,1.64],[-4.8,-9.9,.83],[5.6,-9.4,1.22],
    [4.82,-8.7,.68],[-5.8,-3.2,.95],[5.35,-3.4,1.49],
    [4.85,-2.1,.59],[6.9,-2.2,1.04]
  ];
  const geo=new T.DodecahedronGeometry(1);
  const mesh=new T.InstancedMesh(geo,createTintedInstanceMaterial(),stones.length);
  const rock=new T.Object3D();
  const colors=[];
  stones.forEach(([dx,z,r],i)=>{
    const x=FALLS[0].x+dx;
    const y=terrain.heightAt(x,z);
    rock.position.set(x,y-.14*r,z);
    rock.rotation.set(.15*Math.sin(i),i*2.31,.21*Math.cos(i));
    rock.scale.set(1.18*r,.79*r,r);
    rock.updateMatrix();
    mesh.setMatrixAt(i,rock.matrix);
    colors.push(new T.Color(["#827e91","#aba19e","#928da0"][i%3]));
    colliders.push({x,z,radius:r*.93,height:y+.75*r});
  });
  setInstanceTints(geo,colors);
  mesh.name="Spillway rocks";
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

// WaterSparkles' crossing highlights (MIT, see public/licenses). Local
// points keep them on the splashes, even when flying past the cliffs.
function sparkles(){
  const random=mulberry32(21), points=[];
  for(const {x,z,reach,bottom,width} of FALLS){
    for(let i=0;i<15;i++){
      points.push(x+width*.78*(random()-.5),bottom+.42+random()*.67,z+reach+.4+random()*1.4);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(points,3));
  const material=new T.ShaderMaterial({
    uniforms:shared,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float uTime, uNight, uRevealRadius;
      uniform vec2 uRevealCenter;
      varying float intensity;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        float seed=dot(position,vec3(2.12,16.1,.57));
        float phase=fract(uTime*(.37+.14*sin(seed))+seed);
        view.y+=.26*phase;
        intensity=smoothstep(.68,1.,sin(phase*3.14159))*(1.-.84*uNight);
        intensity*=1.-smoothstep(54.,130.,-view.z);
        intensity*=step(length(position.xz-uRevealCenter),uRevealRadius);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(1490./max(-view.z,1.),1.,72.);
      }`,
    fragmentShader:`
      varying float intensity;
      void main(){
        vec2 q=abs(gl_PointCoord*2.-1.);
        float star=max(exp(-24.*min(q.x,q.y)-3.7*max(q.x,q.y)),exp(-length(q)*7.));
        gl_FragColor=vec4(.92,1.,1.,min(1.,2.*star*intensity));
        #include <colorspace_fragment>
      }`,
  });
  return new T.Points(geometry,material);
}

export function createWesternFalls(terrain,colliders){
  const group=new T.Group();
  group.name="Waterfalls";
  group.add(curtains(),ripples(),spray(),sparkles(),ledges(terrain,colliders));
  return group;
}
