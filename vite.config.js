import { defineConfig } from "vite";

// Cloudflare runs worker/ in production. Locally this serves the race
// leaderboard from a small SQLite file so the whole loop works offline.
function localLeaderboard(){
  const attach=server=>{
    let board;
    const open=()=>import("./scripts/localBoard.mjs").then(({localBoard})=>localBoard("node_modules/.race-board.sqlite")).catch(()=>null);
    server.middlewares.use("/api/race",async(req,res,next)=>{
      if(!["GET","POST"].includes(req.method)) return next();
      try{
        const [{respond},rows]=await Promise.all([import("./worker/api.js"),board??=open()]);
        if(!rows) return next(); // Older Node without SQLite: the race still runs, without the board.
        const chunks=[];
        for await(const chunk of req) chunks.push(chunk);
        const url=`http://${req.headers.host}/api/race`;
        const request=new Request(url,{method:req.method,headers:{Origin:req.headers.origin??"","X-Racer":req.headers["x-racer"]??""},
          body:req.method==="POST"?Buffer.concat(chunks):undefined});
        const answer=await respond(request,rows);
        res.writeHead(answer.status,Object.fromEntries(answer.headers));
        res.end(await answer.text());
      }catch(error){next(error);}
    });
  };
  return {name:"local-leaderboard",configureServer:attach,configurePreviewServer:attach};
}

export default defineConfig({plugins:[localLeaderboard()]});
