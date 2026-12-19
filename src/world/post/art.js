import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { assembly, TAU } from "../observatory/surfaces.js";

export const gold="#f5b752", navy="#162443", cream="#fff3d2", wood="#81402d";
export const v=(...args)=>new T.Vector3(...args);
export function group(parent,x=0,y=0,z=0,yaw=0) {
  const g=new T.Group();
  g.position.set(x,y,z);
  g.rotation.y=yaw;
  parent.add(g);
  return g;
}
export function paint() {
  return new T.ShaderMaterial({
    vertexShader:`
      attribute vec4 pigment;
      varying vec4 c;
      varying vec3 p,n;
      void main(){
        c=pigment;
        p=(modelMatrix*vec4(position,1.)).xyz;
        n=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec4 c;
      varying vec3 p,n;
      void main(){
        vec3 N=normalize(n), V=normalize(cameraPosition-p);
        float key=.5+.5*dot(N,normalize(vec3(-.6,1.,.7)));
        float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
        float ao=.48+.52*smoothstep(0.,.9,p.y);
        vec3 R=reflect(-V,N);
        float band=pow(1.-min(1.,abs(R.y-.12)),6.);
        vec3 light=vec3(.26,.27,.48)+vec3(1.38,1.05,.73)*key*key;
        float wall=smoothstep(6.,10.,length(p.xz));
        float pool=.5+.5*cos(8.*atan(p.x,p.z+.0001)+3.14159);
        light*=1.-wall*.42;
        light+=wall*pow(pool,4.)*vec3(1.2,.58,.2);
        vec3 rgb=c.rgb*light*ao+rim*vec3(.08,.12,.21);
        if(c.a>1.5) rgb=c.rgb*1.21;
        else if(c.a>.5) rgb=c.rgb*(light*.76+band*1.24+.46*rim)+.25*pow(band,5.);
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  });
}
export function kit(mat) {
  const a=assembly(mat);
  a.round=(x,y,z,w,h,d,r,c,k=0,roll=0)=>a.add(new RoundedBoxGeometry(w,h,d,2,r),c,k,x,y,z,0,0,roll);
  a.oval=(x,y,z,w,h,d,c,k=0,roll=0)=>a.add(new T.SphereGeometry(1,20,12).scale(w,h,d),c,k,x,y,z,0,0,roll);
  a.circle=(x,y,z,r,t,c=gold,k=1)=>a.add(new T.TorusGeometry(r,t,7,56),c,k,x,y,z);
  a.star=(x,y,z,r,c=cream,k=2)=>{
    for(let j=0;j<2;j++) a.add(new T.OctahedronGeometry(1).scale(r*.23,r*(j?.75:1),r*.22),c,k,x,y,z,0,0,j*Math.PI/2);
  };
  a.envelope=(x,y,z,w)=>{
    a.box(x,y,z,w,w*.62,w*.09,cream);
    for(const s of [-1,1]) a.box(x+s*.24*w,y+.11*w,z+w*.053,.58*w,.035*w,.025*w,"#b96e36",0,0,s*.6);
    a.oval(x,y-.045*w,z+.07*w,.104*w,.104*w,.036*w,"#ce303c");
  };
  return a;
}
export function print(parent,w,h,x,y,z,draw) {
  const canvas=document.createElement("canvas");
  canvas.width=768;
  canvas.height=Math.round(768*h/w);
  const ctx=canvas.getContext("2d");
  ctx.scale(768/w,768/w);
  ctx.translate(w/2,h/2);
  draw(ctx);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}
export function textSign(parent,text,x,y,z,w,h,color=cream) {
  return print(parent,w,h,x,y,z,ctx=>{
    ctx.fillStyle=color;
    ctx.font="bold "+h*.77+"px Georgia, serif";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.fillText(text,0,0,w*.98);
  });
}
export function insignia(ctx,id,color) {
  ctx.save();
  ctx.scale(.01,.01);
  ctx.fillStyle=ctx.strokeStyle=color;
  ctx.lineWidth=7;
  ctx.lineJoin=ctx.lineCap="round";
  if(id==="linkedin"){
    ctx.font="bold 90px Arial";
    ctx.textAlign="center";
    ctx.fillText("in",0,32);
  } else if(id==="github"){
    ctx.translate(-40,-40);
    ctx.scale(5,5);
    ctx.fill(new Path2D("M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"));
  } else if(id==="instagram"){
    ctx.beginPath();ctx.roundRect(-34,-34,68,68,18);ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,16,0,TAU);ctx.stroke();
    ctx.beginPath();ctx.arc(20,-20,5,0,TAU);ctx.fill();
  } else if(id==="email"){
    ctx.stroke(new Path2D("M-36 -25H36V25H-36Z M-36 -22L0 5 36 -22"));
  } else {
    ctx.stroke(new Path2D("M0 -20Q-18 -31 -38 -24V25Q-18 18 0 29Q18 18 38 25V-24Q18 -31 0 -20V29"));
  }
  ctx.restore();
}
