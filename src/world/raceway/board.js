import { COURSE } from "./course.js";
import { replay, cleanName } from "./sim.js";

const BEST="race-best-"+COURSE, NAME="race-name";
const read=key=>{try{return localStorage.getItem(key);}catch{return null;}};
const write=(key,value)=>{try{localStorage.setItem(key,value);}catch{/* private mode */}};

export function personalBest(){
  const run=read(BEST), result=run && replay(run);
  return result ? {run,...result} : null;
}
export function saveBest(run){write(BEST,run);}
export const savedName=()=>read(NAME)||"";
export const saveName=name=>write(NAME,cleanName(name));

// Returns null while no leaderboard is connected. Racing never waits for it.
export async function fetchBoard(){
  try{
    const response=await fetch("/api/race",{signal:AbortSignal.timeout(5000)});
    const data=response.ok && await response.json();
    if(data?.ready!==true || !Array.isArray(data.top)) return null;
    const ghost=data.leader && replay(data.leader.run);
    return {top:data.top,leader:ghost?{name:cleanName(data.leader.name),run:data.leader.run,...ghost}:null};
  }catch{return null;}
}
export async function submitRun(name,run){
  try{
    const response=await fetch("/api/race",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({name:cleanName(name),run}),signal:AbortSignal.timeout(9000)});
    const data=await response.json();
    return response.ok && data.saved ? data : {saved:false,status:response.status};
  }catch{return {saved:false};}
}
