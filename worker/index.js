import { DurableObject } from "cloudflare:workers";
import { COURSE } from "../src/world/raceway/track.js";
import { Board } from "./board.js";
import { respond } from "./api.js";

// One object holds the whole board, so ranks are always right. Driving a posted
// race again takes more time than a plain Worker is allowed, and an object has it.
export class RaceBoard extends DurableObject{
  constructor(ctx,env){super(ctx,env);this.board=new Board((query,...values)=>ctx.storage.sql.exec(query,...values).toArray());}
  standings(player){return this.board.standings(player);}
  post(entry){return this.board.post(entry);}
}

// Only /api/race comes here first. Files are served without this Worker.
export default {
  fetch(request,env,ctx){
    if(new URL(request.url).pathname!=="/api/race") return new Response("Not found",{status:404});
    // A new course is a new name, and so a fresh board.
    return respond(request,ctx.exports.RaceBoard.getByName(COURSE));
  }
};
