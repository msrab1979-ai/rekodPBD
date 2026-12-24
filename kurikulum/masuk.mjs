// Masukkan sukatan KPM ke dalam PBD.
//   node kurikulum/masuk.mjs kurikulum/kp2027-tahun1.json          semak sahaja (tidak menulis)
//   node kurikulum/masuk.mjs kurikulum/kp2027-tahun1.json --tulis  masukkan
// Selamat diulang: topik yang sudah ada tidak dicipta dua kali, dan ayat yang sudah
// diubah guru TIDAK ditimpa. Topik sukatan lama tidak disentuh.
// Sebelum menulis Tahun baharu, SUKATAN_BAHARU dalam firebase-config.js mesti sudah live.
import fs from 'fs';
const SUBJEK_BAHARU = { 'PENDIDIKAN JASMANI': { id: 'PJ2027', id_subjek: '19', urutan: 18, murid_terlibat: 'SEMUA' } };

/* → [{ id, data }]: dokumen topik_pembelajaran bagi satu fail sukatan */
export function binaTopik(J, idSubjek) {
  const out = [];
  for (const s of J.subjek) {
    const asas = { id_subjek: idSubjek[s.subjek], subjek: s.subjek, tahun: J.tahun, sesi_mula: J.sesi_mula, sumber: s.dokumen, aktif: true }, id = k => s.ruj + '-' + k.replace(/\./g, '-');
    s.topik.forEach((t, i) => {
      const nama = t.kod + ' ' + t.nama;
      out.push({ id: id(t.kod), data: { ...asas, topik: t.kod, topik_pembelajaran: nama, teks_asal: nama, is_subtopik: false, parent_topik_id: null, urutan: i + 1 } });
      t.sp.forEach((x, n) => { const teks = x.kod + ' ' + x.teks;
        out.push({ id: id(x.kod), data: { ...asas, topik: t.kod, topik_pembelajaran: teks, teks_asal: teks, ...(x.kumpulan ? { kumpulan: x.kumpulan } : {}), is_subtopik: true, parent_topik_id: id(t.kod), urutan: n + 1 } }); });
    });
  }
  if (new Set(out.map(x => x.id)).size !== out.length) throw new Error('ID berulang');
  return out;
}
export { SUBJEK_BAHARU };

if (process.argv[1] && import.meta.url.endsWith(encodeURI(process.argv[1].split('/').pop()))) {
  const J = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), tulis = process.argv.includes('--tulis');
  const P = 'projects/hipersispbd/databases/(default)/documents', U = 'https://firestore.googleapis.com/v1/' + P, kini = new Date().toISOString();
  const v = x => x === null ? { nullValue: null } : typeof x === 'boolean' ? { booleanValue: x } : typeof x === 'number' ? { integerValue: String(x) } : { stringValue: x };
  const pos = async (a, b) => { const r = await fetch(U + a, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error(await r.text()); return r.json(); };
  const semua = async (koleksi, f, x) => (await pos(':runQuery', { structuredQuery: { from: [{ collectionId: koleksi }], where: f && { fieldFilter: { field: { fieldPath: f }, op: 'EQUAL', value: v(x) } } } }))
    .filter(d => d.document).map(d => ({ id: d.document.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.document.fields).map(([k, y]) => [k, Object.values(y)[0]])) }));
  const sj = Object.fromEntries((await semua('subjek')).map(s => [s.subjek, s.id_subjek])), W = [], masa = { createdAt: { timestampValue: kini }, updatedAt: { timestampValue: kini } };
  const medan = d => Object.fromEntries(Object.entries(d).map(([k, x]) => [k, v(x)]));
  for (const [nama, s] of Object.entries(SUBJEK_BAHARU)) if (J.subjek.some(x => x.subjek === nama) && !sj[nama]) {
    if (Object.values(sj).includes(s.id_subjek)) throw new Error('id_subjek ' + s.id_subjek + ' sudah digunakan');
    const { id, ...d } = s; sj[nama] = s.id_subjek; console.log('+ subjek', nama);
    W.push({ update: { name: `${P}/subjek/${id}`, fields: { ...medan({ subjek: nama, aktif: true, ...d }), ...masa } }, currentDocument: { exists: false } });
  }
  const tiada = J.subjek.filter(s => !sj[s.subjek]); if (tiada.length) throw new Error('Subjek belum ada: ' + tiada.map(s => s.subjek));
  const ada = Object.fromEntries((await semua('topik_pembelajaran', 'tahun', J.tahun)).map(t => [t.id, t])), kira = {};
  for (const { id, data } of binaTopik(J, sj)) {
    const lama = ada[id], k = kira[data.subjek] = kira[data.subjek] || { baharu: 0, kemas: 0, sama: 0, diubahGuru: 0 };
    if (!lama) { k.baharu++; W.push({ update: { name: `${P}/topik_pembelajaran/${id}`, fields: { ...medan(data), ...masa } }, currentDocument: { exists: false } }); continue; }
    const d = { ...data }; delete d.aktif; delete d.urutan;
    // Ayat guru kekal; hanya ayat asal KPM dikemas kini
    if (lama.diubah_oleh) { k.diubahGuru++; delete d.topik_pembelajaran; }
    const beza = Object.keys(d).filter(m => (lama[m] ?? null) !== (typeof d[m] === 'number' ? String(d[m]) : d[m])); if (!beza.length) { k.sama++; continue; }
    k.kemas++; W.push({ update: { name: `${P}/topik_pembelajaran/${id}`, fields: { ...medan(Object.fromEntries(beza.map(m => [m, d[m]]))), updatedAt: masa.updatedAt } }, updateMask: { fieldPaths: [...beza, 'updatedAt'] }, currentDocument: { exists: true } });
  }
  console.table(kira);
  if (!W.length) console.log('Tiada perubahan.');
  else if (!tulis) console.log(W.length, 'tulisan dirancang. Tambah --tulis untuk memasukkannya.');
  else {
    W.push({ update: { name: P + '/config/pilihan', fields: { versi: { integerValue: String(Date.now()) }, dikemas: { timestampValue: kini } } }, updateMask: { fieldPaths: ['versi', 'dikemas'] }, currentDocument: { exists: true } });
    if (W.length > 500) throw new Error('Lebih 500 tulisan; bahagikan fail');
    await pos(':commit', { writes: W }); console.log(W.length, 'tulisan siap (satu transaksi).');
  }
}
