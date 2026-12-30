import test from "node:test";
import assert from "node:assert/strict";
import { SOCIALS, stations, walk, turn } from "../src/world/socials.js";
import { createFollowCamera } from "../src/world/followCamera.js";
import { onRequestGet, onRequestPost } from "../functions/api/contact.js";

const origin="https://example.test";
const env={RESEND_API_KEY:"test-token",CONTACT_FROM:"post@example.test"};
const draft={name:"Reader",email:"reader@example.com",message:"Hello, Sam!"};
const send=(body,settings=env,site=origin)=>onRequestPost({
  env:settings,
  request:new Request(origin+"/api/contact",{
    method:"POST",headers:{Origin:site,"Content-Type":"application/json"},
    body:typeof body==="string"?body:JSON.stringify(body)
  })
});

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

test("Mail readiness reveals no secrets and fails closed without a sender",async()=>{
  assert.deepEqual(await onRequestGet({env}).json(),{ready:true});
  assert.deepEqual(await onRequestGet({env:{}}).json(),{ready:false});
  assert.equal((await send(draft,{})).status,503);
});
test("No outgoing request for invalid or cross-origin submissions",async t=>{
  const stub=t.mock.method(globalThis,"fetch",()=>Response.json({id:"unexpected"}));
  for(const bad of [{name:" "},{email:"a@b"},{email:"a@example.com\nBcc:x@y.com"},
      {website:"bot"},{message:" "},{message:123},{message:"x".repeat(2001)}]){
    assert.equal((await send({...draft,...bad})).status,400);
  }
  assert.equal((await send("???")).status,400);
  assert.equal((await send({...draft,overflow:"x".repeat(16500)})).status,400);
  assert.equal((await send(draft,env,"https://elsewhere.test")).status,403);
  assert.equal(stub.mock.callCount(),0);
});
test("Only the configured recipient gets a plain-text postcard with the visitor's reply address",async t=>{
  const stub=t.mock.method(globalThis,"fetch",()=>Response.json({id:"accepted"}));
  const response=await send({...draft,to:"ignored@example.com",subject:"ignored"});
  assert.deepEqual(await response.json(),{sent:true});
  const [url,options]=stub.mock.calls[0].arguments;
  assert.equal(url,"https://api.resend.com/emails");
  const mail=JSON.parse(options.body);
  assert.deepEqual(mail.to,[SOCIALS.find(s=>s.id==="email").address]);
  assert.equal(mail.from,env.CONTACT_FROM);
  assert.equal(mail.reply_to,draft.email);
  assert.ok(mail.text.includes(draft.message));
  assert.notEqual(mail.subject,"ignored");
  assert.ok(!mail.html);
});
test("Failures, malformed provider responses and throttling never report delivery",async t=>{
  const stub=t.mock.method(globalThis,"fetch",()=>Response.json({}));
  for(const [code,expected] of [[200,502],[429,429],[401,502]]){
    stub.mock.mockImplementation(()=>Response.json({message:"private"},{status:code}));
    const response=await send(draft);
    assert.equal(response.status,expected);
    assert.deepEqual(await response.json(),{sent:false});
  }
  stub.mock.mockImplementation(()=>{throw Error("timeout");});
  assert.equal((await send(draft)).status,502);
});
