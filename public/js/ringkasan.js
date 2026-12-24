// ============================================================================
// RINGKASAN PBD — analisis automatik untuk dashboard
// ----------------------------------------------------------------------------
// Koleksi `ringkasan_pbd`: SATU dokumen bagi setiap sesi + kelas + subjek,
// dikira semula setiap kali rekod kelas itu disimpan, dijana atau dipadam.
// Dashboard membaca ringkasan ini (~500 dokumen) dan bukan rekod_pbd (16,000+).
//
//   rkKemas(kelas, subjek, sesi)  selepas menulis atau memadam rekod secara pukal
//   rkTunda(kelas, subjek, sesi)  selepas guru menyimpan: beberapa simpanan = satu kiraan
//   rkKelasSesi(sesi, subjek)     kelas yang ada rekod, untuk dropdown sesi lama
//   rkSemua(sesi)                 kira semula semuanya (Tetapan sistem)
//   rkGabung(docs, sesi)          ringkasan → bentuk DATA dashboard
//
// SESIAPA YANG MENAMBAH TEMPAT BAHARU YANG MENULIS rekod_pbd MESTI memanggil
// rkKemas atau rkTunda selepasnya, jika tidak dashboard dan Semakan ketinggalan.
// Fail ini juga dibaca oleh dashboard/jana-data.mjs (RK_KOD, RK_TERAS).
// ============================================================================

// "SCEINCE" ialah ejaan sebenar dalam pangkalan data.
const RK_KOD = {
  'BAHASA MELAYU': ['BM', 'Bahasa Melayu', 1], 'BAHASA INGGERIS': ['BI', 'Bahasa Inggeris', 1],
  'MATEMATIK': ['MT', 'Matematik', 1], 'MATHEMATICS': ['MATH', 'Mathematics (DLP)', 1],
  'SAINS': ['SN', 'Sains', 1], 'SCEINCE': ['SCI', 'Science (DLP)', 1], 'SCIENCE': ['SCI', 'Science (DLP)', 1],
  'PENDIDIKAN ISLAM': ['PI', 'Pendidikan Islam', 0], 'MORAL': ['PM', 'Pendidikan Moral', 0], 'JAWI': ['JAWI', 'Jawi', 0],
  'BAHASA ARAB': ['BA', 'Bahasa Arab', 0], 'PENDIDIKAN SENI VISUAL': ['PSV', 'Pendidikan Seni Visual', 0],
  'PENDIDIKAN JASMANI & KESIHATAN': ['PJK', 'PJK', 0], 'PENDIDIKAN JASMANI': ['PJ', 'Pendidikan Jasmani', 0], 'MUZIK': ['MUZ', 'Muzik', 0],
  'ALAM DAN MANUSIA': ['AM', 'Alam dan Manusia', 0], 'SEJARAH': ['SEJ', 'Sejarah', 0], 'REKA BENTUK TEKNOLOGI': ['RBT', 'Reka Bentuk Teknologi', 0],
};
const RK_TERAS = { BM: 'BM', BI: 'BI', MT: 'MT', MATH: 'MT', SN: 'SN', SCI: 'SN' };

/* Kunci murid ialah cincangan, supaya No. KP tidak disalin ke koleksi lain.
   Ini mengurangkan pendedahan, BUKAN penyulitan. */
function rkCincang(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(36).padStart(7, '0') + (a >>> 0).toString(36).padStart(7, '0');
}
const rkId = (kelas, subjek, sesi) => sesi + '_' + rkCincang(kelas + '|' + subjek);

/* Rekod satu kelas + satu subjek → satu ringkasan. TP 0 = belum dinilai. */
function rkBina(kelas, subjek, sesi, rekod, jantina) {
  const hist = [0, 0, 0, 0, 0, 0], murid = {}, unit = {};
  const tempoh = { P1: [0, new Set(), ''], P2: [0, new Set(), ''] };   // untuk halaman Semakan
  let tahun = kelas.split(' ')[0];
  const sk = rekod.length ? skalaRekod(rekod[0]) : skalaTP(String(sesi), tahun);   // satu kelas satu sesi = satu skala (dikunci di admin)
  rekod.forEach(r => {
    if (r.tahun) tahun = r.tahun;
    const tk = r.tarikh_string || '', T = tk.slice(0, 4) !== String(sesi) ? null : tk.slice(5) <= '05-31' ? tempoh.P1 : tk.slice(5) >= '06-01' && tk.slice(5) <= '10-31' ? tempoh.P2 : null;
    if (T) { T[0]++; T[2] = T[2] || r.nama_guru || ''; (r.murid || []).forEach(m => T[1].add(m.noKp)); }
    const utama = r.topik_pembelajaran_main;
    const nama = String((utama && utama !== r.sub_topik ? utama : r.topik) || '-').replace(/\s+/g, ' ').trim();
    const u = unit[nama] || (unit[nama] = { nama, s: 0, n: 0, l: 0 });
    (r.murid || []).forEach(m => {
      const tp = m.tp; if (!(tp >= 1 && tp <= 6)) return;
      hist[tp - 1]++; u.s += tp; u.n++; if (tp < sk.lulus) u.l++;
      const j = jantina[m.noKp], k = rkCincang(String(m.noKp));
      const x = murid[k] || (murid[k] = [0, 0, j === 'LELAKI' ? 'L' : j === 'PEREMPUAN' ? 'P' : '']);
      x[0] += tp; x[1]++;
    });
  });
  return { sesi: String(sesi), tahun, kelas, subjek, maks: sk.maks, lulus: sk.lulus, rekod: rekod.length, hist, murid,
    tempoh: Object.fromEntries(Object.entries(tempoh).map(([k, [n, m, guru]]) => [k, { n, m: m.size, guru }])), unit: Object.values(unit).filter(u => u.n) };
}

/* Sama seperti kptPurataMurid: purata topik yang dinilai sahaja, dibundarkan. */
const rkTP = (s, n) => Math.max(1, Math.min(6, Math.round(s / n)));

/* `skala[tahun]` = {maks, lulus}. Kiraan TP disimpan BERASINGAN bagi setiap Tahun (tahunHist,
   tahunMurid, tahun). Jangan jumlahkan TP daripada skala berbeza: TP3 daripada 3 bukan TP3
   daripada 6. Yang boleh dijumlahkan hanya bilangan MENGUASAI, ikut ambang Tahun masing-masing. */

function rkGabung(docs, sesi) {
  const H6 = () => [0, 0, 0, 0, 0, 0], g = (o, k, f) => o[k] ?? (o[k] = f());
  const S = {}, M = {}, skala = {}, lulus = t => skala[t].lulus; let rekodN = 0;
  docs.filter(d => d.rekod > 0).forEach(d => {
    rekodN += d.rekod; skala[d.tahun] = { maks: d.maks || 6, lulus: d.lulus || 3 };
    const s = g(S, d.subjek, () => ({ rekod: 0, hist: H6(), tahun: {}, murid: {}, unit: {} }));
    s.rekod += d.rekod; const th = g(s.tahun, d.tahun, H6);
    d.hist.forEach((n, i) => { s.hist[i] += n; th[i] += n; });
    d.unit.forEach(u => { const x = g(s.unit, d.tahun + '|' + u.nama, () => ({ t: d.tahun, u: u.nama, s: 0, n: 0, l: 0 })); x.s += u.s; x.n += u.n; x.l += u.l; });
    Object.entries(d.murid).forEach(([k, [sum, n, j]]) => {
      const a = g(s.murid, k, () => ({ t: d.tahun, j, s: 0, n: 0 })); a.s += sum; a.n += n;
      const b = g(M, k, () => ({ t: d.tahun, j, s: 0, n: 0, sj: {} })); b.s += sum; b.n += n;
      const c = g(b.sj, d.subjek, () => [0, 0]); c[0] += sum; c[1] += n;
    });
  });
  const subjek = Object.entries(S).filter(([, s]) => Object.keys(s.murid).length).map(([nm, s]) => {
    const [kod, nama, teras] = RK_KOD[nm] || [nm.slice(0, 4), nm, 0], muridHist = H6(), tahunMurid = {}, jantina = { L: [0, 0], P: [0, 0] };
    Object.values(s.murid).forEach(m => { const tp = rkTP(m.s, m.n); muridHist[tp - 1]++; g(tahunMurid, m.t, H6)[tp - 1]++;
      if (m.j) { jantina[m.j][0]++; if (tp >= lulus(m.t)) jantina[m.j][1]++; } });
    const unit = Object.values(s.unit).filter(u => u.n >= 60).map(u => ({ t: u.t, u: u.u, p: u.s / u.n, low: u.l / u.n, n: u.n })).sort((a, b) => a.p - b.p).slice(0, 6);
    return { nm, kod, nama, teras, rekod: s.rekod, hist: s.hist, tahun: s.tahun, muridHist, tahunMurid, jantina, unit };
  });
  const keseluruhan = H6(), tahunHist = {}, risk = { jum: 0, L: 0, P: 0, tahun: {}, subj: { BM: 0, BI: 0, MT: 0, SN: 0 }, satu: 0 };
  Object.values(M).forEach(m => {
    const tp = rkTP(m.s, m.n), lemah = new Set(); keseluruhan[tp - 1]++; g(tahunHist, m.t, H6)[tp - 1]++;
    Object.entries(m.sj).forEach(([sj, [a, b]]) => { const k = RK_TERAS[(RK_KOD[sj] || [])[0]]; if (k && rkTP(a, b) < lulus(m.t)) lemah.add(k); });
    if (lemah.size) risk.satu++;
    if (lemah.size > 1) { risk.jum++; if (m.j) risk[m.j]++; risk.tahun[m.t] = (risk.tahun[m.t] || 0) + 1; lemah.forEach(k => risk.subj[k]++); }
  });
  return { dijana: new Date().toISOString(), tahunRekod: String(sesi), rekodN, skala, keseluruhan, tahunHist, risk, subjek };
}

// ── Pelayar sahaja ──────────────────────────────────────────────────────────
const rkJantina = {};
function rkJantinaKelas(kelas) {
  return rkJantina[kelas] || (rkJantina[kelas] = (async () => {
    const [tahun, ...k] = kelas.split(' '), peta = {};
    (await db.collection('murid').where('tahun', '==', tahun).where('kelas', '==', k.join(' ')).get())
      .forEach(d => { const m = d.data(); peta[m.noKp || d.id] = m.jantina; });
    return peta;
  })().catch(e => { delete rkJantina[kelas]; throw e; }));
}

const RK_VERSI = 2;   // 2 = ada `tempoh`, diperlukan oleh halaman Semakan

/* Kelas yang ringkasannya belum dikira, disimpan pada peranti. Jika halaman ditutup
   atau rangkaian terputus, ia dikira pada kali seterusnya PBD dibuka. */
const rkBaca = () => { try { return JSON.parse(localStorage.getItem('pbd_rk_tunggu')) || {}; } catch (e) { return {}; } };
const rkTulis = o => { try { localStorage.setItem('pbd_rk_tunggu', JSON.stringify(o)); } catch (e) { /* storan disekat */ } };
const rkTanda = (kelas, subjek, sesi) => { const k = [sesi, kelas, subjek].join('|'), o = rkBaca(); o[k] = Date.now(); rkTulis(o); return [k, o[k]]; };

/* Tidak pernah membuang ralat: rekod guru sudah selamat disimpan, dan kegagalan
   di sini hanya bermakna dashboard lewat sehingga percubaan seterusnya. */
async function rkKemas(kelas, subjek, sesi) {
  if (!kelas || !subjek || !sesi) return false;
  const [kunci, masa] = rkTanda(kelas, subjek, sesi);
  try {
    const [snap, jantina] = await Promise.all([
      db.collection('rekod_pbd').where('kelas', '==', kelas).where('subjek', '==', subjek).where('tahun_rekod', '==', String(sesi)).get({ source: 'server' }),
      rkJantinaKelas(kelas)]);
    const d = rkBina(kelas, subjek, sesi, snap.docs.map(x => x.data()), jantina);
    await db.collection('ringkasan_pbd').doc(rkId(kelas, subjek, sesi)).set({ ...d, dikemas: getTimestamp() });
    const o = rkBaca(); if (o[kunci] === masa) { delete o[kunci]; rkTulis(o); }   // disimpan lagi semasa mengira → kekal menunggu
    return true;
  } catch (e) { console.warn('Ringkasan dashboard tidak dikemas kini:', kelas, subjek, e.message); return false; }
}

/* Mengira semula membaca SEMUA rekod kelas itu (sehingga ~70 dokumen). Guru menyimpan
   satu kemahiran pada satu masa, jadi kiraan menunggu sehingga guru berhenti 90 saat
   atau beralih daripada halaman ini. */
let rkJam = 0, rkSibuk = null;
function rkJadual(ms) { clearTimeout(rkJam); rkJam = setTimeout(rkSelesai, ms); }
function rkTunda(kelas, subjek, sesi) { if (kelas && subjek && sesi) { rkTanda(kelas, subjek, sesi); rkJadual(90000); } }
function rkSelesai() {
  return rkSibuk || (rkSibuk = (async () => {
    for (const k of Object.keys(rkBaca())) { const [sesi, kelas, subjek] = k.split('|'); if (!await rkKemas(kelas, subjek, sesi)) break; }
  })().finally(() => { rkSibuk = null; }));
}
if (typeof document !== 'undefined') {
  const ada = () => Object.keys(rkBaca()).length;
  // Beralih tab atau mengunci telefon. Jika halaman ditinggalkan terus, pemasa mati dan halaman seterusnya menyambung.
  document.addEventListener('visibilitychange', () => { if (document.hidden && ada()) rkJadual(1500); });
  if (typeof pbdSesiLog !== 'undefined') pbdSesiLog.then(() => { if (ada()) rkJadual(8000); });
}

async function rkKemasBanyak(pasangan) {           // [{kelas, subjek, tahun_rekod}]
  const unik = {}; pasangan.forEach(r => { unik[[r.kelas, r.subjek, r.tahun_rekod].join('|')] = r; });
  Object.values(unik).forEach(r => rkTanda(r.kelas, r.subjek, r.tahun_rekod));
  for (const r of Object.values(unik)) { await rkKemas(r.kelas, r.subjek, r.tahun_rekod); await new Promise(z => setTimeout(z, 0)); }
}

/* Sejak 2027 setiap simpanan mengemas kini ringkasan, jadi ia lengkap dari hari pertama.
   2026 bermula sebelum ringkasan wujud: lengkap hanya selepas "Kira semula". */
let rkLengkapSesi = {};
function rkLengkap(sesi) {
  return rkLengkapSesi[sesi] || (rkLengkapSesi[sesi] = +sesi >= 2027 ? Promise.resolve(true)
    : db.collection('config').doc('ringkasan_' + sesi).get().then(d => d.exists && !!d.data().lengkap && d.data().versi >= RK_VERSI)
      .catch(() => { delete rkLengkapSesi[sesi]; return false; }));
}
/* {TAHUN: [kelas]} bagi kelas yang ada rekod dalam satu sesi; null jika ringkasan belum lengkap. */
const rkPeta = {};
function rkKelasSesi(sesi, subjek) {
  const k = sesi + '|' + subjek;
  return rkPeta[k] || (rkPeta[k] = (async () => {
    if (!await rkLengkap(sesi)) return null;
    const peta = {}; (await db.collection('ringkasan_pbd').where('sesi', '==', String(sesi)).where('subjek', '==', subjek).get()).forEach(d => {
      const r = d.data(); if (r.rekod > 0) (peta[r.tahun] = peta[r.tahun] || []).push(r.kelas.replace(r.tahun + ' ', '')); });
    Object.values(peta).forEach(a => a.sort()); return peta;
  })().catch(e => { delete rkPeta[k]; throw e; }));
}

/* Kira semula seluruh sesi, satu kelas pada satu masa (lihat Pantang Firestore). */
async function rkSemua(sesi, kemajuan) {
  const lama = new Set(); (await db.collection('ringkasan_pbd').where('sesi', '==', String(sesi)).get()).forEach(d => lama.add(d.id));
  const jantinaKelas = {}; (await db.collection('murid').get()).forEach(d => { const m = d.data(); if (m.tahun && m.kelas) { const k = m.tahun + ' ' + m.kelas; (jantinaKelas[k] = jantinaKelas[k] || {})[m.noKp || d.id] = m.jantina; } });
  const kelasSemua = Object.keys(jantinaKelas).sort(); let i = 0, n = 0;
  for (const kelas of kelasSemua) {
    if (kemajuan) kemajuan(++i, kelasSemua.length);
    const ikut = {};
    (await db.collection('rekod_pbd').where('kelas', '==', kelas).where('tahun_rekod', '==', String(sesi)).get())
      .forEach(d => { const r = d.data(); (ikut[r.subjek] = ikut[r.subjek] || []).push(r); });
    for (const subjek of Object.keys(ikut)) {
      const id = rkId(kelas, subjek, sesi); lama.delete(id); n++;
      await db.collection('ringkasan_pbd').doc(id).set({ ...rkBina(kelas, subjek, sesi, ikut[subjek], jantinaKelas[kelas]), dikemas: getTimestamp() });
    }
    await new Promise(r => setTimeout(r, 0));
  }
  for (const id of lama) await db.collection('ringkasan_pbd').doc(id).delete();   // kelas/subjek yang rekodnya sudah tiada
  // Menandakan sesi ini lengkap: dashboard berhenti menggunakan fail statik, Semakan berhenti membaca semua rekod
  await db.collection('config').doc('ringkasan_' + sesi).set({ lengkap: true, versi: RK_VERSI, dikemas: getTimestamp() });
  rkLengkapSesi = {};
  return n;
}
