import test from "node:test";
import assert from "node:assert/strict";
import { SOCIALS, stations, walk, turn } from "../src/world/socials.js";
import { createFollowCamera } from "../src/world/followCamera.js";
import { postcard } from "../worker/contact.js";

const origin="https://example.test";
const draft={name:"Reader",email:"reader@example.com",message:"Hello, Sam!"};
// A stand-in for what Cloudflare gives the Worker: a mail service and two limits.
function office({send=()=>({messageId:"accepted"}),mine=()=>true,all=()=>true}={}){
  const sent=[],keys=[];
  const limit=allow=>({limit:async({key})=>{keys.push(key);return {success:allow(key)};}});
  return {sent,keys,CONTACT_FROM:"sam@post.example.test",POSTCARDS:limit(mine),MAILBAG:limit(all),
    EMAIL:{async send(mail){sent.push(mail);return send(mail);}}};
}
const send=(body,env,{site=origin,type="application/json",method="POST"}={})=>postcard(new Request(origin+"/api/contact",{
  method,headers:{Origin:site,"Content-Type":type,"CF-Connecting-IP":"203.0.113.7"},
  body:typeof body==="string"?body:JSON.stringify(body)
}),env);
const ready=async env=>(await postcard(new Request(origin+"/api/contact"),env)).json();

test("All five mailboxes are approachable with safe clearance and open aisles",()=>{
  assert.equal(new Set(SOCIALS.map(s=>s.url)).size,5);
  for(const m of stations){
    const pos={x:m.x,z:6};
    for(let i=0;i<130;i++) walk(pos,0,-.147);
    assert.ok(pos.z-m.z>2.3 && pos.z-m.z<3.84);
  }
  const p={x:1.325,z:7.83};
  for(let i=0;i<145;i++) walk(p,0,-.147);
  assert.ok(p.z< -8 && Math.hypot(p.x,p.z)<=8.651);
});

test("Dragging turns the post office camera the same way as the island camera",()=>{
  for(const [dx,dy] of [[40,0],[-40,0],[0,40],[0,-40]]){
    const listeners={};
    const canvas={addEventListener:(type,fn)=>listeners[type]=fn,setPointerCapture(){},hasPointerCapture:()=>false};
    const {state}=createFollowCamera({},canvas);
    const {targetTheta,targetPhi}=state;
    listeners.pointerdown({button:0,pointerId:1,clientX:0,clientY:0});
    listeners.pointermove({pointerId:1,clientX:dx,clientY:dy});
    const view=turn({yaw:0,pitch:0},dx,dy);
    assert.equal(Math.sign(view.yaw),Math.sign(state.targetTheta-targetTheta));
    // A larger orbit angle lowers the camera, so it looks further up.
    assert.equal(Math.sign(view.pitch),Math.sign(state.targetPhi-targetPhi));
  }
  assert.equal(turn({yaw:0,pitch:0},0,-9999).pitch,1.32);
  assert.equal(turn({yaw:0,pitch:0},0,9999).pitch,-1.12);
});

test("Sam only offers to send once there is a mail service and a sender",async()=>{
  const env=office();
  assert.deepEqual(await ready(env),{ready:true});
  for(const missing of [{EMAIL:undefined},{CONTACT_FROM:""},{CONTACT_FROM:undefined}]){
    assert.deepEqual(await ready({...env,...missing}),{ready:false});
    assert.equal((await send(draft,{...env,...missing})).status,503);
  }
  assert.equal(env.sent.length,0);
});
test("Nothing is sent for invalid or cross-origin postcards",async()=>{
  const env=office();
  for(const bad of [{name:" "},{email:"a@b"},{email:"a@example.com\nBcc:x@y.com"},{name:"A\r\nBcc: x@y.com"},
      {website:"bot"},{message:" "},{message:123},{message:"x".repeat(2001)}]){
    assert.equal((await send({...draft,...bad},env)).status,400);
  }
  for(const body of ["???","null","[]"]) assert.equal((await send(body,env)).status,400);
  assert.equal((await send({...draft,overflow:"x".repeat(16500)},env)).status,400);
  assert.equal((await send(draft,env,{site:"https://elsewhere.test"})).status,403);
  assert.equal((await send(draft,env,{type:"text/plain"})).status,415);
  assert.equal((await send(draft,env,{method:"PUT"})).status,405);
  assert.equal(env.sent.length,0);
  assert.equal(env.keys.length,0,"a mistyped form doesn't use up anyone's postcards");
});
test("Only the portfolio address gets a plain-text postcard with the visitor's reply address",async()=>{
  const env=office();
  const response=await send({...draft,to:"ignored@example.com",subject:"ignored"},env);
  assert.deepEqual(await response.json(),{sent:true});
  const [mail]=env.sent;
  assert.equal(mail.to,SOCIALS.find(s=>s.id==="email").address);
  assert.equal(mail.from.email,env.CONTACT_FROM);
  assert.ok(mail.from.name);
  assert.equal(mail.replyTo,draft.email);
  assert.ok(mail.text.includes(draft.message) && mail.text.includes(draft.name) && mail.text.includes(draft.email));
  assert.notEqual(mail.subject,"ignored");
  assert.ok(!mail.html && !mail.cc && !mail.bcc);
});
test("One visitor, and everybody together, can only send so many",async()=>{
  for(const limits of [{mine:()=>false},{all:()=>false}]){
    const env=office(limits), response=await send(draft,env);
    assert.equal(response.status,429);
    assert.deepEqual(await response.json(),{sent:false});
    assert.equal(env.sent.length,0);
  }
  const env=office();await send(draft,env);
  assert.deepEqual(env.keys,["203.0.113.7","everybody"]);
});
test("A failed send is never reported as delivered, and the log holds no personal details",async t=>{
  const log=t.mock.method(console,"error",()=>{});
  const refuse=code=>()=>{throw Object.assign(Error("private reader@example.com"),{code});};
  for(const [how,expected] of [[refuse("E_RATE_LIMIT_EXCEEDED"),429],[refuse("E_DAILY_LIMIT_EXCEEDED"),429],
      [refuse("E_SENDER_DOMAIN_NOT_CONFIGURED"),502],[()=>{throw new TypeError("private");},502],[()=>({}),502],[()=>undefined,502]]){
    const response=await send(draft,office({send:how}));
    assert.equal(response.status,expected);
    assert.deepEqual(await response.json(),{sent:false});
  }
  const written=JSON.stringify(log.mock.calls.map(c=>c.arguments));
  assert.ok(written.includes("E_SENDER_DOMAIN_NOT_CONFIGURED"));
  assert.ok(!/private|reader@|Hello/.test(written));
});
