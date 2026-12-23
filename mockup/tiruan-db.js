// Firestore TIRUAN dalam memori untuk mockup. Tiada sambungan ke pangkalan data sebenar.
(function(){
const K='mock_db';let DB=JSON.parse(localStorage.getItem(K)||'null');
const save=()=>{};   // memori sahaja
class Ts{constructor(ms){this.ms=ms}toDate(){return new Date(this.ms)}toMillis(){return this.ms}toJSON(){return{__ts:this.ms}}static fromDate(d){return new Ts(+d)}static now(){return new Ts(Date.now())}}
const hid=v=>v&&v.__ts!==undefined?new Ts(v.__ts):Array.isArray(v)?v.map(hid):v&&typeof v==='object'&&!(v instanceof Ts)?Object.fromEntries(Object.entries(v).map(([a,b])=>[a,hid(b)])):v;
const SRV={__srv:1};
const bersih=o=>{for(const k in o){if(o[k]===undefined)throw new Error('Unsupported field value: undefined ('+k+')');if(o[k]===SRV)o[k]=new Ts(Date.now())}return JSON.parse(JSON.stringify(o))};
window.__log=[];window.__gagal=null;
const L=(op,c,n)=>{__log.push([op,c,n])};
const tunggu=()=>new Promise((r,j)=>setTimeout(()=>window.__gagal?j(new Error(window.__gagal)):r(),5));
const snapD=(ref,v)=>({id:ref.id,ref,exists:v!==undefined,data:()=>v===undefined?undefined:hid(JSON.parse(JSON.stringify(v)))});
const doc=(c,id)=>({id,path:c+'/'+id,
 async get(){await tunggu();L('get',c,1);return snapD(this,(DB[c]||{})[id])},
 async set(v,o){await tunggu();L('set',c,1);this._set(v,o)},_set(v,o){(DB[c]=DB[c]||{})[id]=o&&o.merge?{...DB[c][id],...bersih(v)}:bersih(v);save()},
 async update(v){await tunggu();L('update',c,1);this._upd(v)},_upd(v){if(!(DB[c]||{})[id])throw new Error('No document to update: '+c+'/'+id);Object.assign(DB[c][id],bersih(v));save()},
 async delete(){await tunggu();L('delete',c,1);this._del()},_del(){delete (DB[c]||{})[id];save()}});
const query=(c,w,o,l)=>({where:(f,op,v)=>query(c,[...w,[f,op,v]],o,l),orderBy:(f,d)=>query(c,w,[f,d||'asc'],l),limit:n=>query(c,w,o,n),
 doc:id=>doc(c,id||Math.random().toString(36).slice(2,12)+Math.random().toString(36).slice(2,12)),
 async add(v){const r=doc(c,Math.random().toString(36).slice(2,22));r._set(v);return r},
 async get(){await tunggu();if(w.length&&o&&!(w.length===1&&w[0][0]===o[0]))__log.push(['PERLU_INDEKS',c,w.map(x=>x[0]).join()+'|'+o[0]]);
  let r=Object.entries(DB[c]||{}).filter(([,d])=>w.every(([f,op,v])=>op==='=='?d[f]===v:op==='>='?d[f]>=v:op==='<='?d[f]<=v:op==='in'?v.includes(d[f]):(()=>{throw new Error(op)})()));
  if(o)r.sort((a,b)=>(a[1][o[0]]>b[1][o[0]]?1:a[1][o[0]]<b[1][o[0]]?-1:0)*(o[1]==='desc'?-1:1));if(l)r=r.slice(0,l);
  L('query',c,r.length);const docs=r.map(([id,d])=>snapD(doc(c,id),d));return{docs,size:docs.length,empty:!docs.length,forEach:f=>docs.forEach(f)}}});
const F={collection:c=>query(c,[],null,0),enablePersistence:async()=>{},settings(){},terminate:async()=>{},clearPersistence:async()=>{},
 batch(){const q=[];return{set:(r,v,o)=>q.push(()=>r._set(v,o)),update:(r,v)=>q.push(()=>r._upd(v)),delete:r=>q.push(()=>r._del()),async commit(){await tunggu();L('batch','',q.length);q.forEach(f=>f())}}},
 async runTransaction(fn){await tunggu();const q=[];const tx={get:async r=>{if(q.length)throw new Error('reads before writes');return r.get()},set:(r,v)=>q.push(()=>r._set(v)),update:(r,v)=>q.push(()=>r._upd(v)),delete:r=>q.push(()=>r._del())};const o=await fn(tx);q.forEach(f=>f());L('tx','',q.length);return o}};
const fs=()=>F;fs.FieldValue={serverTimestamp:()=>SRV};fs.Timestamp=Ts;
let user=JSON.parse(localStorage.getItem('mock_user')||'null');
const A={get currentUser(){return user},onAuthStateChanged(f){setTimeout(()=>f(user),5)},async setPersistence(){},async signInWithEmailAndPassword(e,p){if(p!=='uji-'+e.split('@')[0]){const x=new Error('x');x.code='auth/invalid-credential';throw x}user={email:e};localStorage.setItem('mock_user',JSON.stringify(user))},async signOut(){user=null;localStorage.removeItem('mock_user')}};
const auth=()=>A;auth.Auth={Persistence:{LOCAL:'local',SESSION:'session'}};
let app;window.firebase={initializeApp:o=>app={options:o},app:()=>app,apps:[],firestore:fs,auth};
window.__mock={get:()=>DB,set:d=>{DB=d;save()}};
})();
