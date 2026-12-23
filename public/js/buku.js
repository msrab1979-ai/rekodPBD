// ============================================================================
// BUKU REKOD — semua kemahiran dalam satu topik, seluruh kelas, satu paparan
// ----------------------------------------------------------------------------
// Bentuk dokumen rekod_pbd SAMA seperti rekod.js: satu dokumen bagi setiap
// kemahiran (sub_topik) bagi setiap penilaian. Analisa, Semakan dan PBD Helper
// tidak perlu tahu halaman ini wujud.
//
// Pagar yang mesti dikekalkan:
//   - Kosong = belum dinilai (TP 0). Tiada TP yang dipilih awal.
//   - Isi seluruh kelas / seluruh murid hanya mengisi yang KOSONG.
//   - Simpan menggabungkan perubahan ikut No. KP ke atas dokumen TERKINI dalam
//     transaksi; murid lain dan catatan mereka tidak disentuh.
//   - Rekod baharu guna ID tetap (sesi+tempoh+kelas+kemahiran), jadi dua tab atau
//     dua kali tekan Simpan tidak boleh menghasilkan duplikat.
//   - Penilaian yang sudah DISEMAK tidak boleh ditulis.
// ============================================================================
(function () {
const $ = id => document.getElementById(id);
const NAMA_TP = ['', 'Tahu', 'Faham', 'Boleh buat', 'Beradab', 'Terpuji', 'Mithali'];
const BLN = ['Jan','Feb','Mac','Apr','Mei','Jun','Jul','Ogos','Sep','Okt','Nov','Dis'];
const tkh = d => d ? (+d.slice(8)) + ' ' + BLN[+d.slice(5, 7) - 1] : '';
const telefon = matchMedia('(max-width: 760px)');

const q = new URLSearchParams(location.search);
const K = { tahun: q.get('tahun') || '', kelas: q.get('kelas') || '', subjek: q.get('subjek') || '' };
const S = {
    sesi: '', pen: q.get('pen'), t: 0, sel: { j: 'cell', s: 0, p: 0 }, mod: 'kemahiran', senarai: false,
    topik: [], murid: [], rek: { P1: {}, P2: {} }, semak: { P1: null, P2: null },
    ubah: {}, hist: [], guru: namaGuruTersimpan(), idSubjek: '', simpan: false, papan: false
};
const fullKelas = K.tahun + ' ' + K.kelas;
let kunciDraf = '';

// ── Data ─────────────────────────────────────────────────────────────────────
function pecahKemahiran(teks) {
    // "1.1 NILAI NOMBOR / 1.1.1 MENYATAKAN ..." → kumpulan + kod + huraian
    const bersih = String(teks || '').replace(/\s+/g, ' ').trim();
    // Pemisah dalam data tidak seragam: " / 1.1.1", "/1.1.1", "/ 1.1.1"
    const pisah = bersih.match(/^(\d+(?:\.\d+)*\.?\s[^/]*?)\s*\/\s*(?=\d+\.\d)/);
    let kump = pisah ? pisah[1] : '', isi = pisah ? bersih.slice(pisah[0].length) : bersih;
    const kod = (isi.match(/^\d+(?:\.\d+)*/) || [''])[0];
    isi = isi.slice(kod.length).replace(/^[.:\s]+/, '');
    const rom = (isi.match(/\(([IVX]+)\)/) || [])[1];
    const arab = /[\u0600-\u06FF]/.test(isi);
    const ayat = s => arab ? s : s.toLowerCase().replace(/[a-z]/, c => c.toUpperCase());
    const g2 = kod.split('.').slice(0, 2).join('.');
    const kumpNama = kump.replace(/^\d+(?:\.\d+)*\.?\s*/, '');
    return { kod: kod + (rom ? ' ' + rom.toLowerCase() : ''), teks: ayat(isi) || bersih,
             kump: kumpNama ? (g2 ? g2 + ' ' : '') + ayat(kumpNama) : (kod.split('.').length > 2 ? g2 : '') };
}
// "NOMBOR DAN OPERASI / 1.0 NOMBOR BULAT DAN OPERASI ASAS" → "1.0 Nombor bulat dan operasi asas"
function namaTopik(s) {
    const n = s.replace(/\s+/g, ' ').trim().split(/\s\/\s*(?=\d)/).pop();
    return /[\u0600-\u06FF]/.test(n) ? n : n.toLowerCase().replace(/^([^a-z]*)([a-z])/, (m, a, c) => a + c.toUpperCase());
}
const kunciRek = (topik, sub) => topik + '|' + sub;
const kunciUbah = (pen, x) => pen + '|' + x.key;

function susunRekod(docs) {
    S.rek = { P1: {}, P2: {} };
    docs.forEach(r => {
        const p = tempohTarikh(r.tarikh_string);
        if (!p) return;
        const k = kunciRek(r.topik || '', r.sub_topik || ''), lama = S.rek[p][k];
        // Beberapa rekod untuk kemahiran yang sama: guna yang terkini
        if (!lama || (r.tarikh_string || '') > (lama.tarikh_string || '')) S.rek[p][k] = r;
    });
}

async function muat() {
    if (!K.tahun || !K.kelas || !K.subjek) { location.replace('index.html'); return; }
    showLoading('Memuatkan buku rekod...');
    try {
        S.sesi = await dapatkanTahunSemasa();
        const [sTopik, sMurid, sRekod, sSubjek, semak] = await Promise.all([
            firestoreRetry(() => db.collection('topik_pembelajaran').where('subjek', '==', K.subjek).where('tahun', '==', K.tahun).get()),
            firestoreRetry(() => db.collection('murid').where('tahun', '==', K.tahun).where('kelas', '==', K.kelas).where('status', '==', 'AKTIF').get()),
            firestoreRetry(() => db.collection('rekod_pbd').where('kelas', '==', fullKelas).where('subjek', '==', K.subjek).where('tahun_rekod', '==', S.sesi).get()),
            firestoreRetry(() => db.collection('subjek').where('subjek', '==', K.subjek).get()),
            statusSemakan(fullKelas, K.subjek, S.sesi)
        ]);
        const sj = sSubjek.empty ? {} : sSubjek.docs[0].data();
        S.idSubjek = sj.id_subjek || '';
        S.semak = semak;

        const induk = [], sub = [];
        sTopik.forEach(d => { const x = { id: d.id, ...d.data() }; if (x.aktif !== false) (x.is_subtopik ? sub : induk).push(x); });
        const urut = (a, b) => (a.urutan || 0) - (b.urutan || 0);
        induk.sort(urut); sub.sort(urut);
        const ada = new Set(induk.map(t => t.id));
        const bina = (t, senarai) => ({ id: t.id, kod: t.topik || '', main: t.topik_pembelajaran || '',
            nama: namaTopik(t.topik_pembelajaran || t.topik || ''),
            s: senarai.map(x => { const kodT = t.id ? (t.topik || '') : (x.topik || '');
                return { ...pecahKemahiran(x.topik_pembelajaran), sub: x.topik_pembelajaran || '', topik: kodT,
                         key: kunciRek(kodT, x.topik_pembelajaran || '') }; }) });
        S.topik = induk.map(t => bina(t, sub.filter(x => x.parent_topik_id === t.id))).filter(t => t.s.length);
        const yatim = sub.filter(x => !ada.has(x.parent_topik_id));
        if (yatim.length) S.topik.push(bina({ id: '', topik: '', topik_pembelajaran: 'Lain-lain' }, yatim));

        S.murid = [];
        sMurid.forEach(d => { const m = d.data(); S.murid.push({ noKp: m.noKp || d.id, nama: m.namaMurid || '', agama: m.agama || 'ISLAM' }); });
        if (sj.murid_terlibat === 'ISLAM' || sj.murid_terlibat === 'BUKAN_ISLAM') S.murid = S.murid.filter(m => m.agama === sj.murid_terlibat);
        S.murid.sort((a, b) => a.nama.localeCompare(b.nama));

        const docs = []; sRekod.forEach(d => docs.push({ id: d.id, ...d.data() }));
        susunRekod(docs);
        if (S.pen !== 'P1' && S.pen !== 'P2') S.pen = new Date().getMonth() < 5 ? 'P1' : 'P2';

        kunciDraf = 'pbd_draf_' + S.sesi + '_' + fullKelas + '_' + K.subjek;
        S.ubah = bacaStor(kunciDraf, {});
        buangDrafLapuk();
        if (bilUbah()) showToast('Draf yang belum disimpan telah dipulihkan', 'info');
        tambahKelasSaya(K);
        cariTempat();
        document.title = namaKelas(K.tahun, K.kelas) + ', ' + namaSubjek(K.subjek) + ' - Rekod PBD';
        lukis();
        if (S.sel.p) nampakPilihan();
    } catch (e) {
        console.error(e);
        $('buku').innerHTML = '<div class="kosong-hal"><h2>Buku rekod tidak dapat dimuatkan</h2><p>' + esc(e.message) +
            '</p><button class="btn utama" onclick="location.reload()">Cuba lagi</button><a href="index.html">Kembali ke kelas saya</a></div>';
    }
    hideLoading();
}

/* Kemahiran dalam draf yang sudah tiada dalam daftar topik tidak boleh disimpan. */
function buangDrafLapuk() {
    const sah = new Set(); S.topik.forEach(t => t.s.forEach(x => { sah.add('P1|' + x.key); sah.add('P2|' + x.key); }));
    Object.keys(S.ubah).forEach(k => { if (!sah.has(k)) delete S.ubah[k]; });
}

/* Buka terus pada kemahiran separuh siap, atau yang pertama belum siap. */
function cariTempat() {
    let mula = null;
    for (let t = 0; t < S.topik.length; t++) for (let s = 0; s < S.topik[t].s.length; s++) {
        const n = bil(S.topik[t].s[s]);
        if (n > 0 && n < S.murid.length) { letakPada(t, s); return; }
        if (!n && !mula) mula = [t, s];
    }
    if (mula) letakPada(mula[0], mula[1]);
}
function letakPada(t, s) {
    S.t = t; const x = S.topik[t].s[s];
    const p = S.murid.findIndex(m => !nilai(x, m.noKp));
    S.sel = { j: 'cell', s, p: Math.max(0, p) };
}

// ── Nilai semasa = rekod + perubahan belum simpan ────────────────────────────
const rekodBagi = x => S.rek[S.pen][x.key] || null;
const ubahBagi = x => S.ubah[kunciUbah(S.pen, x)] || null;
function dalamRekod(x, kp) { const r = rekodBagi(x); return r ? (r.murid || []).find(m => m.noKp === kp) || null : null; }
function nilai(x, kp) {
    const u = ubahBagi(x);
    if (u && u.tp && kp in u.tp) return u.tp[kp];
    const m = dalamRekod(x, kp); return m ? (m.tp || 0) : 0;
}
function bil(x) { let n = 0; S.murid.forEach(m => { if (nilai(x, m.noKp)) n++; }); return n; }
function tarikhBagi(x) { const u = ubahBagi(x), r = rekodBagi(x); return (u && u.tarikh) || (r && r.tarikh_string) || tarikhLalai(S.pen, S.sesi); }
const bilUbah = () => Object.keys(S.ubah).length;
const dikunci = () => !!(S.semak[S.pen] && S.semak[S.pen].status_semak === 'DISEMAK');
/* Sama seperti kptPurataMurid: hanya kemahiran yang benar-benar dinilai dikira. */
function purata(kp) {
    let a = 0, n = 0;
    S.topik.forEach(t => t.s.forEach(x => { const v = nilai(x, kp); if (v) { a += v; n++; } }));
    return n ? (a / n).toFixed(1) : '';
}

function rekodUndo() { S.hist.push(JSON.stringify(S.ubah)); if (S.hist.length > 40) S.hist.shift(); }
function simpanDraf() {
    if (!bilUbah()) { try { localStorage.removeItem(kunciDraf); } catch (e) { /* abaikan */ } }
    else if (!tulisStor(kunciDraf, S.ubah)) showToast('Draf tidak dapat disimpan pada peranti. Tekan Simpan sekarang.', 'error');
}
function sentuh(x) { const k = kunciUbah(S.pen, x); return S.ubah[k] || (S.ubah[k] = { tp: {}, cat: {} }); }
function letakTP(x, kp, v) {
    const u = sentuh(x), m = dalamRekod(x, kp), asal = m ? (m.tp || 0) : 0;
    if (v === asal) delete u.tp[kp]; else u.tp[kp] = v;
    kemas(x);
}
/* Buang entri yang kembali sama seperti asal, supaya kiraan "belum simpan" tepat. */
function kemas(x) {
    const k = kunciUbah(S.pen, x), u = S.ubah[k];
    if (u && !Object.keys(u.tp).length && !Object.keys(u.cat).length && u.tarikh === undefined && u.aktiviti === undefined) delete S.ubah[k];
}

function tetapTP(v) {
    if (dikunci() || S.simpan) return;
    const T = S.topik[S.t], { j, s, p } = S.sel, kerja = [];
    if (j === 'cell') { if (nilai(T.s[s], S.murid[p].noKp) !== v) kerja.push([T.s[s], S.murid[p].noKp]); }
    else if (!v) return;
    else if (j === 'col') S.murid.forEach(m => { if (!nilai(T.s[s], m.noKp)) kerja.push([T.s[s], m.noKp]); });
    else T.s.forEach(x => { if (!nilai(x, S.murid[p].noKp)) kerja.push([x, S.murid[p].noKp]); });
    const kosongAsal = j === 'cell' && !nilai(T.s[s], S.murid[p].noKp);
    if (kerja.length) { rekodUndo(); kerja.forEach(([x, kp]) => letakTP(x, kp, v)); simpanDraf(); }
    // Mengisi: terus ke murid seterusnya. Membetulkan: kekal di tempat yang sama.
    if (kosongAsal && v && p < S.murid.length - 1) S.sel = { j, s, p: p + 1 };
    lukis(); nampakPilihan();
}

function nampakPilihan() {
    const c = S.sel.j === 'cell' && $('c-' + S.sel.s + '-' + S.sel.p);
    if (c) c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// ── Simpan ───────────────────────────────────────────────────────────────────
function cincang(s) {   // cyrb53 — ID tetap, bukan untuk keselamatan
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (b >>> 0).toString(36).padStart(7, '0') + (a >>> 0).toString(36).padStart(7, '0');
}
const kiraRingkas = murid => { const n = murid.filter(m => m.penguasaan === 'Menguasai').length;
    return { murid, jumlah_murid: murid.length, jumlah_menguasai: n, jumlah_belum_menguasai: murid.length - n }; };
const barisMurid = (m, i, tp, cat) => ({ bil: i + 1, noKp: m.noKp, namaMurid: m.nama, tp: tp || 0, penguasaan: penguasaanTP(tp || 0), catatan: cat || '' });

async function simpanSatu(pen, t, x, u, idRekod) {
    const kod = x.topik, komposit = fullKelas + '_' + K.subjek + '_' + kod + '_' + x.sub;
    const col = db.collection('rekod_pbd');
    let ref, lama = S.rek[pen][x.key];
    if (lama) ref = col.doc(lama.id);
    else {
        // Mungkin sudah dicipta oleh guru lain atau tab lain sejak halaman dibuka
        const snap = await col.where('kelas_subjek_topik_subtopik', '==', komposit).where('tahun_rekod', '==', S.sesi).get();
        const jumpa = snap.docs.filter(d => tempohTarikh(d.data().tarikh_string) === pen)
            .sort((a, b) => (b.data().tarikh_string || '').localeCompare(a.data().tarikh_string || ''))[0];
        ref = jumpa ? jumpa.ref : col.doc('B' + S.sesi + pen + cincang(komposit));
    }
    return db.runTransaction(async tx => {
        let d = await tx.get(ref);
        // ID tetap itu kini milik tempoh lain (tarikhnya diubah di rekod.html)
        if (d.exists && tempohTarikh(d.data().tarikh_string) !== pen) { ref = col.doc(); d = { exists: false }; }
        const kini = getTimestamp();
        if (d.exists) {
            const r = d.data(), ada = new Set((r.murid || []).map(m => m.noKp));
            let murid = (r.murid || []).map(m => {
                const o = { ...m };
                if (m.noKp in u.tp) { o.tp = u.tp[m.noKp]; o.penguasaan = penguasaanTP(o.tp); }
                if (m.noKp in u.cat) o.catatan = u.cat[m.noKp];
                return o;
            });
            const baharu = S.murid.filter(m => !ada.has(m.noKp) && (u.tp[m.noKp] || u.cat[m.noKp]));
            if (baharu.length) murid = murid.concat(baharu.map((m, i) => barisMurid(m, i, u.tp[m.noKp], u.cat[m.noKp])))
                .sort((a, b) => (a.namaMurid || '').localeCompare(b.namaMurid || '')).map((m, i) => ({ ...m, bil: i + 1 }));
            const tulis = { ...kiraRingkas(murid), updatedAt: kini };
            if (!String(r.nama_guru || '').trim()) tulis.nama_guru = S.guru;
            if (u.aktiviti !== undefined) tulis.aktiviti_kelas = u.aktiviti;
            if (u.tarikh) { tulis.tarikh_string = u.tarikh; tulis.tarikh = firebase.firestore.Timestamp.fromDate(new Date(u.tarikh + 'T00:00:00')); }
            tx.update(ref, tulis);
            return { id: ref.id, ...r, ...tulis };
        }
        const tarikh = u.tarikh || tarikhLalai(pen, S.sesi);
        const rekod = {
            id_rekod: idRekod, tahun: K.tahun, kelas: fullKelas, subjek: K.subjek, id_subjek: S.idSubjek,
            topik: kod, topik_pembelajaran_main: t.id ? t.main : '', sub_topik: x.sub, nama_guru: S.guru,
            tarikh: firebase.firestore.Timestamp.fromDate(new Date(tarikh + 'T00:00:00')), tarikh_string: tarikh,
            aktiviti_kelas: u.aktiviti || '',
            ...kiraRingkas(S.murid.map((m, i) => barisMurid(m, i, u.tp[m.noKp], u.cat[m.noKp]))),
            kelas_subjek: fullKelas + '_' + K.subjek, kelas_subjek_topik: fullKelas + '_' + K.subjek + '_' + kod,
            kelas_subjek_topik_subtopik: komposit, tahun_rekod: S.sesi, createdAt: kini, updatedAt: kini
        };
        tx.set(ref, rekod);
        return { id: ref.id, ...rekod };
    });
}

async function simpan() {
    if (S.simpan || !bilUbah()) return;
    if (!S.guru) { showToast('Isi nama guru dahulu', 'error'); lukis(); const g = $('nama-guru'); if (g) g.focus(); return; }
    if (!navigator.onLine) { showToast('Tiada internet. Draf selamat pada peranti ini. Tekan Simpan semula selepas sambungan pulih.', 'error'); return; }
    S.simpan = true; lukis(); showLoading('Menyimpan...');
    let siap = 0; const gagal = [], tanpaTP = [];
    try {
        S.semak = await statusSemakan(fullKelas, K.subjek, S.sesi);
        const peta = {}; S.topik.forEach(t => t.s.forEach(x => { peta[x.key] = [t, x]; }));
        const kerja = []; let terkunci = 0;
        Object.keys(S.ubah).forEach(k => {
            const pen = k.slice(0, 2), [t, x] = peta[k.slice(3)], u = S.ubah[k];
            if (S.semak[pen] && S.semak[pen].status_semak === 'DISEMAK') { terkunci++; return; }
            if (!S.rek[pen][x.key] && !Object.values(u.tp).some(Boolean)) { tanpaTP.push(x.kod); return; }
            kerja.push({ k, pen, t, x, u });
        });
        if (terkunci) showToast(terkunci + ' kemahiran tidak disimpan: penilaian itu sudah disahkan penyemak.', 'error');
        const baharu = kerja.filter(w => !S.rek[w.pen][w.x.key]);
        const ids = baharu.length ? await tempahIdRekod(baharu.length) : [];
        baharu.forEach((w, i) => { w.id = ids[i]; });
        for (let i = 0; i < kerja.length; i += 4) {
            await Promise.all(kerja.slice(i, i + 4).map(async w => {
                try {
                    S.rek[w.pen][w.x.key] = await simpanSatu(w.pen, w.t, w.x, w.u, w.id);
                    delete S.ubah[w.k]; siap++;
                } catch (e) { console.error(e); gagal.push(w.x.kod + ': ' + e.message); }
            }));
            simpanDraf();
            showLoading('Menyimpan ' + Math.min(i + 4, kerja.length) + '/' + kerja.length);
        }
        S.hist = [];
    } catch (e) { console.error(e); gagal.push(e.message); }
    S.simpan = false; hideLoading();
    if (siap) showToast(siap + ' kemahiran disimpan', 'success');
    if (tanpaTP.length) showToast('Isi TP dahulu untuk ' + tanpaTP.slice(0, 4).join(', '), 'error');
    if (gagal.length) showToast('Tidak dapat disimpan: ' + gagal[0] + '. Draf masih ada, cuba lagi.', 'error');
    simpanKemajuan(); lukis();
    if (siap) rkKemas(fullKelas, K.subjek, S.sesi);
}

/* Halaman utama memaparkan kemajuan daripada sini, tanpa membaca rekod semula. */
function simpanKemajuan() {
    const m = bacaStor('pbd_maju', {}); let siap = 0, jum = 0;
    S.topik.forEach(t => t.s.forEach(x => { jum++; if (S.murid.length && bil(x) === S.murid.length) siap++; }));
    m[[S.sesi, fullKelas, K.subjek].join('|')] = { siap, jum, murid: S.murid.length, pen: S.pen };
    tulisStor('pbd_maju', m);
    const T = S.topik[S.t], x = T && T.s[S.sel.s];
    if (x) tulisStor('pbd_akhir', { ...K, sesi: S.sesi, pen: S.pen, kod: x.kod, teks: x.teks, tp: S.murid.map(z => nilai(x, z.noKp)) });
}

async function hantarSemula() {
    const d = S.semak[S.pen];
    if (!d || d.status_semak !== 'PERLU_BAIKI') return;
    if (bilUbah()) { showToast('Simpan perubahan dahulu, kemudian hantar semula', 'error'); return; }
    const nota = prompt('Nota kepada penyemak (boleh dikosongkan):');
    if (nota === null) return;
    showLoading('Menghantar...');
    try {
        await db.collection('semakan_penilaian').doc(d.id).update({ status_semak: 'MENUNGGU_SEMAKAN', nota_guru: nota.trim(),
            tarikh_hantar_semula: getTimestamp(), updatedAt: getTimestamp() });
        d.status_semak = 'MENUNGGU_SEMAKAN';
        showToast('Dihantar semula kepada penyemak', 'success');
    } catch (e) { showToast('Tidak dapat dihantar: ' + e.message, 'error'); }
    hideLoading(); lukis();
}

// ── Paparan ──────────────────────────────────────────────────────────────────
function statusKem(x) {
    const n = bil(x), jum = S.murid.length;
    if (!n) return ['', S.rek[S.pen === 'P1' ? 'P2' : 'P1'][x.key] ? (S.pen === 'P1' ? 'P2 ada' : 'P1 ada') : 'Belum'];
    return n === jum ? ['siap', tkh(tarikhBagi(x))] : ['separa', n + '/' + jum];
}
const siapTopik = t => t.s.filter(x => S.murid.length && bil(x) === S.murid.length).length;

function kepala() {
    const n = bilUbah(), tel = telefon.matches;
    return `<header class="buku-atas tepi">
      <div><a class="balik" href="index.html"><span aria-hidden="true">←</span>Kelas saya</a><h1>${esc(namaKelas(K.tahun, K.kelas))}, ${esc(namaSubjek(K.subjek))}</h1></div>
      <div>${suis([['P1', 'Penilaian 1'], ['P2', 'Penilaian 2']], S.pen, 'pen')}
      ${tel ? suis([['kemahiran', 'Ikut kemahiran'], ['murid', 'Ikut murid'], ['senarai', 'Semua topik']], S.senarai ? 'senarai' : S.mod, 'mod') : `
        <button class="btn gelap" data-a="undo" ${S.hist.length ? '' : 'disabled'}>Buat asal</button>
        <button class="btn ${n ? 'emas' : 'gelap'}" data-a="simpan" ${n && !S.simpan ? '' : 'disabled'}>${teksSimpan(n)}</button>`}</div>
    </header>`;
}
const teksSimpan = n => S.simpan ? 'Menyimpan...' : n ? 'Simpan ' + n + ' kemahiran' : 'Semua sudah disimpan';
const suis = (item, on, a) => `<div class="suis">${item.map(([v, l]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;

function notis() {
    const d = S.semak[S.pen], st = d && d.status_semak, p = S.pen === 'P1' ? 'Penilaian 1' : 'Penilaian 2';
    let h = '';
    if (st === 'DISEMAK') h = `<div class="nota"><div><b>Dikunci.</b> ${p} sudah disahkan oleh ${esc(d.disemak_oleh || 'penyemak')}. Anda boleh lihat sahaja.</div>${Object.keys(S.ubah).some(k => k.startsWith(S.pen)) ? '<button class="btn" data-a="buang-draf">Buang perubahan yang tidak disimpan</button>' : ''}</div>`;
    if (st === 'PERLU_BAIKI') h = `<div class="nota baiki"><div><b>Penyemak minta ${p} dibaiki.</b> ${esc(d.catatan_semak || '')}</div><button class="btn awas" data-a="hantar">Hantar semula</button></div>`;
    if (st === 'MENUNGGU_SEMAKAN') h = `<div class="nota"><div>${p} sudah dihantar semula dan sedang menunggu penyemak.</div></div>`;
    return h ? `<div class="tepi" style="padding-top:12px">${h}</div>` : '';
}
const barisGuru = () => telefon.matches && S.guru ? '' :
    `<div class="guru tepi ${S.guru ? '' : 'perlu'}"><label for="nama-guru">Nama guru<input id="nama-guru" data-i="guru" value="${esc(S.guru)}" autocomplete="name" placeholder="Taip sekali sahaja"></label></div>`;

function lukis() {
    const el = $('buku'), fokus = document.activeElement && document.activeElement.id;
    const j0 = el.querySelector('.jadual'), t0 = el.querySelector('.topik');
    const x0 = j0 ? j0.scrollLeft : 0, y0 = j0 ? j0.scrollTop : 0, x1 = t0 ? t0.scrollLeft : 0;
    if (!S.topik.length || !S.murid.length) {
        el.innerHTML = kepala() + `<div class="kosong-hal"><h2>${S.topik.length ? 'Tiada murid aktif dalam kelas ini' : 'Tiada topik didaftarkan untuk subjek ini'}</h2>
          <a class="btn utama" href="${S.topik.length ? 'pengurusan-murid.html' : 'daftar-topik.html'}">${S.topik.length ? 'Urus senarai murid' : 'Daftar topik'}</a></div>`;
        return;
    }
    el.innerHTML = kepala() + barisGuru() + notis() + (telefon.matches ? telefonHTML() : gridHTML());
    const j = el.querySelector('.jadual'), t = el.querySelector('.topik');
    if (j) { j.scrollLeft = x0; j.scrollTop = y0; } if (t) t.scrollLeft = x1;
    const pn = el.querySelector('.panel'), tp = el.querySelector('.topik [aria-pressed=true]');
    if (pn) document.documentElement.style.setProperty('--panel', pn.offsetHeight + 'px');
    if (tp && !t0) t.scrollLeft = tp.offsetLeft - t.offsetLeft - 32;
    const f = S.papan && S.sel.j === 'cell' ? 'c-' + S.sel.s + '-' + S.sel.p : fokus;
    if (f && $(f)) $(f).focus({ preventScroll: !S.papan });
}

function medanTarikh(x) {
    const [mula, akhir] = julatTempoh(S.pen, S.sesi), hariIni = tarikhTempatan(new Date());
    return `<label for="f-tarikh">Tarikh<input id="f-tarikh" type="date" data-i="tarikh" min="${mula}" max="${akhir < hariIni ? akhir : hariIni}" value="${tarikhBagi(x)}" ${dikunci() ? 'disabled' : ''}></label>`;
}
function medanAktiviti(x) {
    const r = rekodBagi(x), u = ubahBagi(x), akt = u && u.aktiviti !== undefined ? u.aktiviti : (r && r.aktiviti_kelas) || '';
    return `<label for="f-akt">Aktiviti kelas<input id="f-akt" data-i="aktiviti" value="${esc(akt)}" placeholder="Pilihan" ${dikunci() ? 'disabled' : ''}></label>`;
}

function gridHTML() {
    const T = S.topik[S.t], { j, s: ss, p: pp } = S.sel, x = T.s[ss] || T.s[0], r = rekodBagi(x), u = ubahBagi(x), kunci = dikunci();
    const kump = [];
    T.s.forEach((k, i) => { let g = kump[kump.length - 1]; if (!g || g.nama !== k.kump) kump.push(g = { nama: k.kump, s: [] }); g.s.push([k, i]); });
    const m = S.murid[pp]; let tajuk, huraian, kosong = 0;
    if (j === 'cell') { tajuk = hurufBesarAwal(m.nama); huraian = x.kod + ' ' + x.teks; }
    else if (j === 'col') { kosong = S.murid.length - bil(x); tajuk = x.kod + ', seluruh kelas';
        huraian = x.teks + '. ' + (kosong ? 'TP yang dipilih mengisi ' + kosong + ' murid yang masih kosong sahaja.' : 'Semua murid sudah diisi. Tekan satu kotak untuk ubah.'); }
    else { kosong = T.s.filter(k => !nilai(k, m.noKp)).length; tajuk = hurufBesarAwal(m.nama) + ', semua kemahiran';
        huraian = kosong ? 'TP yang dipilih mengisi ' + kosong + ' kemahiran yang masih kosong dalam topik ini sahaja.' : 'Semua kemahiran dalam topik ini sudah diisi.'; }
    const kini = j === 'cell' ? nilai(x, m.noKp) : 0;
    const cat = j === 'cell' ? (u && m.noKp in u.cat ? u.cat[m.noKp] : (dalamRekod(x, m.noKp) || {}).catatan || '') : '';
    return `<nav class="topik tepi" aria-label="Topik">${S.topik.map((t, i) => { const n = siapTopik(t);
        return `<button data-a="topik" data-v="${i}" aria-pressed="${i === S.t}"><b dir="auto">${esc(t.nama)}</b><span><i class="bar"><i style="width:${n / t.s.length * 100}%"></i></i>${n}/${t.s.length}</span></button>`; }).join('')}</nav>
    <div class="jadual tepi"><div>
      <div class="brs tajuk"><div class="nama sudut"><span>${S.murid.length} murid</span><span>Purata TP</span></div>
      ${kump.map(g => `<div class="kump"><p style="width:${g.s.length * 100}px" title="${esc(g.nama)}">${esc(g.nama)}</p><div>${g.s.map(([k, i]) => { const [c, st] = statusKem(k);
        return `<button class="kem ${ss === i && j !== 'row' ? 'on' : ''}" data-a="col" data-s="${i}" title="${esc(k.teks)}" aria-label="${esc(k.kod + ' ' + k.teks)}. Pilih seluruh kelas"><b>${esc(k.kod)}</b><span dir="auto">${esc(k.teks)}</span><small class="${c}">${st}</small></button>`; }).join('')}</div></div>`).join('')}</div>
      ${S.murid.map((mm, p) => `<div class="brs"><button class="nama ${pp === p && j !== 'col' ? 'on' : ''}" data-a="row" data-p="${p}"><span>${esc(hurufBesarAwal(mm.nama))}</span><b>${purata(mm.noKp)}</b></button>${T.s.map((k, i) => {
        const v = nilai(k, mm.noKp), on = j === 'cell' ? ss === i && pp === p : !v && (j === 'col' ? ss === i : pp === p);
        return `<button class="sel tp${v} ${on ? 'on' : ''}" id="c-${i}-${p}" data-a="cell" data-s="${i}" data-p="${p}" aria-label="${esc(hurufBesarAwal(mm.nama) + ', ' + k.kod + ', ' + (v ? 'TP ' + v : 'belum diisi'))}">${v || ''}</button>`; }).join('')}</div>`).join('')}
    </div></div>
    <section class="panel tepi" aria-label="Isi TP">
      <div class="apa"><h2>${esc(tajuk)}</h2><p dir="auto">${esc(huraian)}</p>${r && j !== 'row' ? `<a href="rekod.html?id=${esc(r.id)}">Buka rekod ini untuk PDF atau padam</a>` : ''}</div>
      <div class="palet">${[1, 2, 3, 4, 5, 6].map(n => `<button class="pal tp${n} ${kini === n ? 'on' : ''}" data-a="tp" data-v="${n}" ${kunci ? 'disabled' : ''}><b>${n}</b><span>${NAMA_TP[n]}</span></button>`).join('')}
        ${j === 'cell' ? `<button class="pal kosong" data-a="tp" data-v="0" ${kunci || !kini ? 'disabled' : ''}>Kosongkan</button>` : ''}</div>
      ${j === 'row' ? '' : `<div class="medan">${medanTarikh(x)}
        ${j === 'cell' ? `<label for="f-cat">Catatan murid<input id="f-cat" data-i="cat" value="${esc(cat)}" placeholder="Pilihan" ${kunci ? 'disabled' : ''}></label>`
        : medanAktiviti(x)}</div>`}
    </section>`;
}

function telefonHTML() {
    const T = S.topik[S.t], kunci = dikunci(), n = bilUbah();
    const kaki = `<footer class="tel-kaki tepi"><button class="btn" data-a="undo" ${S.hist.length ? '' : 'disabled'}>Buat asal</button><button class="btn utama" data-a="simpan" ${n && !S.simpan ? '' : 'disabled'}>${teksSimpan(n)}</button></footer>`;
    if (S.senarai) return `<div class="tepi">${S.topik.map((t, i) => `<details ${i === S.t ? 'open' : ''}><summary><b dir="auto">${esc(t.nama)}</b><span>${siapTopik(t)}/${t.s.length}</span></summary>${t.s.map((x, s) => { const [c, st] = statusKem(x);
        return `<button class="snr ${i === S.t && s === S.sel.s ? 'on' : ''}" data-a="lompat" data-v="${i}" data-s="${s}"><b>${esc(x.kod)}</b><span dir="auto">${esc(x.teks)}</span><small class="${c}">${st}</small></button>`; }).join('')}</details>`).join('')}</div>` + kaki;
    const km = S.mod === 'kemahiran', { s, p } = S.sel, x = T.s[s], m = S.murid[p];
    const baris = km ? S.murid.map((mm, i) => [hurufBesarAwal(mm.nama), nilai(x, mm.noKp), s, i]) : T.s.map((k, i) => [k.kod + ' ' + k.teks, nilai(k, m.noKp), i, p]);
    const kosong = baris.filter(b => !b[1]).length;
    return `<div class="tel"><div class="tel-kad tepi"><div class="tel-tajuk"><div><h2 dir="auto">${km ? esc(x.kump || x.kod) : esc(hurufBesarAwal(m.nama))}</h2><p dir="auto">${km ? esc(x.kod + ' ' + x.teks) : esc(T.nama) + ', ' + (baris.length - kosong) + '/' + baris.length + ' diisi'}</p></div>
        <button class="arah" data-a="arah" data-v="-1" aria-label="${km ? 'Kemahiran' : 'Murid'} sebelum">‹</button><button class="arah" data-a="arah" data-v="1" aria-label="${km ? 'Kemahiran' : 'Murid'} seterusnya">›</button></div>
      ${kosong && !kunci ? `<b>Isi ${kosong} ${km ? 'murid' : 'kemahiran'} yang kosong dengan TP</b><div class="enam">${[1, 2, 3, 4, 5, 6].map(v => `<button class="tp${v}" data-a="pukal" data-v="${v}" aria-label="Isi semua yang kosong dengan TP ${v}">${v}</button>`).join('')}</div>` : ''}</div>
      ${km ? `<div class="tel-medan tepi">${medanTarikh(x)}${medanAktiviti(x)}</div>` : ''}
      <div class="tepi">${baris.map(([nama, v, si, pi]) => `<div class="tel-brs"><b dir="auto">${esc(nama)}</b><div class="enam">${[1, 2, 3, 4, 5, 6].map(z => `<button class="${v === z ? 'tp' + z : ''}" data-a="satu" data-s="${si}" data-p="${pi}" data-v="${z}" aria-pressed="${v === z}" aria-label="${esc(nama)}, TP ${z}" ${kunci ? 'disabled' : ''}>${z}</button>`).join('')}</div></div>`).join('')}</div></div>` + kaki;
}

// ── Kawalan ──────────────────────────────────────────────────────────────────
const pusing = (i, d, n) => (i + d + n) % n;
document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    const a = b.dataset.a, v = b.dataset.v, s = +b.dataset.s, p = +b.dataset.p, T = S.topik[S.t];
    S.papan = false;
    if (a === 'tp') return tetapTP(+v);
    if (a === 'simpan') return simpan();
    if (a === 'hantar') return hantarSemula();
    if (a === 'undo') { if (S.hist.length) { S.ubah = JSON.parse(S.hist.pop()); simpanDraf(); } }
    if (a === 'buang-draf') { Object.keys(S.ubah).forEach(k => { if (k.startsWith(S.pen)) delete S.ubah[k]; }); S.hist = []; simpanDraf(); }
    if (a === 'pen') { S.pen = v; }
    if (a === 'mod') { S.senarai = v === 'senarai'; if (!S.senarai) S.mod = v; scrollTo(0, 0); }
    if (a === 'topik') { S.t = +v; S.sel = { j: 'cell', s: 0, p: 0 }; const j = document.querySelector('.jadual'); if (j) j.scrollLeft = 0; }
    if (a === 'lompat') { S.t = +v; S.sel = { j: 'cell', s, p: 0 }; S.senarai = false; S.mod = 'kemahiran'; scrollTo(0, 0); }
    if (a === 'cell') S.sel = { j: 'cell', s, p };
    if (a === 'col') S.sel = { j: 'col', s, p: 0 };
    if (a === 'row') S.sel = { j: 'row', s: 0, p };
    if (a === 'arah') { const d = +v; if (S.mod === 'murid') S.sel.p = pusing(S.sel.p, d, S.murid.length);
        else { let n = S.sel.s + d; if (n < 0) { S.t = pusing(S.t, -1, S.topik.length); n = S.topik[S.t].s.length - 1; }
            else if (n >= T.s.length) { S.t = pusing(S.t, 1, S.topik.length); n = 0; } S.sel.s = n; } scrollTo(0, 0); }
    if ((a === 'pukal' || a === 'satu') && !dikunci() && !S.simpan) {
        rekodUndo();
        if (a === 'satu') { const x = T.s[s], kp = S.murid[p].noKp; letakTP(x, kp, nilai(x, kp) === +v ? 0 : +v); }
        else if (S.mod === 'murid') { const kp = S.murid[S.sel.p].noKp; T.s.forEach(x => { if (!nilai(x, kp)) letakTP(x, kp, +v); }); }
        else { const x = T.s[S.sel.s]; S.murid.forEach(m => { if (!nilai(x, m.noKp)) letakTP(x, m.noKp, +v); }); }
        simpanDraf();
    }
    lukis();
});

document.addEventListener('change', e => {
    const i = e.target.dataset && e.target.dataset.i; if (!i) return;
    const v = e.target.value.trim();
    if (i === 'guru') { S.guru = v.toUpperCase(); simpanNamaGuru(S.guru); }
    else {
        if (dikunci() || S.simpan) return;
        const x = S.topik[S.t].s[S.sel.s], r = rekodBagi(x);
        if (i === 'tarikh' && (!v || e.target.validity.rangeUnderflow || e.target.validity.rangeOverflow)) { showToast('Tarikh mesti dalam ' + (S.pen === 'P1' ? 'Januari hingga Mei' : 'Jun hingga Oktober') + ' dan bukan masa depan', 'error'); lukis(); return; }
        rekodUndo(); const u = sentuh(x);
        if (i === 'tarikh') { if (r && r.tarikh_string === v) delete u.tarikh; else u.tarikh = v; }
        if (i === 'aktiviti') { if (((r && r.aktiviti_kelas) || '') === v) delete u.aktiviti; else u.aktiviti = v; }
        if (i === 'cat') { const kp = S.murid[S.sel.p].noKp; if (((dalamRekod(x, kp) || {}).catatan || '') === v) delete u.cat[kp]; else u.cat[kp] = v; }
        kemas(x); simpanDraf();
    }
    // Tangguh: klik yang mencetuskan blur mesti sampai ke butangnya dahulu
    setTimeout(lukis, 0);
});

document.addEventListener('keydown', e => {
    if (!e.target.classList || !e.target.classList.contains('sel') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-6]$/.test(e.key)) { e.preventDefault(); S.papan = true; tetapTP(+e.key); return; }
    const d = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }[e.key]; if (!d) return;
    e.preventDefault(); S.papan = true;
    S.sel = { j: 'cell', s: Math.max(0, Math.min(S.topik[S.t].s.length - 1, S.sel.s + d[0])), p: Math.max(0, Math.min(S.murid.length - 1, S.sel.p + d[1])) };
    lukis(); nampakPilihan();
});
telefon.addEventListener('change', () => { if (S.sesi) { if (telefon.matches && S.sel.j !== 'cell') S.sel = { j: 'cell', s: S.sel.s, p: S.sel.p }; lukis(); } });
addEventListener('pagehide', () => { if (S.topik.length && S.murid.length) simpanKemajuan(); });

pbdSesiLog.then(muat);
})();
