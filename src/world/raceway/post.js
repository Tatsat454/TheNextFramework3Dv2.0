import * as T from "three";
import { air, NOISE } from "./air.js";

// The race's own picture pipeline: HDR scene, a soft bloom pyramid, light
// shafts, speed blur, rain on the lens edge, then a filmic grade.
export const GRADE=`
  vec3 film(vec3 x){ // keeps bright colours vivid where most curves turn them white
    x*=.92;vec3 a=x*(2.51*x+.03)/(x*(2.43*x+.59)+.14);
    float l=dot(a,vec3(.2126,.7152,.0722));return clamp(mix(vec3(l),a,1.16),0.,1.);
  }`;
// One bad pixel must never spread: anything that is not a sane number counts as black.
const SANE="vec3 sane(vec3 c){return c.r>=0.&&c.r<6e4&&c.g>=0.&&c.g<6e4&&c.b>=0.&&c.b<6e4?c:vec3(0.);}";
const VERT=`varying vec2 uv0;void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;

export function createPost(renderer){
  const tri=new T.Mesh(new T.BufferGeometry().setAttribute("position",new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3)));
  tri.frustumCulled=false;
  const flat=new T.Scene(), eye=new T.Camera(); flat.add(tri);
  const pass=(uniforms,fragmentShader)=>new T.ShaderMaterial({uniforms,vertexShader:VERT,fragmentShader,depthTest:false,depthWrite:false});
  const draw=(mat,target)=>{tri.material=mat;renderer.setRenderTarget(target);renderer.render(flat,eye);};

  let scene=null,mips=[],size=new T.Vector2(),levels=5;
  const half={type:T.HalfFloatType,depthBuffer:false};
  const down=pass({map:{value:null},px:{value:new T.Vector2()},first:{value:0}},`varying vec2 uv0;uniform sampler2D map;uniform vec2 px;uniform float first;${SANE}
    vec3 g(vec2 o){return min(sane(texture2D(map,uv0+o*px).rgb),vec3(18.));}
    void main(){
      vec3 c=g(vec2(0))*.25+(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.125+(g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,-2))+g(vec2(0,2)))*.0625;
      if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.1,l);}
      gl_FragColor=vec4(max(c,0.),1.);}`);
  const up=pass({map:{value:null},px:{value:new T.Vector2()},gain:{value:1}},`varying vec2 uv0;uniform sampler2D map;uniform vec2 px;uniform float gain;
    vec3 g(float x,float y){return texture2D(map,uv0+vec2(x,y)*px).rgb;}
    void main(){gl_FragColor=vec4(gain*(g(0.,0.)*.25+(g(-1.,0.)+g(1.,0.)+g(0.,-1.)+g(0.,1.))*.125+(g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))*.0625),1.);}`);
  up.blending=T.AdditiveBlending;up.transparent=true;
  const last=pass({map:{value:null},soft:{value:null},wide:{value:null},speed:{value:0},sunAt:{value:new T.Vector3()},hurt:{value:0},fade:{value:0},aspect:{value:1},...air},`
    varying vec2 uv0;uniform sampler2D map,soft,wide;uniform float speed,hurt,fade,aspect,uStorm,uFlash,uT,uRain;uniform vec3 sunAt;${NOISE}${GRADE}${SANE}
    void main(){
      vec2 m=uv0-vec2(.5,.46);float r=length(m*vec2(min(aspect,1.6),1.));
      vec3 c=sane(texture2D(map,uv0).rgb);
      float blur=speed*smoothstep(.16,.75,r)*.05;
      if(blur>.0006){vec3 s=c;float w=1.;for(int i=1;i<6;i++){float k=float(i)/5.;s+=sane(texture2D(map,uv0-m*blur*k).rgb)*(1.-k*.5);w+=1.-k*.5;}c=s/w;}
      vec3 bloom=texture2D(soft,uv0).rgb;
      if(sunAt.z>0.){ // shafts, gathered from the already soft image
        vec2 st=(sunAt.xy-uv0)/9.;vec3 g=vec3(0.);vec2 q=uv0;float k=1.;
        for(int i=0;i<8;i++){q+=st*.86;g+=texture2D(wide,clamp(q,0.,1.)).rgb*k;k*=.87;}
        c+=g*.046*sunAt.z*vec3(1.,.82,.62);
      }
      c+=bloom*mix(.20,.27,uStorm);
      c*=1.-.42*smoothstep(.42,1.02,r);
      c=mix(c,c*vec3(1.25,.55,.6),hurt*smoothstep(.25,.8,r));
      vec3 g=film(c*mix(1.02,1.18,uStorm));
      // Cool, slightly lifted shadows against warm light.
      float l=dot(g,vec3(.299,.587,.114));
      g+=mix(vec3(.012,.004,.034),vec3(.008,.008,.042),uStorm)*(1.-l)*(1.-l);
      g=mix(g,g*g*(3.-2.*g),.22);
      g=mix(g,vec3(.045,.03,.10),fade);
      gl_FragColor=vec4(pow(max(g,0.),vec3(1./2.2))+(hash1(gl_FragCoord.xy+fract(uT))-.5)/255.,1.);
    }`);

  const p=new T.Vector3(), project=new T.Vector3();
  return {
    last,
    setSize(w,h,{samples=4,mipCount=5}={}){
      if(size.x===w && size.y===h && scene?.samples===samples && levels===mipCount) return;
      size.set(w,h);levels=mipCount;this.dispose();
      scene=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples});
      mips=[];
      for(let i=0,a=w,b=h;i<levels;i++){a=Math.max(2,a>>1);b=Math.max(2,b>>1);mips.push(new T.WebGLRenderTarget(a,b,half));}
      last.uniforms.aspect.value=w/h;
    },
    render(world,camera,{speed=0,hurt=0,fade=0,target=null}={}){
      renderer.setRenderTarget(scene);
      renderer.render(world,camera);
      let from=scene;
      mips.forEach((m,i)=>{down.uniforms.map.value=from.texture;down.uniforms.px.value.set(1/from.width,1/from.height);down.uniforms.first.value=i?0:1;draw(down,m);from=m;});
      const auto=renderer.autoClear;renderer.autoClear=false;
      for(let i=mips.length-1;i>0;i--){up.uniforms.map.value=mips[i].texture;up.uniforms.px.value.set(1/mips[i].width,1/mips[i].height);up.uniforms.gain.value=.92;draw(up,mips[i-1]);}
      renderer.autoClear=auto;
      const u=last.uniforms;
      // Where the sun sits in the picture, and whether it is in front of us.
      project.copy(camera.position).addScaledVector(air.uSun.value,900).project(camera);
      const facing=camera.getWorldDirection(p).dot(air.uSun.value);
      u.sunAt.value.set(project.x*.5+.5,project.y*.5+.5,Math.max(0,facing-.35)*1.5*(1-.8*air.uStorm.value));
      u.map.value=scene.texture;u.soft.value=mips[0].texture;u.wide.value=mips[Math.min(2,mips.length-1)].texture;
      u.speed.value=speed;u.hurt.value=hurt;u.fade.value=fade;
      draw(last,target);
      renderer.setRenderTarget(null);
    },
    dispose(){scene?.dispose();mips.forEach(m=>m.dispose());}
  };
}
