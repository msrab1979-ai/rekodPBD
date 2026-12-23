// Mockup log masuk satu fail: kod SEBENAR (log-masuk.js, akaun-guru.js) + Google/Thumbin tiruan
import fs from 'fs';
const P = new URL('../public/', import.meta.url), b = f => fs.readFileSync(new URL(f, P), 'utf8'), M = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const css = b('css/pbd.css') + b('css/akaun-guru.css');
const html = `<!DOCTYPE html>
<html lang="ms"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mockup log masuk PBD</title>
<meta name="claude:search" content="Mockup log masuk guru untuk Sistem Rekod PBD. Simulasi log masuk Google bagi guru, penyemak, pentadbir, orang luar dan guru yang sudah berpindah, serta skrin pentadbir yang menyalin senarai staf daripada Thumbin. Semua nama rekaan.">
<style>${css}
.jalur{background:var(--emas);color:var(--ink);padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;justify-content:space-between}
.jalur .suis{background:#fff}.jalur .suis button{color:var(--ink)}.jalur .suis button[aria-pressed=true]{background:var(--tua);color:#fff}
body{background:var(--tua);min-height:100vh}.pentas{display:grid;place-items:center;padding:clamp(24px,8vh,90px) 16px}
.helaian{background:#fff;border-radius:14px;padding:clamp(18px,3vw,32px);width:100%;max-width:860px}.kelas p{margin-bottom:14px}
</style></head><body>
<div class="jalur"><b>Mockup. Semua nama dan e-mel rekaan.</b><div class="suis"><button data-v="log" aria-pressed="true">Log masuk guru</button><button data-v="admin" aria-pressed="false">Skrin pentadbir</button></div></div>
<div id="toast-container" aria-live="polite"></div>
<main class="pentas">
<div class="log-kad" id="v-log"><h1>Rekod PBD</h1><p class="kecil">SK Sultan Ismail</p><div id="log-isi" aria-live="polite"></div></div>
<div class="helaian" id="v-admin" hidden><div id="ag"></div></div>
<div class="log-kad kelas" id="v-kelas" hidden><h1>Kelas saya</h1><p id="siapa" style="margin-top:14px"></p><p>Guru terus sampai ke sini. Namanya diisi sendiri dalam setiap rekod, dan dia tidak perlu log masuk lagi pada peranti ini.</p><button class="btn" id="keluar">Log keluar</button></div>
</main>
<script>(function(){
const mem=()=>{const o={};return{getItem:k=>k in o?o[k]:null,setItem:(k,v)=>{o[k]=String(v)},removeItem:k=>{delete o[k]},clear(){for(const k in o)delete o[k]}}};
const localStorage=mem(),sessionStorage=mem();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const firestoreRetry=f=>f(),getTimestamp=()=>'kini',simpanNamaGuru=n=>localStorage.setItem('pbd_guru',n);
const showToast=(m,j)=>{const t=document.createElement('div');t.className='toast toast-'+j;t.textContent=m;document.getElementById('toast-container').append(t);setTimeout(()=>t.remove(),3500)};
window.firebase={initializeApp:o=>o};
${M('tiruan-login.js')}
pasangTiruan(false);
const DB=TIRUAN.PENGGUNA,rj=id=>({id,async get(){await new Promise(r=>setTimeout(r,350));return{exists:id in DB,data:()=>DB[id]}},_s(v){DB[id]=v}});
const db={collection:()=>({doc:rj,async get(){return{forEach:f=>Object.keys(DB).forEach(id=>f({id,data:()=>({...DB[id]})}))}}}),batch(){const q=[];return{set:(r,v)=>q.push(()=>r._s(v)),async commit(){await new Promise(r=>setTimeout(r,400));q.forEach(f=>f())}}}};
let keAdmin=false;
window.PBD_PERGI=()=>{if(keAdmin)return;document.getElementById('siapa').innerHTML='Selamat datang, <b>'+esc(localStorage.getItem('pbd_guru'))+'</b>.';lihat('kelas')};
const lihat=v=>{['log','admin','kelas'].forEach(x=>{document.getElementById('v-'+x).hidden=x!==v});document.querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.v==='admin')===(v==='admin')))};
${b('js/keselamatan.js').replace('KESELAMATAN_AKTIF = false', 'KESELAMATAN_AKTIF = true').replace("if (hal === 'log-masuk.html')", 'if (true)')}
${b('js/log-masuk.js')}
${b('js/akaun-guru.js')}
document.getElementById('keluar').onclick=async()=>{await firebase.auth().signOut();lihat('log')};
document.querySelectorAll('[data-v]').forEach(x=>x.onclick=async()=>{keAdmin=x.dataset.v==='admin';if(keAdmin){const A=firebase.auth();if(pbdEmel(A.currentUser)!=='aminah.yaacob@contoh.my'){const p=window.pilihAkaun;window.pilihAkaun=async()=>({email:'aminah.yaacob@contoh.my'});await A.signInWithPopup();window.pilihAkaun=p}lihat('admin');agMuat()}else{await firebase.auth().signOut();lihat('log')}});
})();</script></body></html>`;
fs.writeFileSync(new URL('./login-guru.html', import.meta.url), html.replace(/^ *apiKey: '.*$/m, "    apiKey: 'tiruan',"));
console.log((html.length / 1024 | 0) + ' KB');
