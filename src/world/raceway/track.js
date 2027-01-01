// Stormbreak Speedway, as pure data. Everything the driving, the rivals, the
// server check and the scenery need to agree on is built here from one plan.
//
// The road is a ribbon: a centre line sampled every metre, with its own frame
// (forward, right, up) so it can bank, corkscrew and pass over itself.
// x is east, z is south, y is up. The start line faces west.
export const COURSE="stormbreak-3";
export const LAPS=3;

const RAD=Math.PI/180;
const round=v=>Math.round(v*1e4)/1e4; // tables are rounded so every engine drives the same road
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const mix=(a,b,k)=>a+(b-a)*k;
const smooth=k=>k*k*(3-2*k);

// ---- Drawing the plan ------------------------------------------------------
function plan(x,y,z){
  const pts=[[x,y,z]], marks=[];
  const api={pts,marks,
    mark(name){marks.push([name,pts.length-1]);return api;},
    line(x,y,z,sway=0,waves=1){
      const [a,b,c]=pts.at(-1), length=Math.hypot(x-a,z-c), n=Math.max(1,Math.round(length/3));
      for(let i=1;i<=n;i++){
        const k=i/n, off=sway*Math.sin(k*waves*2*Math.PI)*Math.sin(k*Math.PI);
        pts.push([mix(a,x,k)-(z-c)/length*off,mix(b,y,k),mix(c,z,k)+(x-a)/length*off]);
      }
      return api;
    },
    // Degrees run E 0, S 90, W 180, N 270. Rising angles turn right.
    arc(cx,cz,r,from,to,y,r2=r){
      const b=pts.at(-1)[1], n=Math.max(4,Math.ceil(Math.abs(to-from)*RAD*r/2.5));
      for(let i=1;i<=n;i++){
        const k=i/n, a=mix(from,to,k)*RAD, q=mix(r,r2,k);
        pts.push([cx+q*Math.cos(a),mix(b,y,k),cz+q*Math.sin(a)]);
      }
      return api;
    },
    // A smooth sweep to a point, arriving along the given heading.
    sweep(x,y,z,hx,hz,pull=.42){
      const a=pts.at(-1), q=pts.at(-2), d=Math.hypot(x-a[0],z-a[2]), m=Math.hypot(a[0]-q[0],a[2]-q[2]), h=Math.hypot(hx,hz);
      const c1=[a[0]+(a[0]-q[0])/m*d*pull,a[2]+(a[2]-q[2])/m*d*pull], c2=[x-hx/h*d*pull,z-hz/h*d*pull], n=Math.ceil(d/2.5);
      for(let i=1;i<=n;i++){
        const k=i/n,j=1-k,w=[j*j*j,3*j*j*k,3*j*k*k,k*k*k];
        pts.push([w[0]*a[0]+w[1]*c1[0]+w[2]*c2[0]+w[3]*x,mix(a[1],y,k),w[0]*a[2]+w[1]*c1[1]+w[2]*c2[1]+w[3]*z]);
      }
      return api;
    }};
  return api;
}

function lay({pts,marks},closed){
  // Resample to one metre, then soften so corners ease in like clothoids.
  const walk=points=>{
    const list=closed?[...points,points[0]]:points, at=[0];
    for(let i=1;i<list.length;i++) at.push(at[i-1]+Math.hypot(list[i][0]-list[i-1][0],list[i][1]-list[i-1][1],list[i][2]-list[i-1][2]));
    const total=at.at(-1), n=Math.round(total), out=[], find=[];
    for(let i=0,j=0;i<(closed?n:n+1);i++){
      const d=i*total/n;
      while(j<list.length-2 && at[j+1]<d) j++;
      const k=(d-at[j])/Math.max(1e-9,at[j+1]-at[j]);
      out.push([0,1,2].map(c=>mix(list[j][c],list[j+1][c],k)));
    }
    for(const [name,i] of marks) find.push([name,at[Math.min(at.length-1,Math.round(i))]*n/total]);
    return {out,find};
  };
  let {out,find}=walk(pts);
  const n=out.length, get=closed?i=>out[(i%n+n)%n]:i=>out[clamp(i,0,n-1)];
  const blur=(c,reach)=>{
    const next=out.map((_,i)=>{
      const r=closed?reach:Math.min(reach,i,n-1-i);
      let sum=0; for(let j=-r;j<=r;j++) sum+=get(i+j)[c];
      return sum/(2*r+1);
    });
    next.forEach((v,i)=>{out[i][c]=v;});
  };
  for(let i=0;i<2;i++){ blur(0,7); blur(2,7); }
  for(let i=0;i<3;i++) blur(1,9);
  marks=find;
  ({out,find}=walk(out)); // back to an even metre after softening
  return {points:out,marks:Object.fromEntries(find)};
}

// Values that change along the road: [mark or metre, value], eased between.
function along(n,marks,keys,closed){
  const spot=k=>typeof k==="number"?k:Array.isArray(k)?marks[k[0]]+k[1]:marks[k];
  const list=keys.map(([k,v])=>[spot(k),v]).sort((a,b)=>a[0]-b[0]);
  const out=new Float64Array(n);
  for(let i=0;i<n;i++){
    let j=list.findIndex(([s])=>s>i);
    if(j<0) j=list.length;
    if(!closed && (j===0 || j===list.length)){ out[i]=list[clamp(j-1,0,list.length-1)][1]; continue; }
    const a=list[(j-1+list.length)%list.length], b=list[j%list.length];
    const from=a[0]-(j===0?n:0), to=b[0]+(j===list.length?n:0);
    out[i]=mix(a[1],b[1],smooth(clamp((i-from)/Math.max(1,to-from),0,1)));
  }
  return out;
}

function ribbon(id,laid,closed,shape){
  const {points,marks}=laid, n=points.length;
  const at=closed?i=>(i%n+n)%n:i=>clamp(i,0,n-1);
  const keyed=name=>along(n,marks,shape[name],closed);
  const wl=keyed("left"), wr=keyed("right"), lean=keyed("lean"), roll=shape.roll?along(n,marks,shape.roll,false):new Float64Array(n);
  const carry=keyed("carry");
  const raw=()=>new Float64Array(n), r={id,n,closed,marks,wl,wr,carry};
  for(const k of ["px","py","pz","tx","ty","tz","rx","ry","rz","ux","uy","uz","turn","crest"]) r[k]=raw();
  const T=points.map((_,i)=>{
    const a=points[at(i-1)], b=points[at(i+1)], d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], m=Math.hypot(...d);
    return d.map(v=>v/m);
  });
  const level=T.map(t=>{ // unbanked right-hand vector
    const m=Math.hypot(t[0],t[2]); return [-t[2]/m,0,t[0]/m];
  });
  const flat=T.map((t,i)=>{
    const a=T[at(i-1)], b=T[at(i+1)], d=closed||(i&&i<n-1)?2:1;
    return ((b[0]-a[0])*level[i][0]+(b[2]-a[2])*level[i][2])/d;
  });
  // Bank follows the corner, softened so the road twists gently.
  let bank=flat.map((k,i)=>clamp(k*lean[i],-.62,.62));
  for(let pass=0;pass<3;pass++) bank=bank.map((_,i)=>{let s=0;for(let j=-8;j<=8;j++) s+=bank[at(i+j)];return s/17;});
  for(let i=0;i<n;i++){
    const t=T[i], q=level[i], a=bank[i]+roll[i]*RAD, c=Math.cos(a), s=Math.sin(a);
    const u=[q[1]*t[2]-q[2]*t[1],q[2]*t[0]-q[0]*t[2],q[0]*t[1]-q[1]*t[0]];
    const R=q.map((v,k)=>v*c-u[k]*s), U=u.map((v,k)=>v*c+q[k]*s);
    [r.px[i],r.py[i],r.pz[i]]=points[i].map(round);
    [r.tx[i],r.ty[i],r.tz[i]]=t.map(round);
    [r.rx[i],r.ry[i],r.rz[i]]=R.map(round);
    [r.ux[i],r.uy[i],r.uz[i]]=U.map(round);
  }
  // Where a branch meets the main road it borrows that road's slope and bank.
  if(shape.join) for(const [here,there,step] of [[0,shape.join[0],1],[n-1,shape.join[1],-1]]) for(let i=0;i<30;i++){
    const a=here+i*step, b=there+i*step, k=smooth(1-i/30), own=v=>["x","y","z"].map(c=>mix(r[v+c][a],main[v+c][b],k));
    const unit=v=>{const m=Math.hypot(...v);return v.map(c=>c/m);}, cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
    const t=unit(own("t")), u0=own("u"), o=u0[0]*t[0]+u0[1]*t[1]+u0[2]*t[2], u=unit(u0.map((c,j)=>c-t[j]*o)), q=cross(t,u);
    ["x","y","z"].forEach((c,j)=>{r["t"+c][a]=round(t[j]);r["u"+c][a]=round(u[j]);r["r"+c][a]=round(q[j]);});
  }
  for(let i=0;i<n;i++){
    const a=at(i-1), b=at(i+1), d=closed||(i&&i<n-1)?2:1;
    const bend=[r.tx[b]-r.tx[a],r.ty[b]-r.ty[a],r.tz[b]-r.tz[a]];
    r.turn[i]=(bend[0]*r.rx[i]+bend[1]*r.ry[i]+bend[2]*r.rz[i])/d;
    r.crest[i]=(bend[0]*r.ux[i]+bend[1]*r.uy[i]+bend[2]*r.uz[i])/d;
  }
  for(const key of ["turn","crest"]) for(let pass=0;pass<2;pass++){
    const v=r[key]; r[key]=v.map((_,i)=>(v[at(i-2)]+v[at(i-1)]+v[i]+v[at(i+1)]+v[at(i+2)])/5);
  }
  for(const key of ["turn","crest","wl","wr","carry"]) r[key]=r[key].map(v=>Math.round(v*1e6)/1e6);
  r.gaps=(shape.gaps||[]).map(([a,b,kick])=>[Math.round(marks[a]),Math.round(marks[b]),kick]); // from, to, launch speed off the kicker
  r.magnet=(shape.magnet||[]).map(([a,b])=>[marks[a],marks[b]]);
  const spot=a=>Math.round(typeof a==="number"?a:Array.isArray(a)?marks[a[0]]+a[1]:marks[a]);
  r.open=(shape.open||[]).map(([a,b,side])=>[spot(a),spot(b),side]); // no rail here
  return r;
}

// ---- The course ------------------------------------------------------------
const main=(()=>{
  const p=plan(0,0,330).mark("start");
  // 1 Skyport Station: the runway west, then the first S under the towers.
  p.line(-120,0,330).mark("skyport-end").line(-330,11,330,15,1).mark("cliffs");
  // 2 Cloudbreaker Cliffs: four stacked hairpins up the mountain.
  p.arc(-330,296,34,90,270,17).mark("h1").line(-215,28,262,8,1).mark("t1")
   .arc(-215,236,26,90,-90,33).mark("h2").line(-335,45,205).mark("leap-fork").line(-365,47,204).mark("t2")
   .arc(-365,176,28,90,270,51).mark("h3").line(-235,62,146,8,1.5).mark("t3")
   .arc(-235,121,25,90,-90,66).mark("h4").line(-330,75,88).mark("t4")
   .arc(-330,36,52,90,180,80).mark("cliffs-end");
  // 3 Forgotten Temple: the stair, two right angles, the hall and the spiral.
  p.line(-382,82,20).mark("passage-fork").line(-382,94,-60).mark("temple")
   .arc(-358,-60,24,180,270,95).mark("court").line(-330,95.5,-84)
   .arc(-330,-106,22,90,0,96).mark("hall").line(-308,97,-134).mark("chasm").line(-308,97.5,-184).mark("chasm-end").line(-308,98,-200).mark("spiral")
   .arc(-273,-200,35,180,630,127).mark("spiral-end").line(-190,135,-238).mark("peak");
  // 4 Lightning Bridge: flat out, one gap in the deck, one between islands.
  p.line(-148,134.5,-238).mark("passage-join").line(-120,133,-238).mark("bridge").line(-30,124,-238).line(-12,124,-238).line(8,128,-238).mark("break").line(14,129,-238)
   .line(54,122,-238).mark("break-end").line(130,115,-238).line(146,116,-238).line(166,121,-238).mark("bridge-end").line(172,122,-238)
   .line(226,111,-238).mark("falls").line(240,108,-238);
  // 5 Gravity Falls: one and a quarter turns down around the great cascade.
  p.line(290,103,-232).line(330,101,-232)
   .arc(330,-152,80,-90,90,66,74).mark("inner-fork").arc(330,-152,74,90,270,30,67).mark("inner-join").arc(330,-152,67,270,360,13,64).mark("helix-end")
   .line(396,6,-110).arc(442,-110,46,180,90,-10).mark("rider-lead").line(490,-18,-63).mark("rider-fork").line(505,-20,-62)
   .arc(505,-32,30,-90,90,-29).mark("f1").line(462,-33,0)
   .arc(462,27,27,-90,-270,-35).mark("f2").line(500,-35,56)
   .arc(500,80,24,-90,0,-34).mark("tunnel-lead").line(524,-32,104).mark("rider-join");
  // 6 Thunder Tunnel: a climbing ring, a full corkscrew, then the launch.
  p.mark("tunnel").arc(466,104,58,0,360,14).mark("screw").line(524,46,226).mark("screw-end")
   .arc(448,234,76,0,90,57).mark("tunnel-end").line(420,58,312).line(396,64,314).mark("launch").line(390,65.2,314.6)
   .line(318,43,322).mark("landing").line(290,33,325).line(130,1,330,11,1).line(100,0,330).mark("grid").line(3,0,330);
  return ribbon("main",lay(p,true),true,{
    left:[["start",12],["skyport-end",11],["cliffs",7.5],["h1",7],["t4",7],["cliffs-end",8],["temple",7],["hall",8],[["chasm",-6],11],[["chasm-end",4],11],["spiral",7.5],["peak",9],["bridge",10],["bridge-end",10],["falls",11],["inner-fork",9],["helix-end",8.5],["rider-fork",8.5],["f2",8],["tunnel",8.5],["screw-end",9],["launch",9.5],["landing",14],["grid",12]],
    right:[["start",12],["skyport-end",11],["cliffs",7.5],["h1",7],["t4",7],["cliffs-end",8],["temple",7],["hall",8],[["chasm",-6],11],[["chasm-end",4],11],["spiral",7.5],["peak",9],["bridge",10],["bridge-end",10],["falls",11],["inner-fork",9],["helix-end",8.5],["rider-fork",8.5],["f2",8],["tunnel",8.5],["screw-end",9],["launch",9.5],["landing",14],["grid",12]],
    lean:[["start",3],["cliffs",6],["cliffs-end",7],["temple",2],["hall",2],["spiral",8],["spiral-end",8],["falls",14],["inner-fork",30],["helix-end",30],["rider-fork",10],["tunnel-lead",10],["tunnel",32],["tunnel-end",26],["launch",4],["grid",2]],
    carry:[["start",.3],["cliffs",.3],["cliffs-end",.35],["temple",.3],["spiral",.55],["spiral-end",.4],["falls",.5],["helix-end",.55],["rider-lead",.35],["tunnel-lead",.4],["tunnel",.8],["tunnel-end",.8],["launch",.3]],
    roll:[["screw",0],[["screw",8],0],[["screw-end",-8],360],["screw-end",360]],
    gaps:[["break","break-end",10],["bridge-end","falls",12.5],["launch","landing",14]],
    magnet:[["tunnel","tunnel-end"]],
    // Where the rail is missing: -1 left, 1 right.
    open:[["h2","leap-fork",-1],["h3","t3",1],["h4","t4",-1],["passage-join","break",-1],[["passage-join",56],"break",1],["break","bridge-end",-1],["break","bridge-end",1],["bridge-end","falls",-1],["bridge-end","falls",1],["launch","landing",-1],["launch","landing",1]]
  });
})();

// A branch leaves the main road at an offset, and comes back at one. Its first
// and last metres share the main road's frame, so changing roads is seamless.
// It runs far enough out that one wall fits between the two.
export const LANE=6, WALL=1.6;
function branch(id,{from,to,out,back,draw,shape,name}){
  const a=Math.round(main.marks[from]), b=Math.round(main.marks[to]);
  const side=(s,x)=>[main.px[s]+main.rx[s]*x,main.py[s]+main.ry[s]*x,main.pz[s]+main.rz[s]*x];
  const p=plan(...side(a,out));
  for(let i=4;i<=20;i+=4) p.pts.push(side(a+i,out));
  draw(p);
  p.sweep(...side(b-20,back),main.tx[b-20],main.tz[b-20]);
  for(let i=16;i>=0;i-=4) p.pts.push(side(b-i,back));
  const laid=lay(p,false);
  const r=ribbon(id,laid,false,{left:[[0,LANE]],right:[[0,LANE]],lean:[[0,8]],carry:[[0,.4]],join:[a,b],...shape});
  return Object.assign(r,{name,from:a,to:b,out,back,side:Math.sign(out),joinSide:Math.sign(back)});
}

const branches=[
  // Cloud Leap: straight on where the road hairpins. Needs a boost to reach the far island.
  branch("leap",{name:"Cloud Leap",from:"leap-fork",to:"passage-fork",out:-14.6,back:-15.6,
    draw:p=>p.line(-364,49,219.6).mark("lip").line(-370,50,219.6).line(-426,44,216).mark("far").line(-440,43,215).arc(-440,167,48,90,180,55),
    shape:{gaps:[["lip","far",14.5]],open:[["lip","far",-1],["lip","far",1]],left:[[0,LANE],["far",8],[["far",40],LANE]],right:[[0,LANE],["far",8],[["far",40],LANE]]}}),
  // Temple Passage: a cracked wall, then crystal caves under the hill.
  branch("passage",{name:"Temple Passage",from:"passage-fork",to:"passage-join",out:15.6,back:17,
    draw:p=>p.arc(-330,-11.6,36.4,180,270,90).mark("wall").line(-275,98,-50).arc(-275,-108,58,90,0,109).line(-217,118,-150),
    shape:{left:[[0,LANE],[70,5.4]],right:[[0,LANE],[70,5.4]],lean:[[0,9]]}}),
  // The inner line: half the distance around the cascade, behind the water.
  branch("inner",{name:"Cascade Line",from:"inner-fork",to:"inner-join",out:16.6,back:16.4,
    draw:p=>p.sweep(287,47,-152,0,-1),
    shape:{lean:[[0,20]],carry:[[0,.5]]}}),
  // Storm Rider: once the wind is up, ride it over both hairpins.
  branch("rider",{name:"Storm Rider",from:"rider-fork",to:"rider-join",out:-16.1,back:-16.1,
    draw:p=>p.line(524,-14,-79).mark("lift").sweep(600,2,-14,0,1).line(599,-4,14).mark("drop"),
    shape:{gaps:[["lift","drop",9]],open:[["lift","drop",-1],["lift","drop",1]],left:[[0,LANE],["lift",7],["drop",9],[["drop",14],9],[["drop",50],LANE]],right:[[0,LANE],["lift",7],["drop",9],[["drop",14],9],[["drop",50],LANE]],carry:[[0,.5],["lift",.75],["drop",.5]]}})
];
export const ROADS=[main,...branches];
// Under a roof the rain cannot reach you: 0 in the open, 1 in Thunder Tunnel and Temple Passage.
export const PASSAGE_ROOF=[44,236];
const sheltered=(s,from,to)=>Math.max(0,Math.min(1,(s-from)/16,(to-s)/16));
// The tunnel closes over the road once Storm Rider has come back in.
export const TUBE=[Math.round(main.marks.tunnel)+50,Math.round(main.marks["tunnel-end"])];
export const cover=(road,s)=>road===0?sheltered(s,...TUBE):branches[road-1]?.id==="passage"?sheltered(s,...PASSAGE_ROOF):0;
export { main, branches };
export const LENGTH=main.n;

// The main road widens for each fork and merge so both ways are plain to see.
const FLARE=46, FORK=88; // the cascade fork is short: rock stands beside it
for(const b of branches){
  const grow=(at,reach,edge,sign)=>{
    const w=sign<0?main.wl:main.wr;
    for(let i=0;i<=reach;i++){
      const s=((at-i)%LENGTH+LENGTH)%LENGTH;
      w[s]=Math.max(w[s],mix(w[s],edge,smooth(1-i/reach)));
    }
  };
  grow(b.from,b.id==="inner"?88:FORK,Math.abs(b.out)+LANE,b.side);
  const w=b.joinSide<0?main.wl:main.wr;
  for(let i=0;i<=FLARE;i++){ const s=(b.to+i)%LENGTH; w[s]=Math.max(w[s],mix(Math.abs(b.back)+LANE,w[s],smooth(i/FLARE))); }
}

const M=main.marks, B=Object.fromEntries(branches.map(b=>[b.id,b]));
const lerpAt=(r,key,s)=>{
  const i=Math.floor(s), k=s-i, v=r[key];
  return r.closed ? v[((i%r.n)+r.n)%r.n]*(1-k)+v[(((i+1)%r.n)+r.n)%r.n]*k : v[clamp(i,0,r.n-1)]*(1-k)+v[clamp(i+1,0,r.n-1)]*k;
};
export const sample=lerpAt;
export const wrap=s=>((s%LENGTH)+LENGTH)%LENGTH;

// ---- Sections, gates and everything placed on the road ---------------------
export const SECTIONS=[
  {name:"Skyport Station",from:0,color:"#5fe6ff"},
  {name:"Cloudbreaker Cliffs",from:Math.round(M["skyport-end"])+60,color:"#ffb25e"},
  {name:"Forgotten Temple",from:Math.round(M["cliffs-end"]),color:"#6dffb8"},
  {name:"Lightning Bridge",from:Math.round(M.peak),color:"#66d9ff"},
  {name:"Gravity Falls",from:Math.round(M.falls),color:"#7ff0e8"},
  {name:"Thunder Tunnel",from:Math.round(M["tunnel-lead"]),color:"#c88bff"}
];
export const sectionAt=s=>{let i=SECTIONS.length-1;while(i>0 && SECTIONS[i].from>s)i--;return s>M.landing?0:i;};

// Every lap must pass every gate in order.
export const GATES=["skyport-end","h1","h2","h4","temple","hall","spiral-end","bridge","falls","inner-fork","helix-end","tunnel-lead","screw","launch"].map(k=>Math.round(M[k])+4);

const at=(name,off=0)=>Math.round(M[name]+off);
// Boost pads: road, metre, lane.
export const PADS=[
  ["main",70,-5],["main",70,5],["main",at("skyport-end",40),0],
  ["main",at("t1",-60),-3],["main",at("t3",-70),3],
  ["main",at("temple",-60),0],["main",at("spiral-end",30),0],
  ["main",at("bridge",10),-5],["main",at("bridge",10),5],["main",at("break",-42),-5.6],["main",at("break",-42),0],["main",at("break",-42),5.6],["main",at("break-end",30),5],["main",at("break-end",30),-5],["main",at("bridge-end",-40),-5.6],["main",at("bridge-end",-40),0],["main",at("bridge-end",-40),5.6],
  ["main",at("inner-fork",-90),0],["main",at("helix-end",-60),3],
  ["main",at("tunnel",60),0],["main",at("screw",20),0],["main",at("launch",-34),-5.6],["main",at("launch",-34),0],["main",at("launch",-34),5.6],
  ["main",at("landing",60),-5],["main",at("landing",60),5],
  ["leap",Math.round(B.leap.marks.far)+60,0],["passage",150,0],["passage",290,0],["inner",60,0],["rider",20,0]
].map(([road,s,x])=>({road:ROADS.findIndex(r=>r.id===road),s,x}));

// Storm crystals fill the boost tank. Rows trace the good line.
export const CRYSTALS=[];
const row=(road,s,x0,x1=x0,count=5,step=7)=>{
  for(let i=0;i<count;i++) CRYSTALS.push({road:ROADS.findIndex(r=>r.id===road),s:Math.round(s+i*step),x:round(mix(x0,x1,count>1?i/(count-1):0))});
};
row("main",at("skyport-end",-20),-6,6); row("main",at("cliffs",20),3,5); row("main",at("t1",-40),-3,-5); row("main",at("leap-fork",-70),-3,-8,6);
row("main",at("h3",30),-3,3); row("main",at("t4",-40),4,2); row("main",at("cliffs-end",-50),4,4); row("main",at("temple",10),4,3); row("main",at("chasm",-20),-8,-8,3); row("main",at("chasm",8),3,3,6);
row("main",at("spiral",40),4,4,6); row("main",at("spiral-end",-50),3,0); row("main",at("bridge",60),-6,6,6,8); row("main",at("break-end",55),6,-6,6,8);
row("main",at("falls",60),5,5); row("main",at("inner-fork",-60),5,8,6); row("main",at("helix-end",-150),4,-4,6,9); row("main",at("rider-lead",10),-3,-9,5); row("main",at("f1",-30),5,4,4); row("main",at("f2",-30),-4,-4,4);
row("main",at("tunnel",120),-5,5,7,8); row("main",at("screw",30),0,0,8,9); row("main",at("landing",25),0,0,6,8); row("main",at("grid",-60),-5,5);
row("leap",10,0,0,4); row("leap",Math.round(B.leap.marks.far)+30,0,0,8,12); row("passage",70,0,0,10,18); row("inner",30,1,1,8,9); row("rider",30,0,0,12,14);

// ---- The storm -------------------------------------------------------------
// Temple slabs over the chasm. They hold still on lap one, then slide.
export const CHASM={from:at("chasm"),to:at("chasm-end"),ledge:-5.2,
  slabs:[0,1,2].map(i=>({s:at("chasm",9.5+i*16),half:7,x:3.4,wide:5.2,swing:4.6,phase:i*2.1}))};
// Stone fists over the temple floor, from lap two. Each stands on a straight or inside a bend,
// where a kart sliding wide goes clear of it, and leaves the other half of the road open.
export const FISTS=[["temple",-27,3.4],["court",15,4],["spiral",70,-3.4],["spiral",120,3.4],["spiral",170,-3.4]]
  .map(([m,o,x],i)=>({s:at(m,o),x,half:2.7,phase:i*97}));
// Pieces of road that fall away on the last lap. The other side always holds.
export const COLLAPSE=[
  {from:at("h3",38),to:at("h3",80),x0:3.4,x1:99},
  {from:at("bridge",34),to:at("bridge",74),x0:-99,x1:-2},
  {from:at("break-end",50),to:at("break-end",80),x0:2,x1:99},
  {from:at("inner-join",30),to:at("inner-join",64),x0:-99,x1:-2}
];
// Where wind can push you, and where lightning can land.
export const WINDS=[[at("h2",10),at("leap-fork",-10)],[at("h3",10),at("t4")],[at("passage-join"),at("break")],[at("break-end"),at("bridge-end")],[at("falls",60),at("inner-fork")]];
export const STRIKES=[[at("skyport-end"),at("t3")],[at("spiral-end"),at("break",-20)],[at("break-end",8),at("bridge-end",-10)],[at("falls",20),at("rider-fork")],[at("landing",20),LENGTH-20]];
export const inside=(zones,s)=>zones.some(([a,b])=>s>=a && s<b);
export const PASSAGE_WALL=Math.round(B.passage.marks.wall)-6;

// The stretches of a road that are really there, as [from, to, what is left of its width]. Jumps are missing
// altogether; along the chasm and wherever a lane will fall away, only the side that holds is part of the road.
export function laid(k){
  const road=ROADS[k];
  let runs=[[0,road.closed?road.n:road.n-1,null]];
  const cut=(a,b,keep)=>{
    runs=runs.flatMap(run=>{
      const [p,q,had]=run;
      return b<=p||a>=q ? [run] : [[p,a,had],...(keep?[[Math.max(p,a),Math.min(q,b),keep]]:[]),[b,q,had]].filter(([x,y])=>y-x>.5);
    });
  };
  for(const [a,b] of road.gaps) cut(a,b);
  if(!k){
    cut(CHASM.from,CHASM.to,{r:CHASM.ledge});
    for(const c of COLLAPSE) cut(c.from,c.to,c.x0<-50?{l:c.x1,bare:-1}:{r:c.x0,bare:1});
    // The main road steps from wide to narrow at each fork and back at each merge, so it breaks there too.
    for(const o of branches) for(const at of [o.from,o.to]) runs=runs.flatMap(run=>{const [p,q,keep]=run;return at<=p||at>=q?[run]:[[p,at,keep],[at,q,keep]];});
  }
  return runs;
}
