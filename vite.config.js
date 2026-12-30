import { defineConfig } from "vite";

// Cloudflare runs functions/ in production. Locally this serves the race
// leaderboard from a small SQLite file so the whole loop works offline.
function localLeaderboard(){
  const attach=server=>{
    let env;
    const open=async()=>{
      try{
        const {localD1}=await import("./scripts/localD1.mjs");
        return {RACE_DB:await localD1("node_modules/.race-board.sqlite")};
      }catch{
        return {}; // Older Node without SQLite: the race still runs, without the board.
      }
    };
    server.middlewares.use("/api/race",async(req,res,next)=>{
      if(!["GET","POST"].includes(req.method)) return next();
      try{
        const [api,settings]=await Promise.all([import("./functions/api/race.js"),env??=open()]);
        const chunks=[];
        for await(const chunk of req) chunks.push(chunk);
        const url=`http://${req.headers.host}/api/race`;
        const request=new Request(url,{method:req.method,headers:{Origin:req.headers.origin??""},
          body:req.method==="POST"?Buffer.concat(chunks):undefined});
        const answer=await (req.method==="POST"?api.onRequestPost:api.onRequestGet)({request,env:settings});
        res.writeHead(answer.status,Object.fromEntries(answer.headers));
        res.end(await answer.text());
      }catch(error){next(error);}
    });
  };
  return {name:"local-leaderboard",configureServer:attach,configurePreviewServer:attach};
}

export default defineConfig({plugins:[localLeaderboard()]});
