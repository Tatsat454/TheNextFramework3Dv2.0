import { mulberry32 } from "../noise.js";
import { BONE, GLOW, METAL } from "./sculpt.js";

// The three Titans, in the order of TITANS. +Z is the front, and every part is
// drawn around its own joint. The chest keeps the same core for all of them,
// because aiming, dives and the opening plates depend on it.
const both=draw=>{ for(const side of [-1,1]) draw(side,(...q)=>[side*q[0],q[1],q[2]]); };
// Mirror corner points that sit off the centre line.
const pair=points=>points.flatMap(([x,y,z])=>x?[[x,y,z],[-x,y,z]]:[[0,y,z]]);
const gold="#f5b438", brass="#b9762a", ivory="#f3ead6";

// --- Cinder: an obsidian demon with a furnace behind its teeth ---
const obsidian="#2d212c", plate="#4d3139", ember="#70352f", lava="#ff5a1c", hot="#ff9a3a";
const cinder={
  neck:[0,6.9,2.9], scale:1.34, jaw:[0,-.02,.5], extra:[0,-.4,-1.5], hunch:.1, mouth:lava,
  legs(s) {
    s.rock([0,6.6,0],[2.3,1.5,1.9],obsidian);
    both((side,m)=>{
      // Beast legs: thigh forward, hock back, hoof forward again.
      s.rock(m(2.6,5.3,.9),[1.75,2.2,2],obsidian);
      s.rock(m(3.3,5.5,1.7),[1.25,1.8,1.25],plate,{n:12});
      s.gem(m(3.1,3.75,1.5),[.95,.5,.95],lava,GLOW);
      s.limb(m(3,4,1.9),m(3.5,2.2,-1),1.2,.78,ember);
      s.spike(m(3.1,4.1,2.5),m(3.7,5.6,4),.6,obsidian);
      s.spike(m(3.5,2.5,-1),m(4.3,4.3,-3.2),.62,obsidian);
      s.limb(m(3.5,2.5,-1),m(3.6,-.2,1),.86,.98,obsidian);
      s.rock(m(3.55,1.4,.4),[1,1,1],plate,{n:12});
      for(const t of [-1,1]) s.hull([[1.9+t*.1,-1,-.3],[4-t*.1,-1,-.3],[2.3+t*.75,-1,3.3],[2.95+t*.72,-1,3.2],[2.5,.7,.1],[3.5,.7,.1],[2.95+t*.5,.15,2.4]].map(([x,y,z])=>m(x+.65,y,z)),"#1c141d");
    });
  },
  trunk(s) {
    // Plates hang in rows over a molten belly, which shows in every gap.
    s.gem([0,1.5,.15],[2.15,3,1.85],lava,GLOW);
    s.rock([0,1.6,-1],[2.5,3,1.7],obsidian);
    for(let j=0;j<4;j++) {
      const y=2.75-j*1.14,w=2.85-j*.34;
      both((side,m)=>s.hull([[.07,y,2.3],[.07,y-.78,2.45],[.55,y-.2,2.8-j*.1],[w,y+.95,.9],[w*.93,y+.1,1],[w*.9,y+.55,-.2],[.07,y-.3,1.5]].map(q=>m(...q)),j%2?obsidian:plate));
    }
    s.rock([0,4.8,-.5],[4.3,2.7,2.7],obsidian,{n:24});
    both((side,m)=>{
      s.rock(m(2.35,5.2,1.9),[2,1.45,1.25],plate,{n:14});
      s.hull([[.1,5.6,2.9],[.1,6.3,2.5],[2.2,7.2,1.9],[2.4,6.7,2.2],[1.2,6.1,3],[1.2,6.5,1.8]].map(q=>m(...q)),hot,GLOW);
      for(let j=0;j<3;j++) s.spike(m(1.1+j*1.35,6.9-j*.25,-1.9),m(1.7+j*1.9,11.2-j*1.1,-3.6),.92-j*.12,j%2?plate:obsidian);
    });
    s.spike([0,7,-1.9],[0,12,-3.8],1,obsidian);
  },
  skull(s) {
    s.rock([0,.95,-.15],[1.35,1.15,1.5],obsidian,{n:20});
    s.hull(pair([[1.05,.8,.9],[.48,.74,2.8],[.56,.16,3],[1.12,.02,.9],[0,1.3,2.1],[0,.92,3.15]]),plate);
    s.gem([0,-.3,1.5],[.82,.34,1.2],hot,GLOW);
    both((side,m)=>{
      s.hull([[.14,1.02,2.3],[.16,1.5,1.9],[1.35,1.95,1.05],[1.6,1.62,.95],[.5,1.02,2.1],[1.2,1.3,.3],[.1,1.3,1]].map(q=>m(...q)),obsidian);
      s.hull([[.34,.86,2.22],[1.16,1.4,1.5],[1.22,1.06,1.45],[.52,.68,2.16],[.7,1,1.4]].map(q=>m(...q)),hot,GLOW);
      s.hull([[.14,.5,3],[.2,.62,2.98],[.52,.86,2.7],[.5,.72,2.78],[.3,.7,2.5]].map(q=>m(...q)),lava,GLOW);
      for(let j=0;j<5;j++) s.spike(m(.55+j*.11,.14,2.82-j*.42),m(.53+j*.11,-.4-(j%2?.02:.42),2.9-j*.42),.17,ivory,BONE);
      s.spike(m(.24,.14,2.92),m(.22,-.3,2.98),.13,ivory,BONE);
      for(let j=0;j<3;j++) s.spike(m(1.05,.75-j*.35,.1),m(2.5-j*.25,1-j*.85,-1.1),.34,j%2?obsidian:plate);
      s.spike(m(.5,1.9,.2),m(.75,3.1,-1.1),.34,obsidian);
      s.horn([m(.85,1.5,-.2),m(2.3,2.9,-.8),m(4.3,3.35,-.5),m(5.7,2.2,.6),m(5.75,.8,2.1)],.98,.04,11,[obsidian,plate],{hot:3,tip:lava,ring:1.18});
    });
    s.spike([0,1.9,.4],[0,3.4,-1],.4,plate);
  },
  mandible(s) {
    s.hull(pair([[1,.02,0],[.95,-.62,-.05],[.56,-.16,2.1],[.42,-.72,2],[0,-.95,1.8],[0,-.3,2.35]]),obsidian);
    both((side,m)=>{
      for(let j=0;j<4;j++) s.spike(m(.5+j*.12,-.14,2-j*.44),m(.52+j*.12,.34+(j?0:.28),2.06-j*.44),.15,ivory,BONE);
      s.spike(m(.4,-.7,1.6),m(.55,-1.55,2),.24,plate);
    });
    s.spike([0,-.8,1.8],[0,-1.9,2.5],.28,plate);
  },
  upper(s,side,m) {
    s.rock(m(.7,.2,0),[2.6,2.2,2.5],obsidian,{n:20});
    // A crater on each shoulder, full to the brim.
    s.limb(m(1,1,-.1),m(1.5,3.3,-.3),2.25,1.42,plate,0,9);
    s.limb(m(1.44,3.1,-.28),m(1.54,3.46,-.3),1.2,1.2,hot,GLOW,9);
    for(let i=0;i<6;i++) {
      const a=i*1.047+.3,x=1.5+1.32*Math.sin(a),z=-.3+1.32*Math.cos(a);
      s.spike(m(x,3,z),m(x+.38*Math.sin(a),4+.5*(i%2),z+.38*Math.cos(a)),.42,obsidian);
      if(i%2===0) s.limb(m(x,3.25,z+.05),m(x+.55*Math.sin(a),1.7-i*.12,z+.6*Math.cos(a)),.2,.1,lava,GLOW,4);
    }
    s.spike(m(2.6,.8,.2),m(5.2,2.3,-.4),.95,obsidian);
    s.spike(m(2.6,-.3,.3),m(4.6,.2,.1),.74,plate);
    s.rock(m(1.7,-1.8,.1),[1.45,1.9,1.45],plate);
    s.gem(m(1.9,-3.3,.15),[1.1,.5,1.1],lava,GLOW);
  },
  elbow:[1.95,-3.5,.2],
  fore(s,side,m) {
    s.rock([0,-.35,0],[1.2,1,1.2],obsidian);
    s.spike([0,-.2,-.5],m(.7,1.6,-2.8),.7,obsidian);
    s.rock([0,-2,.7],[1.7,1.9,1.65],plate,{n:18});
    for(let j=0;j<3;j++) s.spike(m(1.1,-1.2-j*.8,.3+j*.3),m(2.9-j*.25,.2-j*.8,-.5+j*.3),.6,j%2?plate:obsidian);
    s.limb([0,-3.4,1.2],[0,-3.72,1.32],1.5,1.5,lava,GLOW,8);
    s.rock([0,-4.45,1.6],[1.65,1.1,1.55],obsidian);
    for(let j=0;j<4;j++) {
      const x=side*(-1.2+j*.8);
      s.horn([[x,-4.9,2.3],[x*1.35,-5.9,3.1],[x*1.35,-6.6,4.2],[x*1.1,-6.5,5.6]],.56,.03,5,obsidian,{hot:2,tip:hot});
    }
    s.horn([m(-1.3,-4.3,2),m(-2.3,-5.1,2.9),m(-2,-5.9,4.1)],.52,.03,4,obsidian,{hot:2,tip:hot});
  },
  fist:[0,-5.3,3.7],
  plate(s,side,m) {
    s.hull([[-.84,1.9,.1],[-.84,-2.1,.25],[.5,2.5,.1],[1.45,1.5,-.4],[1.2,-1.1,-.35],[-.1,-2.4,.2],[-.4,1.2,.95],[.35,-.3,1]].map(q=>m(...q)),obsidian);
    s.hull([[-.7,1.3,.85],[-.55,.2,1.08],[.2,1.8,.72],[1.1,1.2,.35],[.5,.3,.98]].map(q=>m(...q)),plate);
    s.limb(m(-.5,-1.6,.82),m(.25,-.1,1.02),.1,.15,hot,GLOW,5);
    s.limb(m(.25,-.1,1.02),m(1.05,.55,.5),.15,.07,hot,GLOW,5);
  },
  // A barbed tail that curls into view beside the legs.
  trail(s) {
    s.horn([[0,0,0],[1.6,-3.6,-2.6],[5,-5.6,-3.6],[8.6,-4.5,-3],[10.2,-1,-2.2]],1.5,.5,11,[obsidian,plate],{ring:1.2});
    for(const [x,y,z,h] of [[2.6,-4,-3,1.9],[4.6,-4.8,-3.6,1.8],[6.6,-4.5,-3.4,1.6],[8.4,-3.7,-3,1.4]]) s.spike([x,y,z],[x-.5,y+h,z-.5],.5,obsidian);
    s.gem([10.3,-.5,-2.1],[.95,.95,.95],lava,GLOW,0,0);
    for(let i=0;i<8;i++) {
      const a=i*2.4,y=1-(i+.5)/4,r=Math.sqrt(1-y*y),x=r*Math.cos(a),z=r*Math.sin(a);
      s.spike([10.3+.4*x,-.5+.4*y,-2.1+.4*z],[10.3+2.3*x,-.5+2.3*y,-2.1+2.3*z],.52,i%2?obsidian:plate);
    }
  },
};

// --- Atlas: a mountain warlord, still carrying the ruins of a temple ---
const stone="#474165", slab="#6a6590", deep="#2a2444", marble="#efe2cc", worn="#c8b6aa";
const atlas={
  neck:[0,6.7,2.9], scale:1.42, jaw:[0,-.12,.35], hunch:.13, mouth:"#d98a1f",
  legs(s) {
    s.rock([0,6.5,.1],[2.7,1.6,2],deep);
    both((side,m)=>{
      s.rock(m(2.9,5,.4),[2.15,2.2,2.1],stone,{turn:[0,0,side*.3]});
      s.rock(m(3.9,2.1,.3),[1.9,2.2,1.95],deep);
      s.rock(m(3.6,3.7,2),[1.4,1.4,.85],slab,{n:12});
      s.hull([[1.3,-1,-1.5],[4.5,-1,-1.3],[1.3,-1,2.6],[4.7,-1,2.4],[1.9,1,-1],[4,1.1,-.9],[1.7,.5,2.2],[4.2,.4,2.1]].map(([x,y,z])=>m(x*1.08+.75,y,z)),stone);
      for(let j=0;j<3;j++) s.rock(m(2.7+j*1.22,-.45,3),[.62,.62,.85],slab,{n:10,square:.7});
    });
  },
  trunk(s) {
    s.rock([0,.7,.2],[2.5,2.5,1.9],deep);
    s.rock([0,4.2,-.3],[4.8,3.1,2.9],stone,{n:24});
    s.rock([0,7.3,-2.2],[5,3.1,2.9],deep,{n:24});
    both((side,m)=>{
      for(let j=0;j<3;j++) s.rock(m(.88,1.95-j*1.05,1.9-j*.14),[.86,.62,.6],j%2?stone:slab,{n:11,square:.65});
      s.rock(m(2.35,5.1,2.1),[2.05,1.5,1.3],slab,{n:14});
      s.rock(m(3,7.3,-.1),[2,1.6,1.9],stone);
      s.spike(m(3.6,8.6,-2.2),m(5.2,12,-3.4),1.35,deep,0,5);
      s.spike(m(4.8,7.6,-2.2),m(7.3,9.9,-3.3),1.2,stone,0,5);
    });
    // The temple leans with the mountain that grew through it.
    const lean=.24,place=(x,y,z)=>[2.9+.86*(x*Math.cos(lean)+y*Math.sin(lean)),9.2+.86*(y*Math.cos(lean)-x*Math.sin(lean)),z-2.3];
    const block=(x,y,z,w,h,d,c)=>s.hull([-1,1].flatMap(a=>[-1,1].flatMap(b=>[-1,1].map(e=>place(x+a*w/2,y+b*h/2,z+e*d/2)))),c,BONE);
    block(0,0,0,5.2,.5,2.8,worn);
    block(0,.35,0,4.7,.3,2.4,marble);
    for(const x of [-1.95,-.65,.65,1.95]) s.limb(place(x,.4,1),place(x,2.3,1),.3,.25,marble,BONE,7);
    for(const x of [-1.95,1.95]) s.limb(place(x,.4,-1),place(x,2.3,-1),.3,.25,worn,BONE,7);
    block(0,2.5,0,4.8,.42,2.5,marble);
    s.hull([[-2.6,2.7,-1.3],[2.6,2.7,-1.3],[-2.6,2.7,1.3],[2.6,2.7,1.3],[0,3.9,-1.3],[0,3.9,1.3]].map(q=>place(...q)),worn,BONE);
    for(const [x,y,z,dx,h] of [[-4.1,8.5,-1.2,-1.3,2.9],[-1.9,9.4,-2.4,-.3,2.3]]) {
      s.limb([x,y,z],[x+dx,y+h,z-.3],.55,.48,marble,BONE,8);
      s.limb([x+dx*.96,y+h*.96,z-.29],[x+dx*1.14,y+h*1.14,z-.33],.74,.78,worn,BONE,8);
    }
  },
  skull(s) {
    s.rock([0,.8,0],[1.42,1.4,1.45],stone,{n:20});
    s.hull(pair([[1.1,.5,1.1],[.5,.8,1.9],[.74,-.16,1.92],[1.2,-.1,1],[.16,1,2.05],[.24,.26,2.3]]),slab);
    s.gem([0,-.42,1.15],[.84,.36,.86],"#d98a1f",GLOW);
    both((side,m)=>{
      s.hull([[.06,.86,2.4],[.06,1.42,2.1],[1.5,1.95,1.45],[1.78,1.5,1.2],[.4,.84,2.25],[1.3,1.3,.5],[.06,1.5,1.2]].map(q=>m(...q)),slab);
      s.hull([[.3,.74,2.12],[1.22,1.26,1.72],[1.3,.88,1.62],[.5,.56,2.06],[.7,.9,1.4]].map(q=>m(...q)),"#ffab2e",GLOW);
      s.hull([[.05,.22,2.34],[.07,.56,2.24],[.3,.28,2.2],[.16,.3,2]].map(q=>m(...q)),"#150f24",BONE);
      s.hull([[.72,.5,1.7],[1.62,.72,1.1],[1.5,.1,1],[.82,.16,1.78],[1.2,.5,.5]].map(q=>m(...q)),stone);
      for(let j=0;j<3;j++) s.spike(m(.2+j*.3,-.12,2.02-j*.16),m(.2+j*.3,-.5-(j===1?.42:.06),2.08-j*.16),.18,ivory,BONE);
    });
    s.limb([0,1.66,0],[0,2.14,-.05],1.5,1.58,gold,METAL,9);
    for(let i=0;i<9;i++) {
      const a=i*.698,tall=i===0?3:i===4?.5:1.3+.75*(i%2)+(i===1||i===8?.6:0);
      const [x,z]=[Math.sin(a),Math.cos(a)];
      // One point of the crown has been broken off.
      s.limb([1.42*x,1.95,1.42*z],[1.85*x,2.1+tall,1.85*z-.15],.44,i===4?.3:.02,i%2?brass:gold,METAL,4);
    }
  },
  mandible(s) {
    s.hull(pair([[1.34,.05,0],[1.3,-.8,.05],[1.02,-.2,1.6],[.72,-1.15,1.72],[0,-1.25,1.7],[0,-.22,1.92]]),stone);
    both((side,m)=>{
      for(let j=0;j<3;j++) s.spike(m(.18+j*.33,-.2,1.78-j*.16),m(.2+j*.4,.22+(j===2?.85:.05),1.9-j*.1),.18+(j===2?.1:0),ivory,BONE);
      s.spike(m(.6,-1,1.4),m(.9,-1.75,1.8),.34,deep);
    });
    s.spike([0,-1,1.5],[0,-1.95,2.1],.4,deep);
  },
  upper(s,side,m) {
    s.rock(m(.95,.5,-.1),[3,2.5,2.8],stone,{n:22});
    s.rock(m(1.7,2,.1),[2.2,1.4,2],slab,{n:14});
    s.spike(m(1.5,2.2,-.6),m(2.9,5.4,-1.7),1.15,deep,0,5);
    s.spike(m(2.9,1.5,0),m(5.3,3.8,-.7),1,stone,0,5);
    s.spike(m(3,.2,.4),m(5,.9,.3),.85,deep,0,5);
    s.rock(m(1.75,-2,.1),[1.6,2.1,1.6],deep);
  },
  elbow:[1.95,-3.4,.2],
  fore(s,side,m) {
    s.rock([0,-.2,0],[1.4,1.3,1.4],deep);
    s.rock(m(.1,-2,.7),[2.4,2.2,2.25],stone,{n:22});
    s.limb(m(1.5,-1.5,-.2),m(3.1,1,-1),.46,.4,marble,BONE,7);
    s.limb(m(3,.85,-.95),m(3.28,1.28,-1.1),.62,.65,worn,BONE,7);
    s.limb([0,-3.25,1],[0,-3.95,1.22],2.3,2.36,gold,METAL,10);
    for(let i=0;i<7;i++) {
      const a=i*.898;
      s.spike([2.1*Math.sin(a),-3.6,1.1+2.1*Math.cos(a)],[3.15*Math.sin(a),-3.66,1.1+3.15*Math.cos(a)],.4,i%2?brass:gold,METAL);
    }
    s.rock([0,-5.3,1.6],[2.55,1.9,2.2],slab,{n:20});
    for(let j=0;j<4;j++) {
      const x=-1.68+j*1.12;
      s.rock([x,-5.45,3.5],[.58,1.12,.78],j%2?stone:slab,{n:12,square:.8});
      s.spike([x,-4.75,3.9],[x,-4.45,5.4],.48,gold,METAL);
    }
    s.rock(m(-1.9,-5.3,2.6),[.62,.66,1.1],stone,{n:10});
    // Whatever held him, he broke it.
    for(let j=0;j<5;j++) s.ringlet(m(2.2+.05*j,-4.1-j*.62,.9),.36,.11,j%2?brass:gold,METAL,j%2?1.57:.2);
  },
  fist:[0,-4.9,3.3],
  plate(s,side,m) {
    s.hull([[-.84,2,.1],[-.84,-2.2,.2],[.7,2.5,0],[1.6,1.3,-.35],[1.4,-1.3,-.35],[.1,-2.5,.1],[-.4,1,.95],[.5,-.6,.98],[-.5,-1.2,.85]].map(q=>m(...q)),slab);
    s.hull([[-.84,1.2,.55],[-.84,.1,.9],[.1,1.7,.62],[1.25,.8,.4],[.5,-.1,1.12],[-.3,.5,1.15]].map(q=>m(...q)),stone);
    s.limb(m(1.1,1.5,.28),m(1.2,-1.1,.3),.2,.2,gold,METAL,4);
    s.limb(m(-.1,-1.5,.92),m(.15,-.1,1.15),.1,.15,"#ffab2e",GLOW,5);
    s.limb(m(.15,-.1,1.15),m(-.2,1.25,.98),.15,.06,"#ffab2e",GLOW,5);
  },
};

// --- Rime: a starved frost lich with a beating heart behind its ribs ---
const bone="#b4d0e2", ice="#6ea3c9", steel="#375c86", abyss="#131d33", pale="#eefaff", night="#0b1424";
const rime={
  neck:[0,7.75,2.1], scale:1.42, jaw:[0,-.05,.25], extra:[0,7.1,-1.5], hunch:.05, mouth:"#1fa9bd",
  legs(s) {
    s.hull(pair([[2.3,7.9,-.3],[1,6.5,1.1],[0,5.1,1.2],[.5,7.2,1.3],[1.1,6.5,-.9]]),bone,BONE);
    both((side,m)=>{
      s.limb(m(1.2,6.8,0),m(2,3.7,.8),.86,.56,abyss);
      s.hull([[1,6.6,.7],[2,6.9,.4],[2.5,4.5,1],[1.7,4,1.5],[1.6,5.6,1.5]].map(q=>m(...q)),steel);
      s.rock(m(2,3.7,.9),[.7,.9,.7],bone,{k:BONE,n:12});
      s.spike(m(2,4,1.3),m(2.3,5.7,2.5),.46,ice);
      s.limb(m(2,3.7,.7),m(2.6,0,-.1),.62,.42,abyss);
      s.hull([[1.6,3.4,1.1],[2.4,3.5,1.2],[2.6,.3,.6],[2.1,2.2,1.9],[2.9,2.4,.3]].map(q=>m(...q)),ice);
      s.spike(m(2.3,2.6,-.1),m(2.9,4.3,-2.3),.4,ice);
      for(const t of [-1,1]) s.hull([[2.3,-1,-1],[3,-1,-1],[2.7+t*.95,-1,3.4],[2.6,.6,-.2],[2.65+t*.55,-.3,1.2]].map(q=>m(...q)),t<0?steel:ice);
      for(let j=0;j<3;j++) s.spike(m(.45+j*.62,6.5,.9-j*.2),m(.5+j*.85,2.2+j*1.1,1.5-j*.2),.5,j%2?steel:ice);
    });
  },
  trunk(s) {
    for(let j=0;j<5;j++) {
      s.rock([0,.05+j*.82,-.5],[.66,.44,.72],bone,{k:BONE,n:10});
      s.spike([0,.05+j*.82,-.9],[0,.6+j*.82,-2.4],.3,ice);
    }
    s.rock([0,4.5,-.7],[2.2,2.7,1.5],night,{k:BONE,n:18});
    both((side,m)=>{
      for(let j=0;j<5;j++) {
        const y=5.9-j*.84,w=3.05-j*.24;
        s.horn([m(.2,y+.35,-1.5),m(w*.8,y+.4,-1.2),m(w,y+.05,.3),m(w*.9,y-.22,2)],.34,.27,4,j%2?ice:bone,{k:BONE,sides:5,ring:1});
      }
      s.hull([[.2,7.3,1.3],[.2,6.5,1.9],[4,7,-.2],[3.7,6.2,.5],[2.3,7.8,-.9],[1.6,6.3,1.9]].map(q=>m(...q)),bone,BONE);
      for(let j=0;j<3;j++) s.spike(m(1+j*1.05,6.9,1.6-j*.3),m(1.5+j*1.5,5.4+j*.25,2.9-j*.4),.5,j%2?ice:pale);
    });
    // A mane of blades, longest at the shoulders.
    const rng=mulberry32(73);
    for(let i=0;i<30;i++) {
      const a=-.35+i/29*3.84,row=i%3,len=(2.2+rng()*1.7)*(1+.5*Math.abs(Math.cos(a)))-row*.35;
      const x=Math.cos(a),y=Math.sin(a),r=1.7+.9*Math.abs(x);
      s.spike([x*r*1.3,6.9+y*.9,-.5-row*.5],[x*(r*1.3+len),7+y*(.9+len*.92),-1.3-row*.95],.5+rng()*.16,[pale,"#1a2b4c",ice][row]);
    }
    s.hull([[0,5.2,2.9],[1.15,4.2,2.9],[-1.15,4.2,2.9],[0,2.1,2.9],[0,3.9,4.05],[0,3.9,2.1]],"#66f2ff",GLOW);
  },
  skull(s) {
    s.rock([0,1.2,-.05],[1.18,1.25,1.4],bone,{k:BONE,n:22});
    s.hull(pair([[1.02,.78,.9],[.62,.66,1.62],[.5,-.2,1.7],[.94,-.02,.7],[0,1,1.72]]),bone,BONE);
    s.gem([0,-.35,.9],[.66,.3,.68],"#1fa9bd",GLOW);
    both((side,m)=>{
      s.hull([[.12,.72,1.78],[.2,1.12,1.74],[1.12,1.44,1.2],[1.12,.72,1.16],[.6,.36,1.66],[.6,.8,.9]].map(q=>m(...q)),night,BONE);
      s.hull([[.2,.78,1.96],[.98,1.24,1.62],[1,.98,1.58],[.46,.62,1.9],[.6,.8,1.3]].map(q=>m(...q)),"#59f0ff",GLOW);
      s.hull([[.05,1,2.1],[.05,1.5,1.76],[1.2,1.9,1.2],[1.4,1.48,1.1],[.34,1.02,2],[.9,1.3,.5]].map(q=>m(...q)),bone,BONE);
      s.gem(m(.14,.3,1.7),[.12,.24,.12],night,BONE,-side*.3);
      for(let j=0;j<4;j++) s.spike(m(.11+j*.19,-.14,1.72-j*.17),m(.11+j*.18,-.62-(j===2?.42:0),1.78-j*.17),.12,"#f6fdff",BONE);
      // Antlers: one long beam and the points that branch off it.
      const beam=[m(.65,1.9,-.1),m(1.9,2.8,-.5),m(3.4,3.5,-.5),m(4.1,5.2,-.1)];
      s.horn(beam,.46,.03,7,[bone,ice],{k:BONE,sides:5,ring:1.05});
      for(const [a,b,r] of [[[1.3,2.35,-.35],[1.1,4,.3],.24],[[2.2,2.95,-.5],[2.1,5,.1],.25],[[3.1,3.3,-.5],[5,3.5,.3],.24],[[3.75,4.1,-.35],[5.1,4.9,.3],.19],[[2.6,3.1,-.5],[3.3,2.1,.7],.2]]) s.spike(m(...a),m(...b),r,ice,BONE);
    });
  },
  mandible(s) {
    s.hull(pair([[.9,.05,.1],[.84,-.55,.15],[.5,-.3,1.4],[.34,-.85,1.38],[0,-.3,1.56]]),bone,BONE);
    both((side,m)=>{ for(let j=0;j<3;j++) s.spike(m(.12+j*.18,-.26,1.46-j*.16),m(.12+j*.18,.2+(j===2?.28:0),1.54-j*.16),.11,"#f6fdff",BONE); });
    for(let j=-2;j<=2;j++) s.spike([j*.24,-.6,1.25-.08*j*j],[j*.34,-1.9+.3*Math.abs(j),2],.26,j%2?ice:pale);
  },
  upper(s,side,m) {
    s.rock(m(.2,.1,0),[1.45,1.3,1.4],bone,{k:BONE,n:14});
    for(let j=0;j<5;j++) s.spike(m(.5+j*.18,.9-j*.45,-.2),m(2.7+1.2*Math.sin(j*.9),4.5-j*1.25,-1.2+j*.2),.62-.04*j,j%2?pale:ice);
    s.limb(m(.2,0,0),m(1.9,-3.5,.1),.84,.58,abyss);
    s.hull([[.6,-.4,.9],[1.7,-.5,.6],[2.2,-2.9,.5],[1.5,-3.1,.9],[1.3,-1.6,1.3]].map(q=>m(...q)),steel);
  },
  elbow:[1.95,-3.6,.1],
  fore(s,side,m) {
    s.rock([0,0,0],[.78,.78,.78],bone,{k:BONE,n:12});
    s.spike([0,.1,-.2],m(1.1,2.7,-2.6),.55,ice);
    s.limb([0,0,0],[0,-3.4,1.5],.62,.5,abyss);
    s.hull([[.5,-.5,.8],[-.5,-.5,.8],[.75,-2.9,1.6],[-.75,-2.9,1.6],[0,-1.8,1.9],[.8,-1.4,.3]].map(q=>m(...q)),ice);
    for(let j=0;j<3;j++) s.spike(m(.4,-.9-j*.8,.4+j*.35),m(2.5-j*.3,.5-j*.85,-.7+j*.3),.42,j%2?pale:ice);
    s.rock([0,-3.9,1.9],[1.15,.85,.85],bone,{k:BONE,n:14});
    for(let j=0;j<4;j++) {
      const x=side*(-1+j*.68);
      s.horn([[x,-4.3,2.2],[x*1.75,-5.5,2.8],[x*1.95,-6.6,3.9],[x*1.5,-6.9,5.5]],.38,.02,5,j%2?bone:ice,{k:BONE,sides:5,hot:1,tip:"#a5f6ff",ring:1.15});
    }
    s.horn([m(-.9,-3.9,2.1),m(-2.3,-4.7,2.9),m(-2.1,-5.8,4.2)],.38,.02,4,bone,{k:BONE,sides:5,hot:1,tip:"#a5f6ff"});
  },
  fist:[0,-5.2,3.4],
  // Half a ribcage each, so the core opens like a pair of gates.
  plate(s,side,m) {
    for(let j=0;j<5;j++) {
      const y=1.95-j*.84;
      s.horn([m(1.85-j*.18,y+.05,-2.1),m(1.6-j*.15,y-.1,-.7),m(.5,y-.28,.15),m(-.74,y-.4,.3)],.33,.25,4,j%2?ice:bone,{k:BONE,sides:5,ring:1.05});
    }
    s.hull([[-.87,2.1,.1],[-.42,1.8,.42],[-.87,-2.3,.05],[-.5,-1.6,.42],[-.87,.1,.72]].map(q=>m(...q)),pale,BONE);
  },
  // The cape is a curtain of icicles hanging off the shoulders.
  trail(s) {
    for(let i=0;i<11;i++) {
      const x=(i-5)*.86,long=10.4-Math.abs(i-5)*.62-(i%2)*1.9,z=-.35*Math.cos((i-5)*.3);
      s.hull([[x-.62,0,z],[x+.62,0,z],[x,.1,z-.5],[x*1.5,-long,z-1.9],[x*1.25+.62,-long*.55,z-1],[x*1.25-.62,-long*.55,z-1],[x*1.25,-long*.5,z-.5]],["#1a2b4c","#263e68",steel][i%3]);
    }
  },
};
export const BODIES=[cinder,atlas,rime];
