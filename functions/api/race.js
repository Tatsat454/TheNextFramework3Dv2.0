import { COURSE } from "../../src/world/raceway/track.js";
import { replay, cleanName, MAX_RUN } from "../../src/world/raceway/sim.js";

// Cloudflare Pages Function. Bind a D1 database as RACE_DB to switch the board on.
// The browser never sends a time: the run is driven again here and the clock is ours.
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const fail=status=>json({saved:false},status);

const ready=new WeakSet();
async function table(db){
  if(ready.has(db)) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS race_runs (
    id INTEGER PRIMARY KEY, course TEXT NOT NULL, name TEXT NOT NULL,
    time INTEGER NOT NULL, run TEXT NOT NULL UNIQUE, at TEXT NOT NULL)`).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS race_order ON race_runs (course, time)").run();
  ready.add(db);
}
async function standings(db){
  await table(db);
  const {results}=await db.prepare("SELECT name, time FROM race_runs WHERE course = ? ORDER BY time, id LIMIT 10").bind(COURSE).all();
  return results;
}

export async function onRequestGet({env}){
  const db=env.RACE_DB;
  if(!db) return json({ready:false});
  try{
    const top=await standings(db);
    const leader=await db.prepare("SELECT name, run FROM race_runs WHERE course = ? ORDER BY time, id LIMIT 1").bind(COURSE).first();
    return json({ready:true,top,leader});
  }catch{
    return json({ready:false},503);
  }
}

export async function onRequestPost({request,env}){
  const db=env.RACE_DB;
  if(!db) return fail(503);
  if(request.headers.get("Origin")!==new URL(request.url).origin) return fail(403);
  let data;
  try{
    const body=await request.text();
    if(body.length>MAX_RUN+1000) return fail(413);
    data=JSON.parse(body);
  }catch{
    return fail(400);
  }
  const name=cleanName(data?.name), result=name && replay(data.run);
  if(!result) return fail(400);
  try{
    await table(db);
    const saved=await db.prepare("INSERT OR IGNORE INTO race_runs (course, name, time, run, at) VALUES (?, ?, ?, ?, ?)")
      .bind(COURSE,name,result.time,data.run,new Date().toISOString()).run();
    // The leader's run is public so people can race it. Nobody can post it as their own.
    if(!saved.meta.changes) return fail(409);
    const ahead=await db.prepare("SELECT COUNT(*) AS n FROM race_runs WHERE course = ? AND time < ?").bind(COURSE,result.time).first();
    return json({saved:true,time:result.time,rank:ahead.n+1,top:await standings(db)});
  }catch{
    return fail(502);
  }
}
