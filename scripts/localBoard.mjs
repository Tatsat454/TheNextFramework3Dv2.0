import { DatabaseSync } from "node:sqlite";
import { Board } from "../worker/board.js";

// The leaderboard on Node's SQLite, for `npm run dev` and the tests.
export function localBoard(file=":memory:",now){
  const db=new DatabaseSync(file);
  return new Board((query,...values)=>db.prepare(query).all(...values).map(row=>({...row})),now);
}
