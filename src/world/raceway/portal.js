import * as T from "three";
import { assembly } from "../observatory/surfaces.js";
import { createStylizedMaterial } from "../shading.js";
import { RACE_GATE } from "../layout.js";

// The vermilion gate beside Market Row. Its opening is a window into the course,
// rendered live once the race world has loaded.
export function createRaceGate({heightAt,colliders,renderer}){
  const group=new T.Group();
  const y=heightAt(RACE_GATE.x,RACE_GATE.z);
  group.position.set(RACE_GATE.x,y,RACE_GATE.z);
  group.rotation.y=RACE_GATE.facing;
  const mat=createStylizedMaterial({
    vertexPars:"attribute vec4 pigment; varying vec4 vInk;",vertexMain:"vInk=pigment;",
    fragmentPars:"varying vec4 vInk;",
    fragmentMain:"outColor=vInk.a>1.5 ? vInk.rgb*(.82+.42*uNight) : stylize(vInk.rgb,normal,vWorldPosition,0.,shadowMask);"
  });
  const a=assembly(mat), red="#ee4630", ink="#2b2540", W=4.7, H=9.4;
  for(const s of [-1,1]){
    a.add(new T.CylinderGeometry(.46,.56,H,12),red,0,s*W,H/2,0,0,0,s*.03);
    a.add(new T.CylinderGeometry(.74,.86,1.3,12),ink,0,s*(W+.12),.55,0);
    a.add(new T.CylinderGeometry(1.15,1.3,.34,12),"#cfc3d6",0,s*(W+.12),.1,0);
    // Stone lanterns mark the approach.
    const x=s*(W+1.9),z=4.6;
    a.box(x,.2,z,1.3,.4,1.3,"#b9aec4",0);a.box(x,1.05,z,.5,1.4,.5,"#cfc3d6",0);
    a.box(x,2.1,z,.98,.8,.98,"#ffc266",2);
    a.add(new T.ConeGeometry(1.12,.72,4),ink,0,x,2.84,z,Math.PI/4);
  }
  a.box(0,H-2,0,W*2+2.6,.62,.56,red,0);
  a.box(0,H-.95,0,1.5,1.5,.34,ink,0);
  a.box(0,H-.95,.2,1.16,1.16,.05,"#ffd27a",2);
  for(let i=-2;i<=2;i++){
    const w=(W+2.6)*2/5,lift=[0,.09,.5][Math.abs(i)],roll=[0,.05,.16][Math.abs(i)]*Math.sign(i);
    a.box(i*w,H+lift,0,w+.1,.66,.96,red,0,0,roll);
    a.box(i*w,H+.47+lift,0,w+.16,.27,1.42,ink,0,0,roll);
  }
  const torii=a.finish(group,"Thousand Gates portal");
  torii.castShadow=torii.receiveShadow=true;

  const buffer=new T.WebGLRenderTarget(2,2,{type:T.HalfFloatType,samples:2});
  const uniforms={view:{value:buffer.texture},size:{value:new T.Vector2()},ready:{value:0},t:{value:0}};
  const opening={w:W*2-.8,h:H-2.35};
  const pane=new T.Mesh(new T.PlaneGeometry(opening.w,opening.h),new T.ShaderMaterial({
    side:T.DoubleSide,uniforms,
    vertexShader:`varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 q;uniform sampler2D view;uniform vec2 size;uniform float ready,t;
      void main(){
        float edge=max(abs(q.x),abs(q.y));
        float rim=smoothstep(.74,1.,edge);
        vec2 wave=vec2(sin(q.y*9.+t*2.6),cos(q.x*8.-t*2.2))*.007*(.25+rim);
        vec3 seen=texture2D(view,gl_FragCoord.xy/size+wave).rgb;
        float a=atan(q.y,q.x),r=length(q);
        float swirl=.5+.5*sin(a*3.+r*9.-t*3.4+2.*sin(a*2.-t));
        vec3 idle=mix(vec3(.05,.03,.16),vec3(.85,.16,.08),swirl*smoothstep(1.3,.15,r))+vec3(1.,.62,.25)*exp(-r*r*7.);
        vec3 c=mix(idle,seen,ready)+vec3(1.5,.5,.18)*rim*rim*(.65+.35*sin(t*3.+a*4.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  pane.position.set(0,opening.h/2+.05,0);
  group.add(pane);

  const cos=Math.cos(RACE_GATE.facing),sin=Math.sin(RACE_GATE.facing);
  for(const [x,z,radius] of [[W,0,.8],[-W,0,.8],[W+1.9,4.6,.8],[-W-1.9,4.6,.8]])
    colliders.push({x:RACE_GATE.x+x*cos+z*sin,z:RACE_GATE.z-x*sin+z*cos,radius});

  // Local position: +Z is in front of the gate.
  const local=p=>{const dx=p.x-RACE_GATE.x,dz=p.z-RACE_GATE.z;return {x:dx*cos-dz*sin,z:dx*sin+dz*cos,y:p.y-y};};
  let last=null;
  const mapping=new T.Matrix4(), frustum=new T.Frustum(), eye=new T.Matrix4();
  return {
    group,
    near(p){const l=local(p);return Math.hypot(l.x,l.z)<9 && l.y<9;},
    distance:p=>Math.hypot(p.x-RACE_GATE.x,p.z-RACE_GATE.z),
    // True on the frame a vehicle passes through the opening, from either side.
    crossed(p){
      const l=local(p), from=last; last=l;
      return !!from && Math.abs(l.z)<6 && Math.abs(from.z)<6 && from.z*l.z<=0 && from.z!==l.z && Math.abs(l.x)<W-.5 && l.y<opening.h;
    },
    forget(){last=null;},
    update(dt,camera,race){
      uniforms.t.value+=dt;
      if(!race) return;
      const l=local(camera.position);
      if(l.z<1 || Math.hypot(l.x,l.z)>75){ return; }
      frustum.setFromProjectionMatrix(eye.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      if(!frustum.intersectsObject(pane)) return;
      renderer.getDrawingBufferSize(uniforms.size.value);
      const w=Math.ceil(uniforms.size.value.x/2),h=Math.ceil(uniforms.size.value.y/2);
      if(buffer.width!==w||buffer.height!==h) buffer.setSize(w,h);
      mapping.copy(group.matrixWorld);
      race.preview(camera,mapping,buffer,dt);
      uniforms.ready.value=Math.min(1,uniforms.ready.value+dt*1.4);
    }
  };
}
