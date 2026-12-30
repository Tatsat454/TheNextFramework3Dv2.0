// The part of Cloudflare D1 that functions/api/race.js uses, backed by Node's SQLite.
export async function localD1(file=":memory:"){
  const {DatabaseSync}=await import("node:sqlite");
  const db=new DatabaseSync(file);
  return {prepare(sql){
    let values=[];
    const statement=db.prepare(sql);
    return {
      bind(...v){values=v;return this;},
      async all(){return {results:statement.all(...values).map(r=>({...r}))};},
      async first(){const row=statement.get(...values);return row?{...row}:null;},
      async run(){return {meta:{changes:Number(statement.run(...values).changes)}};}
    };
  }};
}
