import * as T from "three";
import { assembly } from "../observatory/surfaces.js";
import { RACE_GATE, RACE_GROUND } from "../layout.js";
import { GRADE } from "./post.js";
import { createRaceGrounds, MIDDLE, masonry, toGate, PILLAR, STONE, STONE_LIGHT, SHADE, GOLD, SKY, VIOLET, PALE, LIT } from "./grounds.js";

// The storm gate on the north-eastern headland. Its opening is a window into the
// course, rendered live once a visitor is close and the course is in memory.
export const OPENING={half:5.95,height:10.1};
export function createRaceGate({terrain,colliders,renderer}){
  const group=new T.Group();
  const y=RACE_GATE.y;
  group.position.set(RACE_GATE.x,y,RACE_GATE.z);
  group.rotation.y=RACE_GATE.facing;
  const a=assembly(masonry()), crystals=[];
  for(const s of [-1,1]){
    // Old stone below, course technology above.
    const x=s*PILLAR;
    a.box(x,.45,0,3.5,1.1,3.3,SHADE,0);a.box(x,1.08,0,3.1,.24,2.9,GOLD,0);
    for(let i=0;i<5;i++) a.box(x+(i%2?.06:-.05),1.88+i*1.33,(i%2?.05:-.05),2.4,1.27,2.26,i%2?STONE:STONE_LIGHT,0,0,s*.010*(i%3-1));
    a.box(x,8.02,0,2.8,.44,2.66,GOLD,0);
    a.box(x,9.78,0,1.98,3.1,1.9,PALE,0);
    for(const z of [-1,1]){a.box(x,9.78,z*.98,.34,2.5,.08,VIOLET,LIT);a.box(x-s*1.02,9.78,z*.5,.08,2.5,.26,SKY,LIT);a.box(x-s*.82,4.6,z*1.16,.16,5.6,.08,SKY,LIT);}
    a.box(x,11.5,0,2.4,.36,2.3,GOLD,0);
    a.add(new T.ConeGeometry(1.56,2.5,4),GOLD,0,x,12.9,0,Math.PI/4);
    a.add(new T.OctahedronGeometry(.62),SKY,LIT,x,14.7,0);crystals.push(new T.Vector3(x,14.7,0));
    // Keystones of a larger ring, long since come loose, float beside the gate.
    for(const [turn,push] of [[40,.3],[57,.9],[74,.5]]){
      const r=12.6+push,q=turn*Math.PI/180,kx=s*r*Math.sin(q),ky=6+r*Math.cos(q),roll=-s*q;
      a.box(kx,ky,0,3.2,1.25,1.3,turn%2?STONE:STONE_LIGHT,0,0,roll);
      a.box(kx+Math.sin(-roll)*.74,ky+Math.cos(roll)*.74,0,3.3,.24,1.46,GOLD,0,0,roll);
      a.box(kx-Math.sin(-roll)*.68,ky-Math.cos(roll)*.68,0,2.5,.12,.5,SKY,LIT,0,roll);
    }
  }
  // A shallow arch of eleven stones.
  for(let i=-5;i<=5;i++){
    const k=i/5,ay=10.85-1.25*k*k,roll=-k*.36;
    a.box(k*5.9,ay,0,1.36,1.3,1.6,i%2?STONE:STONE_LIGHT,0,0,roll);a.box(k*5.9,ay+.78,0,1.4,.3,1.86,GOLD,0,0,roll);
  }
  // Two brackets hold the name above it.
  for(const s of [-1,1]){a.box(s*3.1,12.5,0,.26,1.9,.26,GOLD,0);a.box(s*3.1,13.4,0,.5,.3,.9,GOLD,0);}
  crystals.push(new T.Vector3(1.6,17.4,0));
  const gate=a.finish(group,"Stormbreak Speedway gate");
  gate.castShadow=gate.receiveShadow=true;
  const grounds=createRaceGrounds({group,terrain,colliders,crystals});
  // The pennants along the road stand in the world, not in the gate's frame.
  const root=new T.Group();root.name="Stormbreak Speedway";root.add(group,grounds.away);

  const buffer=new T.WebGLRenderTarget(2,2,{type:T.HalfFloatType,samples:2});
  const uniforms={view:{value:buffer.texture},size:{value:new T.Vector2()},ready:{value:0},t:{value:0}};
  const pane=new T.Mesh(new T.PlaneGeometry(OPENING.half*2,OPENING.height),new T.ShaderMaterial({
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
  pane.position.set(0,OPENING.height/2+.05,0);
  group.add(pane);

  // Local position: +Z is in front of the gate.
  const local=p=>({...toGate(p.x,p.z),y:p.y-y});
  let last=null;
  let posted=false, asked=false, seen=0;
  const frustum=new T.Frustum(), eye=new T.Matrix4(), corner=new T.Vector3();
  return {
    root,
    near(p){const l=local(p);return Math.hypot(l.x,l.z)<11 && Math.abs(l.y)<9;},
    inside(p){const l=local(p);return Math.hypot(l.x,l.z-MIDDLE)<RACE_GROUND.radius+2 && Math.abs(l.y)<7;},
    distance:p=>Math.hypot(p.x-RACE_GATE.x,p.z-RACE_GATE.z),
    // True on the frame a vehicle passes through the opening, from either side.
    crossed(p){
      const l=local(p), from=last; last=l;
      return !!from && Math.abs(l.z)<6 && Math.abs(from.z)<6 && from.z*l.z<=0 && from.z!==l.z && Math.abs(l.x)<OPENING.half-.3 && l.y>-2 && l.y<OPENING.height;
    },
    // Call after a journey or a race: the vehicle has jumped, and the times may have changed.
    forget(){last=null;posted=asked=false;},
    update(dt,camera,race){
      uniforms.t.value+=dt;
      const l=local(camera.position);
      grounds.update(dt,Math.hypot(l.x,l.z));
      if(!race) return;
      const away=Math.hypot(l.x,l.z);
      if(!posted){posted=true;grounds.post(race);}
      // Ask for the latest times once on each arrival.
      if(away>140) asked=false;
      else if(!asked&&away<100){asked=true;race.refresh().then(latest=>{if(latest) grounds.post(race);});}
      // From behind and from afar the opening shows its swirl; the view fades in on the way.
      const reach=l.z<1 ? 0 : T.MathUtils.clamp((75-Math.hypot(l.x,l.z))/12,0,1);
      uniforms.ready.value=seen*reach;
      if(!reach) return;
      frustum.setFromProjectionMatrix(eye.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      if(!frustum.intersectsObject(pane)) return;
      renderer.getDrawingBufferSize(uniforms.size.value);
      const w=Math.ceil(uniforms.size.value.x/2),h=Math.ceil(uniforms.size.value.y/2);
      if(buffer.width!==w||buffer.height!==h) buffer.setSize(w,h);
      // Nothing on the near side of the opening may show in it.
      let near=Infinity;
      for(const x of [-1,1]) for(const h of [0,OPENING.height])
        near=Math.min(near,-corner.set(x*OPENING.half,h,0).applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z);
      if(!race.preview(camera,group.matrixWorld,buffer,dt,near*.98)) return;
      seen=Math.min(1,seen+dt*1.4);uniforms.ready.value=seen*reach;
    }
  };
}
