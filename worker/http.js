// Shared by the leaderboard and the post office.
export const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export const sameSite=request=>request.headers.get("Origin")===new URL(request.url).origin;

// The body as text, or null once it is longer than the limit in bytes.
export async function read(request,limit){
  if(!request.body) return "";
  const reader=request.body.getReader(), text=new TextDecoder();let size=0,out="";
  for(;;){
    const {value,done}=await reader.read();
    if(done) return out+text.decode();
    if((size+=value.length)>limit){await reader.cancel();return null;}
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
export const sender=request=>household(request.headers.get("CF-Connecting-IP"));
