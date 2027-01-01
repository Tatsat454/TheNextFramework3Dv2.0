import { replay, cleanName } from "../src/world/raceway/sim.js";
import { decent } from "./names.js";

// The rules of the leaderboard, wherever it runs. index.js gives it a Durable
// Object's SQLite; `npm run dev` and the tests give it Node's.
const SHOWN=10, MINUTE=60_000, EACH=6, TOGETHER=60;
const no=(status,reason,more)=>({status,body:{saved:false,reason,...more}});

export class Board{
  // sql(query,...values) returns the rows.
  constructor(sql,now=Date.now){
    this.sql=sql;this.now=now;this.posts=[];
    sql(`CREATE TABLE IF NOT EXISTS racers (
      player TEXT PRIMARY KEY, name TEXT NOT NULL, time INTEGER NOT NULL, splits TEXT NOT NULL,
      run TEXT NOT NULL, at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID`);
    sql("CREATE INDEX IF NOT EXISTS racers_order ON racers (hidden, time, at)");
  }

  standings(player){
    const top=this.sql("SELECT player, name, time FROM racers WHERE hidden = 0 ORDER BY time, at LIMIT ?",SHOWN);
    const [leader=null]=this.sql("SELECT name, run FROM racers WHERE hidden = 0 ORDER BY time, at LIMIT 1");
    const [{total}]=this.sql("SELECT COUNT(*) AS total FROM racers WHERE hidden = 0");
    return {ready:true,top:top.map(r=>({name:r.name,time:r.time,mine:r.player===player})),leader,total,you:this.place(player)};
  }

  place(player){
    const [me]=player?this.sql("SELECT name, time, at FROM racers WHERE player = ? AND hidden = 0",player):[];
    if(!me) return null;
    const faster="FROM racers WHERE hidden = 0 AND (time < ? OR (time = ? AND at < ?))", mark=[me.time,me.time,me.at];
    const [{n}]=this.sql(`SELECT COUNT(*) AS n ${faster}`,...mark);
    const [ahead=null]=this.sql(`SELECT name, time ${faster} ORDER BY time DESC, at DESC LIMIT 1`,...mark);
    return {name:me.name,time:me.time,rank:n+1,ahead};
  }

  // Kept in memory for a minute. The board never stores an address.
  crowded(from){
    const now=this.now();this.posts=this.posts.filter(p=>now-p.at<MINUTE);
    if(this.posts.length>=TOGETHER || this.posts.filter(p=>p.from===from).length>=EACH) return true;
    this.posts.push({from,at:now});return false;
  }

  post({player,name:asked,run,from}){
    if(this.crowded(from)) return no(429,"busy");
    const name=cleanName(asked);
    if(!name) return no(400,"name");
    if(!decent(name)) return no(400,"rude");
    // The browser never sends a time: the race is driven again here and the clock is ours.
    const result=typeof run==="string"?replay(run):null;
    if(!result) return no(400,"run");
    const {time}=result, splits=result.splits.join();
    const [own]=this.sql("SELECT name, time, hidden FROM racers WHERE player = ?",player);
    if(own?.hidden) return no(403,"blocked");
    // The leader's run is public so that people can race it. The same laps to the
    // thousandth under another name are a copy, whatever was changed in the recording.
    if(this.sql("SELECT 1 FROM racers WHERE time = ? AND splits = ? AND player <> ?",time,splits,player).length) return no(409,"copied");
    if(own && own.name!==name) this.sql("UPDATE racers SET name = ? WHERE player = ?",name,player);
    if(own && own.time<time) return no(200,"slower",this.standings(player));
    if(!own || time<own.time) this.sql(`INSERT INTO racers (player, name, time, splits, run, at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (player) DO UPDATE SET time = excluded.time, splits = excluded.splits, run = excluded.run, at = excluded.at`,player,name,time,splits,run,this.now());
    return {status:200,body:{saved:true,...this.standings(player)}};
  }
}
