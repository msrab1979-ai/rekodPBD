// Mockup aliran guru satu fail: kod SEBENAR (log-masuk, utama, buku, akaun-guru) + Google/Thumbin/Firestore tiruan
import fs from 'fs';
const P = new URL('../public/', import.meta.url), b = f => fs.readFileSync(new URL(f, P), 'utf8'), M = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const css = b('css/pbd.css') + b('css/akaun-guru.css');
const html = `<!DOCTYPE html>
<html lang="ms"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mockup isi PBD: log masuk, pilih kelas, isi TP</title>
<meta name="claude:search" content="Mockup aliran guru untuk Sistem Rekod PBD: log masuk Google, pilih tahun, kelas dan subjek, kemudian isi TP melalui dua soalan. Termasuk skrin pentadbir yang menyalin senarai staf daripada Thumbin. Semua nama rekaan.">
<style>${css}
.jalur{background:var(--emas);color:var(--ink);padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;justify-content:space-between}
.jalur .suis{background:#fff}.jalur .suis button{color:var(--ink)}.jalur .suis button[aria-pressed=true]{background:var(--tua);color:#fff}
body{background:var(--tua);min-height:100vh}#v-buku,#v-kelas{min-height:100vh}#v-buku{background:#fff}.pentas{display:grid;place-items:center;padding:clamp(24px,8vh,90px) 16px}
.helaian{background:#fff;border-radius:14px;padding:clamp(18px,3vw,32px);width:100%;max-width:860px}
</style></head><body>
<div class="jalur"><b>Mockup. Nama rekaan, tiada apa disimpan. Semua tahun guna topik Tahun 4.</b><div class="suis"><button data-sesi="2026" aria-pressed="true">Sesi 2026</button><button data-sesi="2027" aria-pressed="false">Sesi 2027</button></div><div class="suis"><button data-v="log" aria-pressed="true">Cuba sebagai guru</button><button data-v="admin" aria-pressed="false">Skrin pentadbir</button></div></div>
<div id="toast-container" aria-live="polite"></div>
<main class="pentas">
<div class="log-kad" id="v-log"><h1>Rekod PBD</h1><p class="kecil">SK Sultan Ismail</p><div id="log-isi" aria-live="polite"></div></div>
<div class="helaian" id="v-admin" hidden><div id="kg"></div><div id="ag"></div></div>
</main>
<div id="v-kelas" style="background:#fff" hidden>${b('index.html').match(/<div id="laman">[\s\S]*?<\/dialog>\n<\/div>/)[0]}</div>
<div id="v-buku" hidden><div id="buku"></div></div>
<div id="loader" hidden></div>
<script>(function(){
const mem=()=>{const o={};return{getItem:k=>k in o?o[k]:null,setItem:(k,v)=>{o[k]=String(v)},removeItem:k=>{delete o[k]},clear(){for(const k in o)delete o[k]}}};
const localStorage=mem(),sessionStorage=mem();
${M('tiruan-db.js')}
${M('tiruan-login.js')}
pasangTiruan(false);
${b('js/firebase-config.js')}
const R=${M('rujukan.json').replace(/</g, '\\u003c')},o=Object.fromEntries;
(function benih(){const L=['ADAM','AIMAN','DANISH','EMIR','FAHMI','HARITH','IRFAN','KAMIL','LUQMAN','MIRZA','NAUFAL','OMAR','RAYYAN','SYAHMI','THAQIF','UMAR','ZIKRI'],W=['ALYA','BALQIS','DAMIA','FATIHAH','HANI','INTAN','JANNAH','LAILA','MAISARAH','NADIA','PUTERI','QISTINA','RAIHAN','SOFIA','WAFA','ZARA'],B=['HASSAN','ISMAIL','YUSOFF','ABDULLAH','RAZAK','SALLEH','MANSOR','DAUD','KAMAL','RAHIM','ZAKI'];
 const murid={},rekod_pbd={};let z=0;const TH=['SATU','DUA','TIGA','EMPAT','LIMA','ENAM'],KL=['BYTECH','HIGEN','INTEL','NEXUS','PENTIUM','PIXEL'];
 TH.forEach((tahun,a)=>KL.forEach((kelas,b)=>[...L.map(n=>n+' BIN '),...W.map(n=>n+' BINTI ')].forEach((n,i)=>{const id='REKAAN'+String(++z).padStart(6,'0');murid[id]={noKp:id,namaMurid:n+B[(i*3+a+b*5)%11],tahun,kelas,status:'AKTIF',agama:'ISLAM',jantina:i<17?'LELAKI':'PEREMPUAN'}})));
 const induk=o(R.topik_pembelajaran);
 [['EMPAT','INTEL','MATEMATIK',3],['EMPAT','PIXEL','MATEMATIK',5],['EMPAT','INTEL','SAINS',2]].forEach(([tahun,kelas,subjek,n],g)=>{const M=Object.values(murid).filter(m=>m.tahun===tahun&&m.kelas===kelas),t=R.topik_pembelajaran.map(x=>x[1]).filter(x=>x.is_subtopik&&x.subjek===subjek&&x.tahun===tahun).sort((x,y)=>(induk[x.parent_topik_id]||{}).urutan-(induk[y.parent_topik_id]||{}).urutan||x.urutan-y.urutan).slice(0,n);
  t.forEach((x,i)=>{const fk=tahun+' '+kelas,ms=M.map((m,p)=>{const tp=[5,5,4,5,6,5,3,5,5,4,6][(p+g)%11];return{bil:p+1,noKp:m.noKp,namaMurid:m.namaMurid,tp,penguasaan:'Menguasai',catatan:''}});rekod_pbd['R'+g+i]={id_rekod:'R'+g+i,tahun,kelas:fk,subjek,topik:x.topik,sub_topik:x.topik_pembelajaran,nama_guru:'FARIDAH BINTI MUSA',tarikh_string:'2026-10-1'+i,aktiviti_kelas:'',murid:ms,jumlah_murid:33,jumlah_menguasai:33,jumlah_belum_menguasai:0,kelas_subjek_topik_subtopik:fk+'_'+subjek+'_'+x.topik+'_'+x.topik_pembelajaran,tahun_rekod:'2026'}})});
 __mock.set({murid,rekod_pbd,subjek:o(R.subjek),topik_pembelajaran:o(TH.flatMap(t=>R.topik_pembelajaran.map(([id,x])=>[t+id,{...x,tahun:t,parent_topik_id:x.parent_topik_id&&t+x.parent_topik_id}]))),semakan_penilaian:{},ringkasan_pbd:{},kelas_guru:{2027:{sesi:'2027',guru:{'c0ntohrz01':{nama:'RAZALI BIN HAMID',kelas:{'LIMA INTEL|MATEMATIK':1,'LIMA INTEL|SAINS':1}},'c0ntohks01':{nama:'KAMARIAH BINTI DERAMAN',kelas:{'EMPAT INTEL|SEJARAH':1,'EMPAT PIXEL|SEJARAH':1,'EMPAT INTEL|PENDIDIKAN ISLAM':1}}}}},pengguna:TIRUAN.PENGGUNA,config:{system_settings:{tahunSemasa:'2026',lastRekodId:100}}})})();
let keAdmin=false;
const buka=u=>showToast('Mockup: di sini halaman itu dibuka','info');
/* Buku rekod dijalankan semula setiap kali dibuka; pendengar lama dibuang dahulu. */
let ctl;const bukaBuku=u=>{if(ctl)ctl.abort();ctl=new AbortController();const asal=document.addEventListener;document.addEventListener=(t,f,x)=>asal.call(document,t,f,{...x,signal:ctl.signal});window.__cari=u.split('?')[1]||'';document.getElementById('buku').innerHTML='';lihat('buku');try{jalanBuku()}finally{delete document.addEventListener}};
window.PBD_PERGI=u=>{if(keAdmin)return;if(u.startsWith('buku.html'))return bukaBuku(u);if(!u.startsWith('index.html'))return buka(u);
 if(ctl)ctl.abort();lihat('kelas');window.PBD_MULA_UTAMA({...__mock.get().pengguna[pbdEmel(firebase.auth().currentUser)],emel:pbdEmel(firebase.auth().currentUser)}).then(()=>{if(u.endsWith('#tambah'))document.querySelector('[data-a=tambah]').click()})};
document.addEventListener('click',e=>{const a=e.target.closest('a[href*=".html"]');if(a){e.preventDefault();PBD_PERGI(a.getAttribute('href'))}});
const lihat=v=>{document.querySelector('.pentas').hidden=v==='kelas'||v==='buku';scrollTo(0,0);['log','admin','kelas','buku'].forEach(x=>{document.getElementById('v-'+x).hidden=x!==v});document.querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.v==='admin')===(v==='admin')))};
${b('js/keselamatan.js').replace('KESELAMATAN_AKTIF = false', 'KESELAMATAN_AKTIF = true').replace("if (hal === 'log-masuk.html')", 'if (true)')}
${b('js/paparan.js')}
${b('js/agihan.js')}
${b('js/daftar-kelas.js')}
${b('js/kelas-guru.js')}
/* MyClass tiruan: agihan 2027 bagi seorang guru. Razali sudah bertukar tetapi masih memegang 5 Intel. */
agihanBaca=async d=>{await new Promise(r=>setTimeout(r,300));if(d==='config')return{sesi:'2027'};const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('faridah.musa@contoh.my')))).map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,10);
 return{guru:[{id,nama:'FARIDAH BINTI MUSA'}],kelas:[['5-PENTIUM','5 Pentium',5],['5-INTEL','5 Intel',5],['4-PIXEL','4 Pixel',4],['4-NEXUS','4 Nexus',4]].map(([id,nama,tahun])=>({id,nama,tahun})),agihan:{'5-PENTIUM':{MAT:id,SN:id},'5-INTEL':{MAT:id},'4-PIXEL':{MAT:id},'4-NEXUS':{MAT:id}}}};
${b('js/log-masuk.js')}
${b('js/utama.js').replace('pbdSesiLog.then(mula);','')}
${b('js/akaun-guru.js')}
${b('js/ringkasan.js')}
function jalanBuku(){
${b('js/buku.js').replace('new URLSearchParams(location.search)', 'new URLSearchParams(window.__cari)').replace('location.href = v', 'PBD_PERGI(v)')}
}
document.querySelectorAll('[data-sesi]').forEach(x=>x.onclick=async()=>{__mock.get().config.system_settings.tahunSemasa=x.dataset.sesi;_janjiSesi=null;document.querySelectorAll('[data-sesi]').forEach(y=>y.setAttribute('aria-pressed',y===x));const u=firebase.auth().currentUser;if(keAdmin)kgMuat();else if(u)PBD_PERGI('index.html')});
pbdLogKeluar=async()=>{await firebase.auth().signOut();lihat('log')};

document.querySelectorAll('[data-v]').forEach(x=>x.onclick=async()=>{keAdmin=x.dataset.v==='admin';if(keAdmin){const A=firebase.auth();if(pbdEmel(A.currentUser)!=='aminah.yaacob@contoh.my'){const p=window.pilihAkaun;window.pilihAkaun=async()=>({email:'aminah.yaacob@contoh.my'});await A.signInWithPopup();window.pilihAkaun=p}lihat('admin');kgMuat();agMuat()}else{await firebase.auth().signOut();lihat('log')}});
})();</script></body></html>`;
fs.writeFileSync(new URL('./login-guru.html', import.meta.url), html.replace(/apiKey: *['"][^'"]*['"]/g, "apiKey: 'tiruan'"));
console.log((html.length / 1024 | 0) + ' KB');
