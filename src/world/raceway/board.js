import { COURSE } from "./track.js";
import { replay, cleanName, clock, ordinal } from "./sim.js";

const BEST="race-best-"+COURSE, NAME="race-name", RACER="race-racer";
const read=key=>{try{return localStorage.getItem(key);}catch{return null;}};
const write=(key,value)=>{try{localStorage.setItem(key,value);}catch{/* private mode */}};

export function personalBest(){
  const run=read(BEST), result=run && replay(run);
  return result ? {run,...result} : null;
}
export function saveBest(run){write(BEST,run);}
export const savedName=()=>read(NAME)||"";
export const saveName=name=>write(NAME,cleanName(name));

// There are no accounts. A browser that posts a time makes up a secret id, and
// that is what makes a row yours.
let made=null;
const mine=()=>read(RACER)||made;
function racerId(){
  if(!mine()){made=crypto.randomUUID();write(RACER,made);}
  return mine();
}

// A slow phone can be busy drawing for seconds while an answer waits to be read.
const patience=()=>AbortSignal.timeout(25_000);

// Returns null while no leaderboard is connected. Racing never waits for it.
export async function fetchBoard(){
  try{
    const id=mine(), response=await fetch("/api/race",{headers:id?{"X-Racer":id}:{},signal:patience()});
    const data=response.ok && await response.json();
    if(data?.ready!==true || !Array.isArray(data.top)) return null;
    const ghost=data.leader && replay(data.leader.run);
    return {...data,leader:ghost?{name:cleanName(data.leader.name),run:data.leader.run,...ghost}:null};
  }catch{return null;}
}
export async function submitRun(name,run){
  try{
    const response=await fetch("/api/race",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({player:racerId(),name:cleanName(name),run}),signal:patience()});
    return await response.json();
  }catch{return {saved:false,reason:"down"};}
}

// Eight rows. If you are further down, the last one is yours.
const ROWS=8;
export function rows({top,you}){
  const list=top.slice(0,ROWS).map((r,i)=>({...r,place:i+1}));
  if(you?.rank>ROWS) list.splice(ROWS-1,1,{name:you.name,time:you.time,place:you.rank,mine:true});
  return list;
}
export function standing({you,total}){
  if(!you) return "";
  if(!you.ahead) return total>1?`You're 1st of ${total}.`:"You're 1st, and the only one on the board.";
  const gap=you.time-you.ahead.time, place=`You're ${ordinal(you.rank)} of ${total}, `;
  return place+(gap?`${(gap/1000).toFixed(2)} seconds behind ${you.ahead.name}.`:`level with ${you.ahead.name}, who was there first.`);
}
export const REFUSED={
  name:"That name has no letters or numbers in it. Try another.",
  rude:"That name can't go on the board. Try another.",
  copied:"Someone has already posted this exact race.",
  busy:"Too many times posted in the last minute. Wait a moment and try again.",
  blocked:"This device can't post to the board."
};
export const slower=({you})=>`Your ${clock(you.time)} is still your best on the board.`;
