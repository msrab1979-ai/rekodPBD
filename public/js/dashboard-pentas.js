// ============================================================================
// DASHBOARD PEMBENTANGAN — setiap titik ialah seorang murid
// ----------------------------------------------------------------------------
// Sumber data setiap sesi:
//   1. PBD_STATIK[sesi]                     (mockup sahaja)
//   2. dashboard-data.js (DATA) untuk 2026, selagi config/ringkasan_2026 tiada
//   3. koleksi ringkasan_pbd                2027 dan seterusnya, dikemas kini
//      sendiri setiap kali guru menyimpan rekod (js/ringkasan.js)
// SEMUA tajuk dan ayat dikira daripada data. Jangan tulis angka terus di sini.
// ============================================================================
{
const $ = i => document.getElementById(i);
const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T6 = ['SATU', 'DUA', 'TIGA', 'EMPAT', 'LIMA', 'ENAM'], no = t => T6.indexOf(t) + 1;
const jum = a => a.reduce((x, y) => x + y, 0), rb = n => n.toLocaleString('en-US');
const cem = h => jum(h) ? (h[4] + h[5]) / jum(h) * 100 : 0, kuasa = h => jum(h) ? (jum(h) - h[0] - h[1]) / jum(h) * 100 : 0;
const pr = n => n.toFixed(1) + '%', purata = h => jum(h) ? jum(h.map((n, i) => n * (i + 1))) / jum(h) : 0;
const tambah = a => a.reduce((x, h) => x.map((n, i) => n + (h ? h[i] : 0)), [0, 0, 0, 0, 0, 0]);
const ayat = s => { const k = String(s).replace(/\s+/g, ' ').trim(); return /[\u0600-\u06FF]/.test(k) ? k : k.toLowerCase().replace(/^([^a-z]*)([a-z])/, (m, a, c) => a + c.toUpperCase()); };
/* "MASYARAKAT MUHIBAH/UNIT 4 : RAKAN SEKELAS" → "Unit 4: Rakan sekelas" */
const namaUnit = s => { const k = /unit\s*\d+/i.test(s) ? s.split('/').pop() : s, a = k.split(/\s*:\s*/); return a.length > 1 ? (/^\d+$/.test(a[0].trim()) ? 'Unit ' + a[0].trim() : ayat(a[0])) + ': ' + ayat(a.slice(1).join(': ')) : ayat(k); };
let MIN = 20;            // subjek dengan murid lebih sedikit daripada ini tidak dibandingkan
const CUKUP = .8;        // banding dengan tahun lepas hanya jika sekurang-kurangnya 80% bilangan murid tahun lepas sudah dinilai
const TAPIS = [['Semua', T6], ['Tahap 1', T6.slice(0, 3)], ['Tahap 2', T6.slice(3)], ...T6.map((t, i) => ['Tahun ' + (i + 1), [t]])];
const WARNA = ['', '#ff6a4a', '#ff6a4a', '#d79c86', '#439b8c', '#8fe3ca', '#fffaf0'], TENANG = matchMedia('(prefers-reduced-motion:reduce)').matches;
const cv = $('c'), g = cv.getContext('2d'), m = $('m');
const simpanan = {};
let D = null, Dlepas = null, sesi = '', tapis = 0, ukur = 'cem', pilih = '', bab = [], kini = 0, titik = [], label = [], W, H, B, mula = 0, bingkai = 0, io;

// ── Data ────────────────────────────────────────────────────────────────────
async function muatSesi(y) {
  if (simpanan[y] !== undefined) return simpanan[y];
  if (window.PBD_STATIK) return simpanan[y] = PBD_STATIK[y] || null;
  const meta = await db.collection('config').doc('ringkasan_' + y).get().then(d => (d.exists && d.data()) || {}), penuh = meta.lengkap;
  if (!penuh && typeof DATA !== 'undefined' && DATA.tahunRekod === y) return simpanan[y] = DATA;
  /* Satu sesi = ~500 dokumen. Agregat (tiada nama atau No. KP) disimpan pada peranti:
     15 minit bagi sesi semasa, 7 hari bagi sesi lepas. "Kira semula" membatalkannya. */
  const K = 'pbd_dash_' + y, v = meta.dikemas && meta.dikemas.toMillis ? meta.dikemas.toMillis() : 0, had = +y < +(await dapatkanTahunSemasa()) ? 6048e5 : 9e5;
  try { const c = JSON.parse(localStorage.getItem(K) || 'null'); if (c && c.v === v && Date.now() - c.pada < had) return simpanan[y] = c.out; } catch (e) { /* baca semula */ }
  const docs = []; (await db.collection('ringkasan_pbd').where('sesi', '==', y).get()).forEach(d => docs.push(d.data()));
  const kemas = Math.max(0, ...docs.map(d => d.dikemas && d.dikemas.toMillis ? d.dikemas.toMillis() : 0));
  const out = rkGabung(docs, y); if (kemas) out.dijana = new Date(kemas).toISOString();
  if (out.rekodN) try { localStorage.setItem(K, JSON.stringify({ v, pada: Date.now(), out })); } catch (e) { /* storan disekat */ }
  return simpanan[y] = out.rekodN ? out : null;
}
const subjek = d => d.subjek.filter(s => jum(s.muridHist) >= MIN).sort((a, b) => cem(b.muridHist) - cem(a.muridHist));

// ── Babak ───────────────────────────────────────────────────────────────────
const sek = (k, isi, penuh, lain) => `<section data-k="${k}" class="${penuh ? 'penuh ' : ''}${lain || ''}"><div>${isi}</div></section>`;
const kunciTP = '<span class="kunci">' + [1, 2, 3, 4, 5, 6].map(i => `<span><i class="k${i}"></i>TP${i}</span>`).join('') + '</span>';
function barTP(h) { const n = jum(h); return `<div class="susun" role="img" aria-label="${h.map((x, i) => 'TP' + (i + 1) + ' ' + x).join(', ')}">${h.map((x, i) => x ? `<i class="k${i + 1}" style="width:${x / n * 100}%"></i>` : '').join('')}</div>`; }

function bina() {
  MIN = D.subjek.some(s => jum(s.muridHist) >= 20) ? 20 : 1;   // minggu pertama sesi baharu
  const K = D.keseluruhan, N = jum(K), Nl = Dlepas ? jum(Dlepas.keseluruhan) : 0, cukup = Nl && N >= Nl * CUKUP, S = subjek(D), R = D.risk, tarikh = new Date(D.dijana).toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' });
  const beza = cukup ? cem(K) - cem(Dlepas.keseluruhan) : null;
  const TH = T6.filter(t => D.tahunHist[t]).map(t => [t, cem(D.tahunHist[t])]).sort((a, b) => a[1] - b[1]), rendah = TH[0], tinggi = TH.at(-1), hr = D.tahunHist[rendah[0]];
  const bawah = S.slice(-2).reverse(), belum = K[0] + K[1];
  const babak = [];
  babak.push(sek('dewan', `<span class="angka"><span id="n">${cem(K).toFixed(1)}</span><small>%</small></span><h1>murid kita mencapai tahap cemerlang</h1>
    <p>Setiap titik cahaya ialah seorang murid. <b>${rb(K[4] + K[5])} daripada ${rb(N)}</b> mencapai purata TP5 atau TP6 merentasi semua subjek.${beza === null ? '' : ` <b>${beza >= 0 ? 'Naik' : 'Turun'} ${Math.abs(beza).toFixed(1)} mata</b> berbanding ${+sesi - 1}.`}${Nl && !cukup ? ` Penilaian masih berjalan, jadi angka ini belum boleh dibandingkan dengan ${+sesi - 1}.` : ''}</p>
    <p class="kecil">${D.contoh ? 'Angka contoh untuk menunjukkan rupa sesi ini. Bukan data sekolah.' : `Sesi ${E(sesi)}, dikemas kini ${tarikh} daripada ${rb(D.rekodN)} rekod.`}</p>`));
  babak.push(sek('tahap', `<h2>${belum ? (belum / N < .02 ? 'Hanya ' : '') + belum + ' murid belum menguasai' : 'Semua murid sudah menguasai'}</h2>
    <p><b>${pr(kuasa(K))}</b> sudah berada pada TP3 ke atas. ${K[3] ? `Cabaran seterusnya ialah menolak <b>${rb(K[3])} murid TP4</b> naik ke TP5.` : ''}</p><p class="kecil">Tahap setiap murid ialah purata semua subjeknya.</p>`));
  babak.push(sek('tahun', `<h2>${TH.length > 1 ? `Tahun ${no(rendah[0])} paling memerlukan perhatian` : `Baru Tahun ${no(rendah[0])} yang dinilai`}</h2><p>${TH.length > 1 ? `Tahun ${no(tinggi[0])} mencapai <b>${pr(tinggi[1])}</b>. ` : ''}Tahun ${no(rendah[0])} pada <b>${pr(rendah[1])}</b>, iaitu ${jum(hr) - hr[4] - hr[5]} murid daripada ${jum(hr)} belum sampai ke TP5.</p><p class="kecil">Angka di atas setiap kumpulan ialah peratus cemerlang.</p>`));
  babak.push(sek('subjek', `<h2>Penguasaan setiap subjek</h2><div class="tapis" id="tapis" role="group" aria-label="Tapis tahun"></div><div id="jadual"></div>`, 1, 'rapat'));
  babak.push(sek('peta', `<h2>Di mana kekuatan dan kelemahan kita</h2><div class="tapis" id="ukur" role="group" aria-label="Pilih ukuran"></div><div id="peta"></div>`, 1, 'rapat'));
  babak.push(sek('satu', `<label class="kecil" for="pilih">Pilih subjek</label><br><select id="pilih">${[...S].sort((a, b) => a.nama.localeCompare(b.nama)).map(s => `<option value="${E(s.nm)}">${E(s.nama)}</option>`).join('')}</select><div id="satu"></div>`));
  babak.push(sek('kabur', jantinaHTML(S), 1));
  const unit = D.subjek.filter(s => s.teras).flatMap(s => s.unit.filter(u => u.n >= 200).map(u => ({ ...u, sj: s.nama }))).sort((a, b) => b.low - a.low).slice(0, 7);
  if (unit.length) babak.push(sek('kabur', `<h2>Unit yang perlu diajar semula</h2><p>Unit subjek teras dengan peratus penilaian TP1 dan TP2 paling tinggi.</p><div class="lorong unit">${unit.map(u => `<article><span>${E(u.sj)}, T${no(u.t)}</span><h3>${E(namaUnit(u.u))}</h3><div class="susun"><i class="k2" style="width:${Math.min(100, u.low * 250)}%"></i></div><span class="jurang">${pr(u.low * 100)}</span></article>`).join('')}</div><p class="kecil">Bar penuh bersamaan 40%. Unit dengan kurang daripada 200 penilaian tidak dikira.</p>`, 1));
  const rt = T6.filter(t => R.tahun[t]).sort((a, b) => R.tahun[b] - R.tahun[a]), NM = { BM: 'Bahasa Melayu', BI: 'Bahasa Inggeris', MT: 'Matematik', SN: 'Sains' };
  babak.push(sek('risiko', `<span class="angka" style="color:var(--awas)">${R.jum}</span><h1>murid perlu dibantu dahulu</h1><p>Purata TP1 atau TP2 dalam sekurang-kurangnya dua subjek teras.${rt.length ? ` <b>${R.tahun[rt[0]]} daripadanya murid Tahun ${no(rt[0])}</b>.` : ''} ${R.L} lelaki, ${R.P} perempuan.</p>
    <ul class="senarai"><li style="color:var(--ink);font-weight:600">Antara ${R.jum} murid ini</li>${Object.entries(R.subj).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<li>Lemah dalam ${NM[k]}<b>${n} murid</b></li>`).join('')}</ul><p class="kecil" style="margin-top:8px">Seluruh sekolah: ${R.satu} murid lemah dalam sekurang-kurangnya satu subjek teras.</p>
    <p class="kecil">Hanya bilangan dipaparkan. Titik tidak menunjukkan murid tertentu.</p>`));
  if (cukup) babak.push(sek('kabur', bandingHTML(S), 1));
  const fokus = [[R.jum, 'murid berisiko', rt.length ? `Kumpulan intervensi kecil, bermula dengan ${R.tahun[rt[0]]} murid Tahun ${no(rt[0])}.` : 'Tiada murid berisiko buat masa ini.'],
    ...bawah.map(s => [jum(s.muridHist) - s.muridHist[4] - s.muridHist[5], 'murid belum cemerlang dalam ' + s.nama, s.muridHist[3] ? `${s.muridHist[3]} murid sudah di TP4 dan paling hampir naik ke TP5.` : 'Bermula dengan murid TP1 hingga TP3.'])];
  babak.push(sek('kabur', `<h2>Perkara untuk diputuskan hari ini</h2><div class="tindak">${fokus.map(([a, h, p]) => `<article><strong>${rb(a)}</strong><h3>${E(h)}</h3><p>${E(p)}</p><p>Pemilik: belum ditetapkan<br>Tarikh siap: belum ditetapkan</p></article>`).join('')}</div>
    <p class="kecil">Cadangan untuk dibincangkan. Menguasai bermaksud TP3 ke atas. Cemerlang bermaksud TP5 dan TP6.</p>`, 1));
  m.innerHTML = babak.join('');
  if (!S.some(s => s.nm === pilih)) pilih = bawah[0].nm;
  $('pilih').value = pilih; $('pilih').onchange = e => { pilih = e.target.value; satuHTML(); if (bab[kini].dataset.k === 'satu') { saiz(); gerak(); } };
  jadualHTML(); petaHTML(); satuHTML();
}
function butang(el, senarai, on, f) { el.innerHTML = senarai.map((x, i) => `<button aria-pressed="${on === i}">${x}</button>`).join(''); [...el.children].forEach((b, i) => b.onclick = () => f(i)); }

function jadualHTML() {
  butang($('tapis'), TAPIS.map(t => t[0]), tapis, i => { tapis = i; jadualHTML(); });
  const th = TAPIS[tapis][1], r = D.subjek.map(s => ({ s, h: tambah(th.map(t => s.tahunMurid[t])), p: tambah(th.map(t => s.tahun[t])) })).filter(x => jum(x.h) >= (tapis ? 5 : MIN)).sort((a, b) => cem(b.h) - cem(a.h));
  $('jadual').innerHTML = `${kunciTP.replace('"kunci"', '"kunci tel"')}<table class="jad"><thead><tr><th>Subjek</th><th class="sm">Murid</th><th class="bw" style="text-align:left">${kunciTP}</th><th class="sm">Purata TP</th><th>Menguasai</th><th>Cemerlang</th></tr></thead><tbody>${r.map(({ s, h, p }, i) => `<tr class="${s.teras ? 'teras' : ''} ${i > r.length - 3 ? 'fokus' : ''}"><td class="pn"><button data-s="${E(s.nm)}">${E(s.nama)}</button></td><td class="sm">${rb(jum(h))}</td><td class="bw">${barTP(h)}</td><td class="sm">${purata(p).toFixed(2)}</td><td>${pr(kuasa(h))}</td><td class="cem">${pr(cem(h))}</td></tr>`).join('')}</tbody></table>
    <p class="kecil">Subjek teras ditulis tebal. Tekan nama subjek untuk melihat perinciannya.</p>`;
  $('jadual').querySelectorAll('button').forEach(b => b.onclick = () => { const s = D.subjek.find(x => x.nm === b.dataset.s); if (jum(s.muridHist) < MIN) return; pilih = s.nm; $('pilih').value = pilih; satuHTML(); ke(bab.findIndex(x => x.dataset.k === 'satu')); });
}
function petaHTML() {
  butang($('ukur'), ['Cemerlang (TP5–6)', 'Menguasai (TP3–6)'], ukur === 'cem' ? 0 : 1, i => { ukur = i ? 'kuasa' : 'cem'; petaHTML(); });
  const f = ukur === 'cem' ? cem : kuasa, dasar = ukur === 'cem' ? 0 : 80;
  const sel = h => { if (!h || jum(h) < 5) return '<td><span style="color:var(--sub)">–</span></td>'; const v = f(h), x = Math.max(0, Math.min(1, (v - dasar) / (100 - dasar))), L = 24 + x * 58;
    const lemah = ukur === 'cem' ? v < 40 : v < 90; return `<td><span style="background:${lemah ? '#ff6a4a' : `hsl(166 ${46 + x * 14}% ${L}%)`};color:${lemah || L > 41 ? '#052320' : '#fffaf0'}">${v.toFixed(0)}</span></td>`; };
  $('peta').innerHTML = `<table class="jad peta"><thead><tr><th data-p="Subjek">Subjek</th>${T6.map((t, i) => `<th data-p="T${i + 1}">Tahun ${i + 1}</th>`).join('')}</tr></thead><tbody>${subjek(D).map(s => `<tr class="${s.teras ? 'teras' : ''}"><td class="pn">${E(s.nama)}</td>${T6.map(t => sel(s.tahunMurid[t])).join('')}</tr>`).join('')}</tbody></table>
    <p class="kecil">Peratus murid. Kotak jingga: bawah ${ukur === 'cem' ? '40% cemerlang' : '90% menguasai'}. Tanda – bermaksud tiada atau kurang daripada 5 murid dinilai.</p>`;
}
function satuHTML() {
  const s = D.subjek.find(x => x.nm === pilih), h = s.muridHist, J = s.jantina, gj = k => J[k][0] ? pr(J[k][1] / J[k][0] * 100) : '–', u = s.unit.filter(x => x.n >= 200).slice(0, 3);
  $('satu').innerHTML = `<h2 style="margin-top:14px">${E(s.nama)}</h2><div class="fakta"><div><b>${pr(kuasa(h))}</b><span>menguasai</span></div><div><b>${pr(cem(h))}</b><span>cemerlang</span></div><div><b>${purata(s.hist).toFixed(2)}</b><span>purata TP</span></div><div><b>${rb(jum(h))}</b><span>murid dinilai</span></div></div>
    <ul class="senarai"><li>Lelaki menguasai<b>${gj('L')}</b></li><li>Perempuan menguasai<b>${gj('P')}</b></li></ul>${u.length ? `<ul class="senarai"><li style="color:var(--ink);font-weight:600">Unit dengan purata TP terendah</li>${u.map(x => `<li>T${no(x.t)}, ${E(namaUnit(x.u))}<b>${x.p.toFixed(2)}</b></li>`).join('')}</ul>` : ''}`;
}
function dumbel(baris, dari, ke, f) { return baris.map(r => { const X = v => (v - dari) / (ke - dari) * 100, a = X(r.a), b = X(r.b), dekat = Math.abs(a - b) < 9, kiri = a <= b;
  return `<article><h3>${E(r.nama)}</h3><div class="garis"><u style="left:${Math.min(a, b)}%;width:${Math.abs(a - b)}%"></u><i style="left:${a}%;background:${f.ca}"></i><i style="left:${b}%;background:${f.cb}"></i><em style="left:${a}%;${dekat ? `transform:translateX(${kiri ? '-100%' : '0'})` : ''}">${r.a.toFixed(1)}</em><em style="left:${b}%;${dekat ? `transform:translateX(${kiri ? '0' : '-100%'})` : ''}">${r.b.toFixed(1)}</em></div><span class="jurang" ${r.awas ? 'style="color:var(--awas)"' : ''}>${f.teks(r)}</span></article>`; }).join(''); }
function jantinaHTML(S) {
  const r = S.filter(s => s.jantina.L[0] >= MIN && s.jantina.P[0] >= MIN).map(s => ({ nama: s.nama, a: s.jantina.L[1] / s.jantina.L[0] * 100, b: s.jantina.P[1] / s.jantina.P[0] * 100 })).sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a)).slice(0, 7);
  if (!r.length) return '<h2>Data jantina belum mencukupi</h2>';
  const j = r[0], dari = Math.max(0, Math.floor(Math.min(...r.flatMap(x => [x.a, x.b])) - 2)), siapa = j.b > j.a ? 'lelaki' : 'perempuan';
  return `<h2>${Math.abs(j.b - j.a) < 1 ? 'Lelaki dan perempuan hampir sama' : `Murid ${siapa} ketinggalan paling jauh dalam ${E(j.nama)}`}</h2><p>Peratus murid menguasai (TP3 ke atas). <span class="kunci"><span><i class="k5"></i>Lelaki</span><span><i class="k3"></i>Perempuan</span></span></p>
    <div class="lorong">${dumbel(r, dari, 100.5, { ca: '#8fe3ca', cb: '#d79c86', teks: x => Math.abs(x.b - x.a).toFixed(1) + ' <small>mata</small>' })}</div><p class="kecil">Skala bermula pada ${dari}%. Tujuh subjek dengan jurang terbesar.</p>`;
}
function bandingHTML(S) {
  const r = S.map(s => { const l = Dlepas.subjek.find(x => x.nm === s.nm); return l && jum(l.muridHist) >= MIN && jum(s.muridHist) >= jum(l.muridHist) * .5 ? { nama: s.nama, a: cem(l.muridHist), b: cem(s.muridHist) } : null; }).filter(Boolean).sort((x, y) => (y.b - y.a) - (x.b - x.a));
  if (!r.length) return `<h2>Belum ada subjek untuk dibandingkan dengan ${+sesi - 1}</h2>`;
  r.forEach(x => x.awas = x.b < x.a); const naik = r.filter(x => x.b > x.a).length, papar = r.length > 8 ? [...r.slice(0, 4), ...r.slice(-4)] : r, dari = Math.max(0, Math.floor(Math.min(...papar.flatMap(x => [x.a, x.b])) - 4));
  return `<h2>${naik} daripada ${r.length} subjek meningkat berbanding ${+sesi - 1}</h2><p>Peratus murid cemerlang. <span class="kunci"><span><i class="k4"></i>${+sesi - 1}</span><span><i class="k6"></i>${E(sesi)}</span></span></p>
    <div class="lorong">${dumbel(papar, dari, 100, { ca: '#439b8c', cb: '#fffaf0', teks: x => (x.b >= x.a ? '+' : '−') + Math.abs(x.b - x.a).toFixed(1) + ' <small>mata</small>' })}</div><p class="kecil">${r.length > 8 ? 'Empat perubahan terbaik dan empat terendah. ' : ''}Skala bermula pada ${dari}%.</p>`;
}

// ── Titik ───────────────────────────────────────────────────────────────────
function binaTitik() {
  const lama = titik; titik = [];
  T6.forEach((t, ti) => { let k = 0; const r = (D && D.risk.tahun[t]) || 0; ((D && D.tahunHist[t]) || []).forEach((n, i) => { for (let j = 0; j < n; j++) titik.push({ t: ti, tp: i + 1, risk: k++ < r, a: 0, r: 2, c: WARNA[i + 1] }); }); });
  titik.forEach((d, i) => { const o = lama[i % (lama.length || 1)]; if (o) { d.x = o.x; d.y = o.y; } else { const a = i * 2.39996; d.x = W * .7 + Math.cos(a) * W * (.3 + (i % 97) / 120); d.y = H / 2 + Math.sin(a) * H * (.4 + (i % 89) / 110); } });
}
function set(d, x, y, r, a, c) { d.X = x; d.Y = y; d.R = r; d.A = a; d.C = c || WARNA[d.tp]; }
function dewan() {
  const N = titik.length, urut = [...titik].sort((a, b) => a.tp - b.tp || a.t - b.t), R = Math.min(B.w / 2, B.h * .96), cx = B.x + B.w / 2, cy = B.y + (B.h + R) / 2, baris = Math.max(2, Math.round(Math.sqrt(N / 2.15)));
  const jj = [...Array(baris)].map((_, i) => .34 + .66 * i / (baris - 1)), J = jum(jj), tmp = []; let baki = N;
  jj.forEach((v, i) => { const n = i === baris - 1 ? baki : Math.min(baki, Math.round(N * v / J)); baki -= n; for (let k = 0; k < n; k++) tmp.push([Math.PI * (n > 1 ? 1 - k / (n - 1) : .5), v]); });
  tmp.sort((a, b) => b[0] - a[0] || a[1] - b[1]); const s = Math.min(14, R * .66 / (baris - 1));
  urut.forEach((d, i) => { const [a, v] = tmp[i]; set(d, cx + Math.cos(a) * R * v, cy - Math.sin(a) * R * v, s * .33, 1); });
}
function timbun(kump, lajur) {
  const br = Math.ceil(kump.length / lajur), kw = B.w / lajur, kh = B.h / br, maks = Math.max(1, ...kump.map(k => k.d.length)); let c = 1, s = 0;
  for (let i = 3; i < 40; i++) { const z = Math.min(16, kw * .82 / i, (kh - 84) / Math.ceil(maks / i)); if (z > s) { s = z; c = i; } }
  kump.forEach((k, i) => { const x0 = B.x + kw * (i % lajur) + (kw - s * c) / 2, y0 = B.y + kh * (Math.floor(i / lajur) + 1) - 34;
    k.d.forEach((d, j) => set(d, x0 + s * ((k.d.length < c ? (c - k.d.length) / 2 : 0) + j % c + .5), y0 - s * (Math.floor(j / c) + .5), s * .35, 1, k.c && k.c[j]));
    label.push({ x: x0 + s * c / 2, y: y0 + 25, t: k.bawah }, { x: x0 + s * c / 2, y: y0 - s * Math.ceil(k.d.length / c) - 12, t: k.atas, b: 1, w: k.w }); });
}
function susun() {
  label = []; const k = bab[kini].dataset.k, lj = W < 861 ? 3 : 6, ikut = t => titik.filter(d => d.t === t);
  if (k === 'dewan') return dewan();
  if (k === 'tahap') return timbun([1, 2, 3, 4, 5, 6].filter(v => v > 1 || D.keseluruhan[0]).map(v => { const d = titik.filter(x => x.tp === v); return { d, bawah: 'TP' + v, atas: rb(d.length) }; }), W < 861 && D.keseluruhan[0] ? 6 : D.keseluruhan[0] ? 6 : 5);
  if (k === 'tahun') return timbun(T6.map((t, i) => ({ d: ikut(i).sort((a, b) => b.tp - a.tp), bawah: 'Tahun ' + (i + 1), atas: D.tahunHist[t] ? pr(cem(D.tahunHist[t])) : '–' })), lj);
  if (k === 'satu') { const s = D.subjek.find(x => x.nm === pilih); titik.forEach(d => set(d, d.x, d.y, d.r, 0));
    return timbun(T6.map((t, i) => { const h = s.tahunMurid[t] || [0, 0, 0, 0, 0, 0], c = []; for (let v = 5; v >= 0; v--) for (let j = 0; j < h[v]; j++) c.push(WARNA[v + 1]); return { d: ikut(i).slice(0, c.length), c, bawah: 'Tahun ' + (i + 1), atas: jum(h) ? pr(cem(h)) : '–' }; }), lj); }
  if (k === 'risiko') { timbun(T6.map((t, i) => ({ d: ikut(i).sort((a, b) => b.risk - a.risk), bawah: 'Tahun ' + (i + 1), atas: String(D.risk.tahun[t] || 0), w: D.risk.tahun[t] ? '#ff6a4a' : '' })), lj);
    return titik.forEach(d => { if (d.risk) { d.R *= 1.12; d.C = '#ff6a4a'; } else d.A = .16; }); }
  titik.forEach((d, i) => { const q = Math.sin(i * 127.1) * 43758.5, z = Math.sin(i * 311.7) * 24634.6; set(d, (q - Math.floor(q)) * W, (z - Math.floor(z)) * H, 1.1, .16); });
}
function gerak(segera) { if (!D) { g.clearRect(0, 0, W, H); return; } titik.forEach((d, i) => { d.x0 = d.x; d.y0 = d.y; d.a0 = d.a; d.r0 = d.r; d.l = (i * 7919 % titik.length) / titik.length * 420; }); susun(); mula = segera || TENANG ? -1e5 : performance.now(); cancelAnimationFrame(bingkai); lukis(performance.now()); }
function lukis(w) {
  const e = w - mula, R = bab[kini].dataset.k === 'risiko'; g.clearRect(0, 0, W, H);
  for (const d of titik) { let p = Math.min(1, Math.max(0, (e - d.l) / 1150)); p = p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    d.x = d.x0 + (d.X - d.x0) * p; d.y = d.y0 + (d.Y - d.y0) * p; d.a = d.a0 + (d.A - d.a0) * p; d.r = d.r0 + (d.R - d.r0) * p; if (p > .45) d.c = d.C;
    if (d.a < .01) continue; g.globalAlpha = d.a; g.fillStyle = d.c; g.beginPath(); g.arc(d.x, d.y, Math.max(.6, d.r * (R && d.risk && !TENANG ? 1 + .16 * Math.sin(w / 380) : 1)), 0, 7); g.fill(); }
  g.textAlign = 'center'; const la = Math.min(1, Math.max(0, (e - 1000) / 500)), L = W < 861;
  for (const l of label) { g.globalAlpha = la; g.fillStyle = l.w || (l.b ? '#fffaf0' : '#b4cfc7'); g.font = l.b ? `500 ${L ? 20 : Math.min(34, W * .02)}px "Bodoni Moda",Georgia,serif` : `600 ${L ? 14 : 16}px Figtree,sans-serif`; g.fillText(l.t, l.x, l.y); }
  g.globalAlpha = 1; if (e < 1700 || (R && !TENANG)) bingkai = requestAnimationFrame(lukis);
}
function saiz() { const q = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * q; cv.height = H * q; g.setTransform(q, 0, 0, q, 0, 0);
  const b = bab[kini]; if (W < 861) { const s = b ? b.querySelector('div').offsetHeight : 200, y = 78 + s + 14, tinggi = Math.max(230, H - y - 88); B = { x: 14, y: H - 88 - tinggi, w: W - 28, h: tinggi }; } else B = { x: W * .45, y: H * .12, w: W * .51, h: H * .74 }; }

// ── Kawalan ─────────────────────────────────────────────────────────────────
function ke(i) { i = Math.max(0, Math.min(bab.length - 1, i)); m.scrollTo({ top: bab[i].offsetTop, behavior: TENANG ? 'auto' : 'smooth' }); }
function kawal() { $('balik').disabled = !kini; $('terus').disabled = kini >= bab.length - 1; [...$('nav').children].forEach((b, j) => b.setAttribute('aria-current', j === kini)); }
function tukar(i) { if (i === kini || i < 0) return; kini = i; saiz(); gerak(); kawal(); }
async function pilihSesi(y) {
  sesi = y; [...$('sesi').children].forEach(b => b.setAttribute('aria-pressed', b.textContent === y));
  const k0 = bab[kini] && bab[kini].dataset.k; let ralat = '';
  try { const [d, l] = await Promise.all([muatSesi(y), +y > 2026 ? muatSesi(String(y - 1)) : null]); if (sesi !== y) return; D = d; Dlepas = d ? l : null; }
  catch (e) { console.error(e); D = Dlepas = null; ralat = e.message; }
  $('contoh').hidden = !(D && D.contoh); if (io) io.disconnect();
  if (D) bina(); else m.innerHTML = sek('kosong', ralat ? `<h2>Data ${E(y)} tidak dapat dimuatkan</h2><p>${E(ralat)}</p>` : `<h2>Belum ada rekod untuk ${E(y)}</h2><p>Angka akan muncul di sini sebaik guru menyimpan rekod PBD pertama bagi sesi ${E(y)}. Tiada apa-apa perlu dijana.</p>`, 1).replace('<div>', '<div class="kosong">');
  bab = [...m.children]; kini = Math.max(0, bab.findIndex(b => b.dataset.k === k0 && k0 !== 'kabur'));
  $('nav').innerHTML = bab.map((b, i) => `<button aria-label="Babak ${i + 1}: ${E((b.querySelector('h1,h2') || b).textContent)}"></button>`).join(''); [...$('nav').children].forEach((b, i) => b.onclick = () => ke(i));
  m.scrollTop = bab[kini].offsetTop; saiz(); binaTitik(); gerak(); kawal();
  io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) tukar(bab.indexOf(e.target)); }), { root: m, rootMargin: '-50% 0px -49% 0px' }); bab.forEach(b => io.observe(b));
}
$('balik').onclick = () => ke(kini - 1); $('terus').onclick = () => ke(kini + 1);
$('penuh').onclick = async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch (e) { $('penuh').textContent = 'Tekan F11 atau Ctrl+Cmd+F'; } };
document.addEventListener('fullscreenchange', () => { $('penuh').textContent = document.fullscreenElement ? 'Keluar skrin penuh' : 'Skrin penuh'; });
addEventListener('keydown', e => { if (e.target.tagName === 'SELECT') return; const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); ke(kini + d); } });
addEventListener('resize', () => { saiz(); gerak(true); });
(async () => {
  saiz(); let kiniSesi = '2026';
  if (window.PBD_STATIK) kiniSesi = PBD_STATIK.mula || '2026'; else { await pbdSesiLog; try { kiniSesi = await dapatkanTahunSemasa(); } catch (e) { console.warn(e); } }
  const akhir = Math.max(2027, +kiniSesi); for (let y = 2026; y <= akhir; y++) { const b = document.createElement('button'); b.textContent = y; b.onclick = () => pilihSesi(String(y)); $('sesi').append(b); }
  await pilihSesi(kiniSesi);
  if (D && !TENANG) { const v = cem(D.keseluruhan), t0 = performance.now(), el = $('n'), k = w => { const p = Math.min(1, Math.max(0, (w - t0) / 1600)); el.textContent = (v * (1 - (1 - p) ** 4)).toFixed(1); if (p < 1) requestAnimationFrame(k); }; requestAnimationFrame(k); }
})();
}
