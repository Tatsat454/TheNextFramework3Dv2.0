import * as T from "three";
import { assembly } from "../observatory/surfaces.js";
import { createStylizedMaterial } from "../shading.js";
import { RACE_GATE } from "../layout.js";
import { GRADE } from "./post.js";

// The storm gate beside Market Row. Its opening is a window into the course,
// rendered live once a visitor has raced and the course is in memory.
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
  const a=assembly(mat), W=4.7, H=8.2, stone="#a08db0", shade="#7f6d98", gold="#eda63a", volt="#ffd52e", sky="#5fe6ff", violet="#a86bff";
  for(const s of [-1,1]){
    // Old stone below, course technology above.
    a.box(s*(W+.35),.35,0,2.5,.7,2.3,shade,0);
    for(let i=0;i<4;i++) a.box(s*(W+.35)+(i%2?.05:-.04),1.25+i*1.12,(i%2?.04:-.04),1.72,1.06,1.62,i%2?stone:"#ad9abb",0,0,s*.012*(i%3-1));
    a.box(s*(W+.35),5.42,0,2.02,.34,1.92,gold,0);
    a.box(s*(W+.35),6.75,0,1.42,2.4,1.36,"#e9e2f6",0);
    a.box(s*(W-.40),6.7,.42,.12,1.9,.22,sky,2);a.box(s*(W+.35),6.7,.71,.24,1.9,.06,violet,2);
    a.add(new T.ConeGeometry(1.12,1.9,4),gold,0,s*(W+.35),8.95,0,Math.PI/4);
    a.add(new T.OctahedronGeometry(.42),sky,2,s*(W+.35),10.35,0);
    const x=s*(W+2.5),z=4.6; // pennants mark the approach
    a.box(x,2.5,z,.16,5,.16,gold,0);a.box(x+s*.62,3.7,z,1.1,2.1,.08,"#4a2a9c",0);
    a.box(x+s*.72,4.05,z,.24,.74,.12,volt,2,0,-.5);a.box(x+s*.52,3.45,z,.24,.74,.12,volt,2,0,-.5);
  }
  // A shallow arch of nine stones carries the bolt.
  for(let i=-4;i<=4;i++){
    const k=i/4;a.box(k*(W-.1),H-.55-k*k*.85,0,1.32,.95,1.2,i%2?stone:"#ad9abb",0,0,-k*.36);
    a.box(k*(W-.1),H+.05-k*k*.85,0,1.36,.24,1.42,gold,0,0,-k*.36);
  }
  a.box(0,H+.85,0,2.5,2.5,.46,"#2c1766",0,0,Math.PI/4);
  for(const z of [.28,-.28]){a.box(.18,H+1.42,z,.46,1.5,.12,volt,2,0,-.42);a.box(0,H+.88,z,1.25,.3,.12,volt,2,0,.12);a.box(-.18,H+.30,z,.42,1.5,.12,volt,2,0,-.42);}
  const gate=a.finish(group,"Stormbreak Speedway gate");
  gate.castShadow=gate.receiveShadow=true;

  const buffer=new T.WebGLRenderTarget(2,2,{type:T.HalfFloatType,samples:2});
  const uniforms={view:{value:buffer.texture},size:{value:new T.Vector2()},ready:{value:0},t:{value:0}};
  const opening={w:W*2-1.0,h:H-1.3};
  const pane=new T.Mesh(new T.PlaneGeometry(opening.w,opening.h),new T.ShaderMaterial({
    side:T.DoubleSide,uniforms,
    vertexShader:`varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:GRADE+`varying vec2 q;uniform sampler2D view;uniform vec2 size;uniform float ready,t;
      void main(){
        float edge=max(abs(q.x),abs(q.y));
        float rim=smoothstep(.74,1.,edge);
        vec2 wave=vec2(sin(q.y*9.+t*2.6),cos(q.x*8.-t*2.2))*.007*(.25+rim);
        vec3 seen=film(texture2D(view,gl_FragCoord.xy/size+wave).rgb*1.12);
        float a=atan(q.y,q.x),r=length(q);
float arms=.5+.5*sin(a*3.+log(r+.06)*7.+t*1.9+1.4*sin(a*2.-t*.6)),fine=.5+.5*sin(a*7.+log(r+.05)*13.+t*3.1);
        vec3 idle=mix(vec3(.022,.010,.085),vec3(.24,.075,.72),arms*arms*(1.-smoothstep(.1,1.35,r)));
        idle+=vec3(.18,.42,.9)*pow(fine*arms,4.)*(1.-smoothstep(.2,1.2,r))+vec3(1.,.72,1.25)*exp(-r*r*16.);
        idle+=vec3(.75,.8,1.4)*pow(max(0.,sin(t*1.7)*sin(t*5.3)*sin(t*.61+1.)),6.)*arms;
        vec3 c=mix(idle,seen,ready)+vec3(.20,.62,1.15)*rim*rim*(.65+.35*sin(t*3.+a*4.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  pane.position.set(0,opening.h/2+.05,0);
  group.add(pane);

  const cos=Math.cos(RACE_GATE.facing),sin=Math.sin(RACE_GATE.facing);
  for(const [x,z,radius] of [[W+.35,0,1.05],[-W-.35,0,1.05],[W+2.5,4.6,.3],[-W-2.5,4.6,.3]])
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
      return !!from && Math.abs(l.z)<6 && Math.abs(from.z)<6 && from.z*l.z<=0 && from.z!==l.z && Math.abs(l.x)<W-.4 && l.y<opening.h;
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
      if(!race.preview(camera,mapping,buffer,dt)) return;
      uniforms.ready.value=Math.min(1,uniforms.ready.value+dt*1.4);
    }
  };
}
