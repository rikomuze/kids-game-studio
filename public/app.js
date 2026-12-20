const $=id=>document.getElementById(id), authors=['🍓 いちご','🌙 つき']
let key='',games=[],role='guest',filter=0,reviewed=new Set()
const notice=s=>{$('message').hidden=!s;$('message').textContent=s}
async function api(action,data={}){
 const res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json','x-studio':key},body:JSON.stringify({action,...data}),credentials:'omit'})
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('サーバーに接続できません。')
 const v=await res.json();if(!res.ok)throw Error(v.error);return v
}
function button(box,text,fn,style=''){
 const b=document.createElement('button');b.className=style;b.textContent=text
 b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){notice(e.message)}finally{b.disabled=false}};box.append(b)
}
function choices(){
 const s=$('series'),old=s.value
 s.replaceChildren(new Option('新しく作る',''))
 const seen=new Set()
 for(const g of games)if(g.author===+$('author').value&&!seen.has(g.series)){
  seen.add(g.series);s.add(new Option('修正版 ・ '+g.title,g.series))
 }
 if(seen.has(old))s.value=old
}
$('author').onchange=choices
$('series').onchange=()=>{$('name').value=games.find(g=>g.series===$('series').value)?.title||''}
async function refresh(){
 const v=await api('list');games=v.games;role=v.role
 $('role').textContent={guest:'みんなのゲーム棚',family:'家族のゲーム棚',parent:'保護者の管理画面'}[role]
 $('intro').textContent=role==='guest'?'遊びたいゲームを選んでね。':role==='family'?'投稿したら、家族みんなですぐ遊べるよ。':'遊んで確認した版だけを公開できます。'
 $('upload').hidden=role!=='family';$('login').textContent=role==='guest'?'家族の入口':'ログアウト'
 choices();draw()
}
function draw(){
 const box=$('cards'),nav=$('filters');box.replaceChildren();nav.replaceChildren()
 const labels=['すべて',...authors,'♡ お気に入り']
 if(role!=='guest')labels.push('家族限定')
 labels.forEach((label,i)=>button(nav,label,()=>{filter=i;draw()},filter===i?'on':''))
 const favorite=g=>localStorage.getItem('fav:'+g.series)==='yes'
 for(const g of games){
 if(filter===3?!favorite(g):filter===4?g.live:filter&&g.author!==filter-1)continue
 const card=document.createElement('article');box.append(card)
 const badge=document.createElement('small'),title=document.createElement('h2'),row=document.createElement('div')
 row.className='row';badge.textContent=authors[g.author]+(role==='guest'?'':'　'+(g.live?'公開中':'家族限定')+' ・ '+new Date(g.created).toLocaleString('ja-JP'))
 title.textContent=g.title;card.append(badge,title,row)
 button(row,'▶ あそぶ',async()=>{const v=await api('play',{id:g.id});play(v.html);reviewed.add(g.id);draw()},g.author?'mint':'pink')
 button(row,favorite(g)?'♥ 解除':'♡ お気に入り',()=>{localStorage.setItem('fav:'+g.series,favorite(g)?'no':'yes');draw()})
 if(role==='parent'){
 const change=async(action,msg)=>{if(confirm(g.title+'\n'+msg)){await api(action,{id:g.id});await refresh();notice('一覧を更新しました')}}
 if(g.live)button(row,'公開をやめる',()=>change('hide','家族限定に戻しますか？'))
 else{
 button(row,'この版を公開',()=>reviewed.has(g.id)?change('publish','作品名とコードは誰でも閲覧できます。個人情報や外部への誘導がないことを確認しましたか？ 前の公開版は家族限定になります。'):alert('まず「あそぶ」で内容を確認してください。'),'primary')
 button(row,'削除',()=>change('delete','この版を完全に削除しますか？ 元に戻せません。'))
 }
 }
 }
 if(!box.childElementCount)box.textContent=role==='guest'&&!filter?'公開中のゲームはまだありません。':'ここにはまだ作品がありません。'
}
function play(html){
 const frame=document.createElement('iframe')
 frame.title='ゲーム';frame.setAttribute('sandbox','allow-scripts allow-modals');frame.referrerPolicy='no-referrer'
 const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'"
 frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="viewport" content="width=device-width,initial-scale=1">'+html.replace(/^\s*<!doctype html>/i,'')
 $('screen').replaceChildren(frame);$('player').showModal();frame.focus()
}
$('stop').onclick=()=>$('player').close()
$('player').onclose=()=>$('screen').replaceChildren()
$('login').onclick=()=>{if(key){location.reload();return}$('auth').showModal()}
$('cancel').onclick=()=>{$('key').value='';$('auth').close()}
$('enter').onclick=async()=>{
 const input=$('key').value.trim()
 if(!/^[A-Za-z0-9_-]{20,128}$/.test(input)){$('err').textContent='合言葉を確認してください';return}
 key=input;$('enter').disabled=true
 try{filter=0;await refresh();$('auth').close();notice('');$('key').value=''}catch(e){key='';$('err').textContent=e.message}finally{$('enter').disabled=false}
}
$('key').onkeydown=e=>{if(e.key==='Enter')$('enter').click()}
$('file').onchange=async()=>{
 const f=$('file').files[0];if(!f)return
 if(f.size>500000){$('file').value='';alert('500KBまでのファイルを選んでね');return}
 $('code').value=await f.text()
}
function code(){return $('code').value.trim().replace(/^```(?:html)?\s*/i,'').replace(/\s*```$/,'').trim()}
$('preview').onclick=()=>{if(code())play(code());else $('code').focus()}
$('upload').onsubmit=async e=>{
 e.preventDefault();$('send').disabled=true
 try{
 await api('submit',{title:$('name').value,html:code(),series:$('series').value,author:+$('author').value})
 $('name').value=$('file').value=$('code').value=$('series').value=''
 filter=0;await refresh();notice('家族のゲーム棚に追加したよ！');$('cards').scrollIntoView()
 }catch(e){alert(e.message)}finally{$('send').disabled=false}
}
refresh().catch(e=>notice(e.message))
