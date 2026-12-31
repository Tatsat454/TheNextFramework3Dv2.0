import { json, read, sameSite, sender } from "./http.js";

// /api/contact: Sam's postcards, sent with Cloudflare Email Service.
// They only ever go to this address, whatever the browser asks for.
const recipient="tat.upadhyay@gmail.com";
const LIMIT=16384;
const configured=env=>Boolean(env.EMAIL && env.CONTACT_FROM);
const fail=status=>json({sent:false},status);

function check(text){
  let data;try{data=JSON.parse(text);}catch{return null;}
  // People never see the website field, so only a bot fills it in.
  if(!data || data.website || !["name","email","message"].every(k=>typeof data[k]==="string")) return null;
  const name=data.name.trim(),email=data.email.trim(),message=data.message.trim();
  if(!name || name.length>80 || !message || message.length>2000 || email.length>254 ||
    /[\x00-\x1f\x7f]/.test(data.name+data.email) ||
    !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) return null;
  return {name,email,message};
}

export async function postcard(request,env){
  if(request.method==="GET") return json({ready:configured(env)});
  if(request.method!=="POST") return fail(405);
  if(!sameSite(request)) return fail(403);
  if(request.headers.get("Content-Type")?.split(";")[0].trim()!=="application/json") return fail(415);
  if(!configured(env)) return fail(503);
  const card=check(await read(request,LIMIT));
  if(!card) return fail(400);
  try{
    if(!(await env.POSTCARDS.limit({key:sender(request)})).success) return fail(429);
    if(!(await env.MAILBAG.limit({key:"everybody"})).success) return fail(429);
    const result=await env.EMAIL.send({
      from:{email:env.CONTACT_FROM,name:"Sam at the Celestial Post Office"}, to:recipient, replyTo:card.email,
      subject:"Celestial Post Office · Portfolio message",
      text:`From ${card.name} <${card.email}>\n\n${card.message}`
    });
    return result?.messageId ? json({sent:true}) : fail(502);
  }catch(error){
    // The code only: the message could quote the visitor.
    console.error(JSON.stringify({message:"postcard failed",code:error?.code??error?.name??"unknown"}));
    return fail(/^E_(RATE|DAILY)_LIMIT_EXCEEDED$/.test(error?.code) ? 429 : 502);
  }
}
