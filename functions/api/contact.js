// Cloudflare Pages Function. Keep the sender and API key on the server.
const recipient="tat.upadhyay@gmail.com";
const limit=16384;
const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const configured=env=>Boolean(env.RESEND_API_KEY && env.CONTACT_FROM);

export function onRequestGet({env}){
  return json({ready:configured(env)});
}

async function readPostcard(request){
  if(!request.body || Number(request.headers.get("Content-Length"))>limit) return null;
  const reader=request.body.getReader();
  const buffer=new Uint8Array(limit);
  let offset=0;
  while(true){
    const {value,done}=await reader.read();
    if(done) break;
    if(offset+value.length>limit) {
      await reader.cancel();
      return null;
    }
    buffer.set(value,offset);
    offset+=value.length;
  }
  return JSON.parse(new TextDecoder().decode(buffer.subarray(0,offset)));
}

export async function onRequestPost({request,env}){
  const fail=status=>json({sent:false},status);
  if(request.headers.get("Origin")!==new URL(request.url).origin) return fail(403);
  if(request.headers.get("Content-Type")?.split(";")[0].trim()!=="application/json") return fail(415);
  if(!configured(env)) return fail(503);
  const data=await readPostcard(request).catch(()=>null);
  if(!data || data.website || !["name","email","message"].every(k=>typeof data[k]==="string")) return fail(400);
  const name=data.name.trim(),email=data.email.trim(),message=data.message.trim();
  if(!name || name.length>80 || !message || message.length>2000 || email.length>254 ||
    /[\x00-\x1f\x7f]/.test(data.name+data.email) ||
    !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) return fail(400);
  try{
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",
      headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({
        from:env.CONTACT_FROM, to:[recipient], reply_to:email,
        subject:"Celestial Post Office · Portfolio message",
        text:`From ${name} <${email}>\n\n${message}`
      }),
      signal:AbortSignal.timeout(10000)
    });
    if(response.status===429) return fail(429);
    if(!response.ok || !(await response.json()).id) return fail(502);
    return json({sent:true});
  }catch{
    return fail(502);
  }
}
