import { ROADS, SECTIONS, LENGTH, LAPS, main } from "./track.js";
import { clock } from "./sim.js";
import { standing } from "./board.js";

// The two boards beside the island gate: the course on the left, times on the right.
const W=1024, H=636, FACE='"Kanit","Arial Narrow",sans-serif';
function sheet(canvas,title){
  const g=canvas.getContext("2d"),back=g.createLinearGradient(0,0,W*.4,H);
  back.addColorStop(0,"#2a1466");back.addColorStop(1,"#120833");g.fillStyle=back;g.fillRect(0,0,W,H);
  g.textBaseline="alphabetic";g.fillStyle="#ffd52e";g.font=`italic 800 64px ${FACE}`;g.textAlign="left";g.fillText(title,48,84);
  return g;
}
function course(canvas){
  const g=sheet(canvas,"The course"),xs=[...main.px],zs=[...main.pz],x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
  // Names run down the left, the course fills the rest.
  const box=[430,60,W-470,H-120],k=Math.min(box[2]/(x1-x0),box[3]/(z1-z0)),ox=box[0]+(box[2]-(x1-x0)*k)/2-x0*k,oz=box[1]+(box[3]-(z1-z0)*k)/2-z0*k;
  const draw=(road,a,b,color,width,dash=[])=>{
    g.beginPath();for(let s=a;s<=b;s+=5){const i=Math.min(road.n-1,s)%road.n;g.lineTo(ox+road.px[i]*k,oz+road.pz[i]*k);}
    const e=Math.min(road.n-1,b)%road.n;g.lineTo(ox+road.px[e]*k,oz+road.pz[e]*k);g.setLineDash(dash);g.strokeStyle=color;g.lineWidth=width;g.stroke();g.setLineDash([]);
  };
  g.lineCap=g.lineJoin="round";
  for(const road of ROADS.slice(1)) draw(road,0,road.n-1,"rgba(255,255,255,.55)",4,[2,11]);
  draw(main,0,LENGTH-1,"#0b0424",24);
  SECTIONS.forEach((q,i)=>draw(main,q.from,i<SECTIONS.length-1?SECTIONS[i+1].from:LENGTH-1,q.color,12));
  g.fillStyle="#fff";g.beginPath();g.arc(ox+main.px[0]*k,oz+main.pz[0]*k,13,0,7);g.fill();
  g.font=`600 35px ${FACE}`;
  SECTIONS.forEach((q,i)=>{const y=166+i*66;g.fillStyle=q.color;g.beginPath();g.arc(62,y-12,11,0,7);g.fill();g.fillStyle="#f3edff";g.fillText(q.name,92,y);});
  g.fillStyle="#bba9ec";g.font=`600 34px ${FACE}`;g.fillText(`${LAPS} laps, 12 karts`,48,H-40);
}
function times(canvas,best,board){
  const g=sheet(canvas,"Times to beat"),y0=214;
  g.fillStyle="#bba9ec";g.font=`600 38px ${FACE}`;g.fillText("Your best",48,154);
  g.fillStyle="#fff";g.font=`italic 800 132px ${FACE}`;g.fillText(best?clock(best):"Not set yet",44,y0+58);
  g.fillStyle="#6a43cf";g.fillRect(48,y0+92,W-96,5);
  if(board?.top.length){
    // Your own row is lit, and if you are further down, a line below says where.
    const list=board.top.slice(0,board.you?4:5);
    list.forEach((row,i)=>{
      const y=y0+158+i*56;g.font=`600 44px ${FACE}`;g.fillStyle=row.mine?"#5fe9ff":i?"#cbbcf3":"#ffd52e";g.textAlign="left";g.fillText(`${i+1}   ${row.name}`,48,y,W-420);
      g.textAlign="right";g.fillText(clock(row.time),W-48,y);
    });
    if(board.you){g.textAlign="left";g.fillStyle="#5fe9ff";g.font=`600 34px ${FACE}`;g.fillText(standing(board),48,H-28,W-96);}
  }
  else{
    g.fillStyle="#f3edff";g.font=`600 46px ${FACE}`;
    [best?"Your best run races you as a ghost.":"Finish three laps to put a time here.","The storm gets worse every lap.","Drive through the gate to start."].forEach((t,i)=>g.fillText(t,48,y0+168+i*72,W-96));
  }
  g.textAlign="left";
}
export function poster(left,right,best,board){course(left);times(right,best,board);}
