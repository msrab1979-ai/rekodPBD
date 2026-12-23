// ============================================================================
// RINGKASAN PBD — analisis automatik untuk dashboard
// ----------------------------------------------------------------------------
// Koleksi `ringkasan_pbd`: SATU dokumen bagi setiap sesi + kelas + subjek,
// dikira semula setiap kali rekod kelas itu disimpan, dijana atau dipadam.
// Dashboard membaca ringkasan ini (~500 dokumen) dan bukan rekod_pbd (16,000+).
//
//   rkKemas(kelas, subjek, sesi)  selepas menulis atau memadam rekod
//   rkSemua(sesi)                 kira semula semuanya (Tetapan sistem)
//   rkGabung(docs, sesi)          ringkasan → bentuk DATA dashboard
//
// SESIAPA YANG MENAMBAH TEMPAT BAHARU YANG MENULIS rekod_pbd MESTI memanggil
// rkKemas selepasnya, jika tidak dashboard ketinggalan.
// Fail ini juga dibaca oleh dashboard/jana-data.mjs (RK_KOD, RK_TERAS).
// ============================================================================

// "SCEINCE" ialah ejaan sebenar dalam pangkalan data.
const RK_KOD = {
  'BAHASA MELAYU': ['BM', 'Bahasa Melayu', 1], 'BAHASA INGGERIS': ['BI', 'Bahasa Inggeris', 1],
  'MATEMATIK': ['MT', 'Matematik', 1], 'MATHEMATICS': ['MATH', 'Mathematics (DLP)', 1],
  'SAINS': ['SN', 'Sains', 1], 'SCEINCE': ['SCI', 'Science (DLP)', 1], 'SCIENCE': ['SCI', 'Science (DLP)', 1],
  'PENDIDIKAN ISLAM': ['PI', 'Pendidikan Islam', 0], 'MORAL': ['PM', 'Pendidikan Moral', 0], 'JAWI': ['JAWI', 'Jawi', 0],
  'BAHASA ARAB': ['BA', 'Bahasa Arab', 0], 'PENDIDIKAN SENI VISUAL': ['PSV', 'Pendidikan Seni Visual', 0],
  'PENDIDIKAN JASMANI & KESIHATAN': ['PJK', 'PJK', 0], 'MUZIK': ['MUZ', 'Muzik', 0],
  'SEJARAH': ['SEJ', 'Sejarah', 0], 'REKA BENTUK TEKNOLOGI': ['RBT', 'Reka Bentuk Teknologi', 0],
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
  let tahun = kelas.split(' ')[0];
  rekod.forEach(r => {
    if (r.tahun) tahun = r.tahun;
    const utama = r.topik_pembelajaran_main;
    const nama = String((utama && utama !== r.sub_topik ? utama : r.topik) || '-').replace(/\s+/g, ' ').trim();
    const u = unit[nama] || (unit[nama] = { nama, s: 0, n: 0, l: 0 });
    (r.murid || []).forEach(m => {
      const tp = m.tp; if (!(tp >= 1 && tp <= 6)) return;
      hist[tp - 1]++; u.s += tp; u.n++; if (tp <= 2) u.l++;
      const j = jantina[m.noKp], k = rkCincang(String(m.noKp));
      const x = murid[k] || (murid[k] = [0, 0, j === 'LELAKI' ? 'L' : j === 'PEREMPUAN' ? 'P' : '']);
      x[0] += tp; x[1]++;
    });
  });
  return { sesi: String(sesi), tahun, kelas, subjek, rekod: rekod.length, hist, murid, unit: Object.values(unit).filter(u => u.n) };
}

/* Sama seperti kptPurataMurid: purata topik yang dinilai sahaja, dibundarkan. */
const rkTP = (s, n) => Math.max(1, Math.min(6, Math.round(s / n)));

function rkGabung(docs, sesi) {
  const H6 = () => [0, 0, 0, 0, 0, 0], g = (o, k, f) => o[k] ?? (o[k] = f());
  const S = {}, M = {}; let rekodN = 0;
  docs.filter(d => d.rekod > 0).forEach(d => {
    rekodN += d.rekod;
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
      if (m.j) { jantina[m.j][0]++; if (tp >= 3) jantina[m.j][1]++; } });
    const unit = Object.values(s.unit).filter(u => u.n >= 60).map(u => ({ t: u.t, u: u.u, p: u.s / u.n, low: u.l / u.n, n: u.n })).sort((a, b) => a.p - b.p).slice(0, 6);
    return { nm, kod, nama, teras, rekod: s.rekod, hist: s.hist, tahun: s.tahun, muridHist, tahunMurid, jantina, unit };
  });
  const keseluruhan = H6(), tahunHist = {}, risk = { jum: 0, L: 0, P: 0, tahun: {}, subj: { BM: 0, BI: 0, MT: 0, SN: 0 }, satu: 0 };
  Object.values(M).forEach(m => {
    const tp = rkTP(m.s, m.n), lemah = new Set(); keseluruhan[tp - 1]++; g(tahunHist, m.t, H6)[tp - 1]++;
    Object.entries(m.sj).forEach(([sj, [a, b]]) => { const k = RK_TERAS[(RK_KOD[sj] || [])[0]]; if (k && Math.round(a / b) <= 2) lemah.add(k); });
    if (lemah.size) risk.satu++;
    if (lemah.size > 1) { risk.jum++; if (m.j) risk[m.j]++; risk.tahun[m.t] = (risk.tahun[m.t] || 0) + 1; lemah.forEach(k => risk.subj[k]++); }
  });
  return { dijana: new Date().toISOString(), tahunRekod: String(sesi), rekodN, keseluruhan, tahunHist, risk, subjek };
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

/* Tidak pernah membuang ralat: rekod guru sudah selamat disimpan, dan kegagalan
   di sini hanya bermakna dashboard lewat sehingga simpanan seterusnya. */
async function rkKemas(kelas, subjek, sesi) {
  try {
    if (!kelas || !subjek || !sesi) return;
    const [snap, jantina] = await Promise.all([
      db.collection('rekod_pbd').where('kelas', '==', kelas).where('subjek', '==', subjek).where('tahun_rekod', '==', String(sesi)).get(),
      rkJantinaKelas(kelas)]);
    const d = rkBina(kelas, subjek, sesi, snap.docs.map(x => x.data()), jantina);
    await db.collection('ringkasan_pbd').doc(rkId(kelas, subjek, sesi)).set({ ...d, dikemas: getTimestamp() });
  } catch (e) { console.warn('Ringkasan dashboard tidak dikemas kini:', kelas, subjek, e.message); }
}

async function rkKemasBanyak(pasangan) {           // [{kelas, subjek, tahun_rekod}]
  const unik = {}; pasangan.forEach(r => { unik[[r.kelas, r.subjek, r.tahun_rekod].join('|')] = r; });
  for (const r of Object.values(unik)) { await rkKemas(r.kelas, r.subjek, r.tahun_rekod); await new Promise(z => setTimeout(z, 0)); }
}

/* Kira semula seluruh sesi, satu kelas pada satu masa (lihat Pantang Firestore). */
async function rkSemua(sesi, kemajuan) {
  const lama = new Set(); (await db.collection('ringkasan_pbd').where('sesi', '==', String(sesi)).get()).forEach(d => lama.add(d.id));
  const kelasSemua = new Set(); (await db.collection('murid').get()).forEach(d => { const m = d.data(); if (m.tahun && m.kelas) kelasSemua.add(m.tahun + ' ' + m.kelas); });
  let i = 0, n = 0;
  for (const kelas of [...kelasSemua].sort()) {
    if (kemajuan) kemajuan(++i, kelasSemua.size);
    const jantina = await rkJantinaKelas(kelas), ikut = {};
    (await db.collection('rekod_pbd').where('kelas', '==', kelas).where('tahun_rekod', '==', String(sesi)).get())
      .forEach(d => { const r = d.data(); (ikut[r.subjek] = ikut[r.subjek] || []).push(r); });
    for (const subjek of Object.keys(ikut)) {
      const id = rkId(kelas, subjek, sesi); lama.delete(id); n++;
      await db.collection('ringkasan_pbd').doc(id).set({ ...rkBina(kelas, subjek, sesi, ikut[subjek], jantina), dikemas: getTimestamp() });
    }
    await new Promise(r => setTimeout(r, 0));
  }
  for (const id of lama) await db.collection('ringkasan_pbd').doc(id).delete();   // kelas/subjek yang rekodnya sudah tiada
  // Menandakan sesi ini lengkap: dashboard berhenti menggunakan fail statik
  await db.collection('config').doc('ringkasan_' + sesi).set({ lengkap: true, dikemas: getTimestamp() });
  return n;
}
