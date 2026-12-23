// Bina mockup satu fail: 2026 = agregat sebenar, 2027 = MURID REKAAN melalui rkBina + rkGabung (kod sama seperti sistem)
import fs from 'fs';
const P = new URL('../public/', import.meta.url), baca = f => fs.readFileSync(new URL(f, P), 'utf8');
// Skala TP sebenar daripada firebase-config.js, tanpa bahagian Firestore
const K0 = baca('js/firebase-config.js'), SKALA = 'let _skalaTP = {};\n' + K0.slice(K0.indexOf('const TP_NAMA'), K0.indexOf('/* Sesi bermula 2026'));
const { rkBina, rkGabung } = new Function(SKALA + baca('js/ringkasan.js') + ';return {rkBina,rkGabung}')(), DATA = new Function(baca('js/dashboard-data.js') + ';return DATA')();
let b = 7; const r = () => (b = Math.imul(b ^ (b >>> 15), 2246822519) + 0x9e3779b9 | 0, (b >>> 0) / 2 ** 32), T = ['SATU', 'DUA', 'TIGA', 'EMPAT', 'LIMA', 'ENAM'], docs = [];
T.forEach((t, ti) => { for (let k = 0; k < 6; k++) { const kelas = t + ' K' + k, jant = {}, bolehan = {};
  for (let i = 0; i < 31; i++) { const id = kelas + i; jant[id] = r() < .5 ? 'LELAKI' : 'PEREMPUAN'; bolehan[id] = (r() + r() + r() - 1.5) * .95 - (r() < (ti ? .012 : .07) ? 2.1 : 0) - (jant[id] === 'LELAKI' ? .07 : 0); }
  DATA.subjek.filter(s => s.tahun[t] && s.kod !== 'PM' && !(s.kod === 'MATH' && k > 1) && !(s.kod === 'SCI' && k > 1) && !(s.kod === 'MT' && k < 2) && !(s.kod === 'SN' && k < 2)).forEach(s => {
    const h = s.tahun[t], pu = h.reduce((a, n, i) => a + n * (i + 1), 0) / h.reduce((a, n) => a + n, 0), anjak = pu + .12 + (s.kod === 'BI' ? .22 : s.kod === 'MUZ' ? -.18 : s.kod === 'PSV' ? -.14 : 0), us = s.unit.filter(u => u.t === t), rekod = [];
    for (let q = 0; q < 12; q++) { const u = us[q % 3]; rekod.push({ tahun: t, tahun_rekod: '2027', topik: 'Unit ' + (q % 4 + 1), topik_pembelajaran_main: q < 6 && u ? u.u : '', sub_topik: 'x', murid: Object.keys(jant).map(id => ({ noKp: id, tp: (ti ? x => x : x => Math.min(3, Math.max(1, x - 1)))(Math.max(1, Math.min(6, Math.round(anjak - (q < 6 && u ? .3 : 0) + bolehan[id] + (r() - .5) * 1.5)))) })) }); }
    docs.push(rkBina(kelas, s.nm, '2027', rekod, jant)); }); } });
const c27 = { ...rkGabung(docs, '2027'), contoh: true };
let h = baca('dashboard-baru.html').replace(/<!--FIREBASE-->[\s\S]*?<!--\/FIREBASE-->\n/, '')
  .replace(/<!--DATA-->[\s\S]*?<!--\/DATA-->/, () => '<script>' + SKALA + '</script><script>window.PBD_STATIK=' + JSON.stringify({ 2026: DATA, 2027: c27 }).replace(/</g, '\\u003c') + '</script>')
  .replace('<script src="js/dashboard-pentas.js"></script>', () => '<script>\n' + baca('js/dashboard-pentas.js') + '</script>')
  .replace('</title>', '</title>\n<meta name="claude:search" content="Dashboard pembentangan PBD sekolah. Setiap murid ialah satu titik cahaya yang menyusun semula mengikut tahap, tahun, subjek dan risiko. Ada pilihan sesi 2026 dan 2027, jadual penguasaan setiap subjek, peta subjek ikut tahun, dan perbandingan dua tahun. Latar hijau gelap dengan angka besar.">');
fs.writeFileSync(new URL('./dashboard-premium.html', import.meta.url), h);
console.log((h.length / 1024 | 0) + ' KB', '2027 contoh:', c27.keseluruhan.join(), 'risiko', c27.risk.jum);
