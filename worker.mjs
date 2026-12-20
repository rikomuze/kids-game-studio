const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'}
const send=(value,status=200)=>new Response(JSON.stringify(value),{status,headers})
const fail=(error,status=400)=>send({error},status)
async function equal(input,expected){
 const hash=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 const [a,b]=await Promise.all([hash(input),hash(expected)])
 if(crypto.subtle.timingSafeEqual)return crypto.subtle.timingSafeEqual(a,b)
 return new Uint8Array(a).every((x,i)=>x===new Uint8Array(b)[i])
}
export default {async fetch(req,env){
 try{
 const url=new URL(req.url)
 if(url.pathname!='/api'||req.method!=='POST')return fail('見つかりません',404)
 if(req.headers.get('origin')!==url.origin||req.headers.get('content-type')!=='application/json')return fail('送信元を確認してください',403)
 const {DB,FAMILY_KEY:F,PARENT_KEY:P}=env
 if(!DB||![F,P].every(k=>/^[a-zA-Z0-9_-]{20,128}$/.test(k||''))||P===F)return fail('管理者がデータベースと2つの合言葉を設定してください',503)
 const key=req.headers.get('x-studio')||''
 const parent=await equal(key,P),family=parent||await equal(key,F)
 if(key&&!family)return fail('合言葉が違います',401)
 if(+req.headers.get('content-length')>1500000)return fail('ファイルが大きすぎます',413)
 const {action,id,title,author,html,series}=await req.json()
 if(!family&&!['list','play'].includes(action))return fail('家族のログインが必要です',403)
 const q=(sql,...params)=>params.length?DB.prepare(sql).bind(...params):DB.prepare(sql)
 await q('CREATE TABLE IF NOT EXISTS games(id TEXT PRIMARY KEY, series TEXT NOT NULL, author INTEGER NOT NULL, title TEXT NOT NULL, html TEXT NOT NULL, live INTEGER DEFAULT 0, created INTEGER NOT NULL)').run()
 if(action==='list'){
 const fields=family?'id,series,title,author,created,live':'id,series,title,author,live'
 return send({role:parent?'parent':family?'family':'guest',games:(await q('SELECT '+fields+' FROM games '+(family?'':'WHERE live=1 ')+'ORDER BY created DESC,rowid DESC').all()).results})
 }
 const valid=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/.test(x)
 if(action==='submit'){
 if(![0,1].includes(author)||typeof title!=='string'||!title.trim()||title.length>40||typeof html!=='string'||!/<(html|body|canvas|script|div|main)\b/i.test(html))return fail('タイトルとHTMLを確認してね')
 if(new TextEncoder().encode(html).length>500000)return fail('HTMLは500KB以内にしてね')
 const uid=crypto.randomUUID()
 if(series&&(!valid(series)||!await q('SELECT id FROM games WHERE series=? AND author=? LIMIT 1',series,author).first()))return fail('元の作品を選び直してください')
 await q('INSERT INTO games(id,series,author,title,html,created) VALUES(?,?,?,?,?,?)',uid,series||uid,author,title.trim(),html,Date.now()).run()
 return send({id:uid})
 }
 if(!valid(id))return fail('作品が見つかりません',404)
 if(action==='play'){
 const game=await q('SELECT html FROM games WHERE id=?'+(family?'':' AND live=1'),id).first()
 return game?send(game):fail('この作品は公開されていません',404)
 }
 if(!parent)return fail('保護者だけが操作できます',403)
 if(action==='publish')await q('UPDATE games SET live=CASE WHEN id=? THEN 1 ELSE 0 END WHERE series=(SELECT series FROM games WHERE id=?)',id,id).run()
 else if(action==='hide')await q('UPDATE games SET live=0 WHERE id=?',id).run()
 else if(action==='delete')await q('DELETE FROM games WHERE id=? AND live=0',id).run()
 else return fail('操作を確認してください')
 return send({ok:true})
 }catch{return fail('処理できませんでした。接続とDBの設定を確認してください',500)}
}}
