import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
const db=new DatabaseSync(':memory:')
const env={FAMILY_KEY:crypto.randomUUID(),PARENT_KEY:crypto.randomUUID(),DB:{prepare(sql){
 const s=db.prepare(sql)
 return{bind(...a){this.args=a;return this},run(){return s.run(...(this.args||[]))},first(){return s.get(...this.args)},all(){return {results:s.all()}}}
}}}
async function call(key,action,data={},status=200){
 const r=await worker.fetch(new Request('https://studio.test/api',{method:'POST',headers:{origin:'https://studio.test','content-type':'application/json','x-studio':key},body:JSON.stringify({action,...data})}),env)
 if(r.status!==status)console.log(await r.clone().text(),data);assert.equal(r.status,status,action);return r.json()
}
const f=env.FAMILY_KEY,p=env.PARENT_KEY
const game={title:'試作',author:0,html:'<canvas></canvas>'}
await call('','submit',game,403);await call('bad','list',{},401)
const a=await call(f,'submit',game)
await call('','play',a,404)
assert.equal((await call('','list')).games.length,0)
assert.equal((await call(p,'play',a)).html,game.html)
for(const op of ['publish','hide','delete'])await call(f,op,a,403)
await call(p,'publish',a)
const b=await call(f,'submit',{...game,series:a.id,title:'修正'})
await call('','play',b,404)
assert.equal((await call('','list')).games[0].title,'試作')
await call(p,'publish',b);await call('','play',a,404)
assert.equal((await call('','list')).games.length,1)
await call(p,'publish',a);await call('','play',a)
await call(p,'hide',a);await call('','play',a,404)
await call(p,'delete',b);await call(f,'play',b,404)
console.log('All API checks passed')
