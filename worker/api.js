import { MAX_RUN } from "../src/world/raceway/sim.js";

// /api/race, for anything with standings(player) and post(entry).
const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const refuse=(status,reason)=>json({saved:false,reason},status);
const LIMIT=MAX_RUN+1000, ID=/^[0-9a-f-]{36}$/;

// A browser makes up its own secret id. Only a fingerprint of it is stored.
async function fingerprint(id){
  if(typeof id!=="string" || !ID.test(id)) return null;
  const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(id)));
  return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
}
async function read(request){
  if(!request.body) return "";
  const reader=request.body.getReader(), text=new TextDecoder();let size=0,out="";
  for(;;){
    const {value,done}=await reader.read();
    if(done) return out+text.decode();
    if((size+=value.length)>LIMIT){await reader.cancel();return null;}
    out+=text.decode(value,{stream:true});
  }
}
// One household gets a whole block of IPv6 addresses, so the block counts as one.
export function household(address){
  if(!address?.includes(":")) return address||"";
  const [head,tail]=address.split("::"), left=head?head.split(":"):[], right=tail?tail.split(":"):[];
  if(tail!==undefined) while(left.length+right.length<8) left.push("0");
  return [...left,...right].slice(0,4).map(part=>parseInt(part,16).toString(16)).join(":");
}
const down=error=>console.error(JSON.stringify({message:"leaderboard failed",error:error instanceof Error?error.message:String(error)}));

export async function respond(request,board){
  if(request.method==="GET"){
    try{return json(await board.standings(await fingerprint(request.headers.get("X-Racer"))));}
    catch(error){down(error);return json({ready:false},503);}
  }
  if(request.method!=="POST") return refuse(405,"method");
  if(request.headers.get("Origin")!==new URL(request.url).origin) return refuse(403,"origin");
  const text=await read(request);
  if(text===null) return refuse(413,"size");
  let data;try{data=JSON.parse(text);}catch{return refuse(400,"request");}
  const player=await fingerprint(data?.player);
  if(!player) return refuse(400,"request");
  try{
    const {status,body}=await board.post({player,name:data.name,run:data.run,from:household(request.headers.get("CF-Connecting-IP"))});
    return json(body,status);
  }catch(error){down(error);return refuse(503,"down");}
}
