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
//   - Mulai 2027 hanya guru yang mendaftar kelas ini boleh mengisi (S.hak); yang lain lihat sahaja.
// ============================================================================
(function () {
const $ = id => document.getElementById(id);
const BLN = ['Jan','Feb','Mac','Apr','Mei','Jun','Jul','Ogos','Sep','Okt','Nov','Dis'];
const tkh = d => d ? (+d.slice(8)) + ' ' + BLN[+d.slice(5, 7) - 1] : '';
const telefon = matchMedia('(max-width: 760px)');

const q = new URLSearchParams(location.search);
const K = { tahun: q.get('tahun') || '', kelas: q.get('kelas') || '', subjek: q.get('subjek') || '' };
const S = {
    sesi: '', pen: q.get('pen'), t: 0, sel: { j: 'cell', s: 0, p: 0 }, mod: 'kemahiran', senarai: telefon.matches,
    topik: [], murid: [], rek: { P1: {}, P2: {} }, semak: { P1: null, P2: null },
    hak: { boleh: true, oleh: [] }, namaDahulu: {}, ubah: {}, hist: [], guru: namaGuruTersimpan(), idSubjek: '', simpan: false, papan: false,
    papar: bacaStor('pbd_paparan', 'jadual'), salin: false, sk: skalaTP('', K.tahun)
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
    // Pendidikan Jasmani KP2027: P1.1.1 (psikomotor), K1.1.1 (kognitif), A1.1.1 (afektif)
    const kod = (isi.match(/^(?:[PKA](?=\d+\.\d))?\d+(?:\.\d+)*/) || [''])[0];
    isi = isi.slice(kod.length).replace(/^[.:\s]+/, '');
    const rom = (isi.match(/\(([IVX]+)\)/) || [])[1];
    const arab = /[\u0600-\u06FF]/.test(isi);
    // Teks yang sudah ada huruf kecil dipaparkan seperti ditulis (ayat rasmi KP2027)
    const ayat = s => arab || /[a-z]/.test(s) ? s : s.toLowerCase().replace(/[a-z]/, c => c.toUpperCase()).replace(/\brm(?=\s?\d)/gi, 'RM');
    const g2 = kod.split('.').slice(0, 2).join('.');
    const kumpNama = kump.replace(/^\d+(?:\.\d+)*\.?\s*/, '');
    return { kod: kod + (rom ? ' ' + rom.toLowerCase() : ''), teks: ayat(isi) || bersih,
             kump: kumpNama ? (g2 ? g2 + ' ' : '') + ayat(kumpNama) : (kod.split('.').length > 2 ? g2 : '') };
}
// "NOMBOR DAN OPERASI / 1.0 NOMBOR BULAT DAN OPERASI ASAS" → "1.0 Nombor bulat dan operasi asas"
function namaTopik(s) {
    const n = s.replace(/\s+/g, ' ').trim().split(/\s\/\s*(?=\d)/).pop();
    return /[\u0600-\u06FFa-z]/.test(n) ? n : n.toLowerCase().replace(/^([^a-z]*)([a-z])/, (m, a, c) => a + c.toUpperCase());
}
const kunciRek = (topik, sub) => topik + '|' + sub;
const kunciUbah = (pen, x) => pen + '|' + x.key;

function susunRekod(docs) {
    S.rek = { P1: {}, P2: {} };
    docs.forEach(r => {
        const p = tempohTarikh(r.tarikh_string);
        if (!p) return;
        const asal = kunciRek(r.topik || '', r.sub_topik || ''), k = S.namaDahulu[asal] || asal, lama = S.rek[p][k];
        // Beberapa rekod untuk kemahiran yang sama: guna yang terkini
        if (!lama || (r.tarikh_string || '') > (lama.tarikh_string || '')) S.rek[p][k] = r;
    });
}

async function muat() {
    if (!K.tahun || !K.kelas || !K.subjek) { location.replace('index.html'); return; }
    showLoading('Memuatkan buku rekod...');
    try {
        if (await pbdSesiLog) S.guru = namaGuruTersimpan();   // nama akaun ditetapkan semasa log masuk selesai
        S.sesi = await dapatkanTahunSemasa();
        S.sk = skalaTP(S.sesi, K.tahun); $('buku').dataset.maks = S.sk.maks;
        const [sTopik, sMurid, sRekod, sSubjek, semak, hak] = await Promise.all([
            pbdTopik(K.subjek, K.tahun, S.sesi),
            firestoreRetry(() => db.collection('murid').where('tahun', '==', K.tahun).where('kelas', '==', K.kelas).where('status', '==', 'AKTIF').get()),
            firestoreRetry(() => db.collection('rekod_pbd').where('kelas', '==', fullKelas).where('subjek', '==', K.subjek).where('tahun_rekod', '==', S.sesi).get()),
            pbdSubjek(),
            statusSemakan(fullKelas, K.subjek, S.sesi),
            semakHak().catch(e => { console.warn('Daftar kelas:', e.message); return S.hak; })   // luar talian: simpan() menyemak semula
        ]);
        const sj = sSubjek.find(s => s.subjek === K.subjek) || {};
        S.idSubjek = sj.id_subjek || '';
        S.semak = semak; S.hak = hak;

        const induk = [], sub = [];
        sTopik.forEach(x => { if (x.aktif !== false) (x.is_subtopik ? sub : induk).push(x); });
        const urut = (a, b) => (a.urutan || 0) - (b.urutan || 0);
        induk.sort(urut); sub.sort(urut);
        const ada = new Set(induk.map(t => t.id));
        const bina = (t, senarai) => ({ id: t.id, kod: t.topik || '', main: t.topik_pembelajaran || '',
            nama: namaTopik(t.topik_pembelajaran || t.topik || ''),
            s: senarai.map(x => { const kodT = t.id ? (t.topik || '') : (x.topik || '');
                return { ...pecahKemahiran(x.topik_pembelajaran), ...(x.kumpulan ? { kump: x.kumpulan } : {}), sub: x.topik_pembelajaran || '', topik: kodT,
                         key: kunciRek(kodT, x.topik_pembelajaran || ''), dahulu: (x.nama_dahulu || []).map(n => kunciRek(kodT, n)) }; }) });
        S.topik = induk.map(t => bina(t, sub.filter(x => x.parent_topik_id === t.id))).filter(t => t.s.length);
        const yatim = sub.filter(x => !ada.has(x.parent_topik_id));
        if (yatim.length) S.topik.push(bina({ id: '', topik: '', topik_pembelajaran: 'Lain-lain' }, yatim));

        // Nama kemahiran boleh dibetulkan (daftar-topik.js). Draf dan rekod yang masih memakai
        // nama terdahulu mesti dipadankan, jika tidak TP guru hilang senyap.
        const kini = new Set(S.topik.flatMap(t => t.s.map(x => x.key))); S.namaDahulu = {};
        S.topik.forEach(t => t.s.forEach(x => x.dahulu.forEach(d => { if (!kini.has(d)) S.namaDahulu[d] = x.key; })));

        S.murid = [];
        sMurid.forEach(d => { const m = d.data(); S.murid.push({ noKp: m.noKp || d.id, nama: m.namaMurid || '', agama: m.agama || 'ISLAM' }); });
        if (sj.murid_terlibat === 'ISLAM' || sj.murid_terlibat === 'BUKAN_ISLAM') S.murid = S.murid.filter(m => m.agama === sj.murid_terlibat);
        S.murid.sort((a, b) => a.nama.localeCompare(b.nama));

        const docs = []; sRekod.forEach(d => docs.push({ id: d.id, ...d.data() }));
        susunRekod(docs);
        if (S.pen !== 'P1' && S.pen !== 'P2') S.pen = new Date().getMonth() < 5 ? 'P1' : 'P2';

        kunciDraf = 'pbd_draf_' + S.sesi + '_' + fullKelas + '_' + K.subjek;
        S.ubah = bacaStor(kunciDraf, {});
        Object.keys(S.ubah).forEach(k => { const b = S.namaDahulu[k.slice(3)]; if (!b) return;
            const kb = k.slice(0, 3) + b; if (!S.ubah[kb]) S.ubah[kb] = S.ubah[k]; delete S.ubah[k]; });
        buangDrafLapuk();
        if (bilUbah()) showToast('Draf yang belum disimpan telah dipulihkan', 'info');
        mulaSesiKelas(S.sesi); if (S.hak.boleh) tambahKelasSaya(K);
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
    Object.keys(S.ubah).forEach(k => { if (!sah.has(k)) { delete S.ubah[k]; return; }
        const u = S.ubah[k]; Object.keys(u.tp).forEach(kp => { if (u.tp[kp] > S.sk.maks) delete u.tp[kp]; });   // skala bertukar selepas draf dibuat
        if (!Object.keys(u.tp).length && !Object.keys(u.cat).length && u.tarikh === undefined && u.aktiviti === undefined) delete S.ubah[k]; });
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
const semakHak = () => daftarHak(S.sesi, fullKelas, K.subjek, S.guru);
const dikunci = () => !S.hak.boleh || !!(S.semak[S.pen] && S.semak[S.pen].status_semak === 'DISEMAK');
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
function letakCat(x, kp, v) {
    const u = sentuh(x), asal = (dalamRekod(x, kp) || {}).catatan || '';
    if (v === asal) delete u.cat[kp]; else u.cat[kp] = v;
    kemas(x);
}
const catatanBagi = (x, kp) => { const u = ubahBagi(x); return u && kp in u.cat ? u.cat[kp] : (dalamRekod(x, kp) || {}).catatan || ''; };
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
    else T.s.forEach(x => { if (!nilai(x, S.murid[p].noKp)) kerja.push([x, S.murid[p].noKp]); });
    const kosongAsal = j === 'cell' && !nilai(T.s[s], S.murid[p].noKp);
    if (kerja.length) { rekodUndo(); kerja.forEach(([x, kp]) => letakTP(x, kp, v)); simpanDraf(); }
    // Mengisi: terus ke murid seterusnya. Membetulkan: kekal di tempat yang sama.
    if (kosongAsal && v && p < S.murid.length - 1) S.sel = { j, s, p: p + 1 };
    lukis(); nampakPilihan();
}

/* Kemahiran seterusnya yang belum lengkap, melangkaui topik jika perlu. */
function kemSeterusnya() {
    const semua = []; S.topik.forEach((t, i) => t.s.forEach((x, k) => semua.push([i, k, x])));
    const kini = semua.findIndex(([i, k]) => i === S.t && k === S.sel.s);
    return semua.slice(kini + 1).concat(semua.slice(0, kini)).find(([, , x]) => bil(x) < S.murid.length);
}

/* Lukis semula dengan lajur yang dibuka kekal di bawah tetikus: butang 1–6
   muncul di tempat yang sama setiap kali kemahiran bertukar. */
function lukisDiSini(kiri) {
    lukis();
    const j = document.querySelector('.jadual'), k = document.querySelector('.kem.buka'); if (!j || !k) return;
    if (kiri !== undefined) j.scrollLeft += k.getBoundingClientRect().left - kiri;
    const a = k.getBoundingClientRect(), c = j.getBoundingClientRect(), had = document.querySelector('.sudut').getBoundingClientRect().right;
    if (a.right > c.right - 12) j.scrollLeft += a.right - c.right + 12;
    else if (a.left < had) j.scrollLeft -= had - a.left;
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
const barisMurid = (m, i, tp, cat) => ({ bil: i + 1, noKp: m.noKp, namaMurid: m.nama, tp: tp || 0, penguasaan: penguasaanTP(tp || 0, S.sk.lulus), catatan: cat || '' });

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
            const r = d.data(), lulus = skalaRekod(r).lulus, ada = new Set((r.murid || []).map(m => m.noKp));
            let murid = (r.murid || []).map(m => {
                const o = { ...m };
                if (m.noKp in u.tp) { o.tp = u.tp[m.noKp]; o.penguasaan = penguasaanTP(o.tp, lulus); }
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
            if (r.sub_topik !== x.sub) { tulis.sub_topik = x.sub; tulis.kelas_subjek_topik_subtopik = komposit; }   // nama terdahulu
            tx.update(ref, tulis);
            return { id: ref.id, ...r, ...tulis };
        }
        const tarikh = u.tarikh || tarikhLalai(pen, S.sesi);
        const rekod = {
            id_rekod: idRekod, tahun: K.tahun, kelas: fullKelas, subjek: K.subjek, id_subjek: S.idSubjek,
            topik: kod, topik_pembelajaran_main: t.id ? t.main : '', sub_topik: x.sub, nama_guru: S.guru,
            tarikh: firebase.firestore.Timestamp.fromDate(new Date(tarikh + 'T00:00:00')), tarikh_string: tarikh,
            aktiviti_kelas: u.aktiviti || '', tp_maks: S.sk.maks, tp_lulus: S.sk.lulus,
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
        [S.semak, S.hak] = await Promise.all([statusSemakan(fullKelas, K.subjek, S.sesi), semakHak()]);
        if (!S.hak.boleh) { S.simpan = false; hideLoading(); showToast(daftarMesej(S.hak), 'error'); lukis(); return; }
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
    if (siap) { tulisStor('pbd_tahu_buku', 1); showToast(siap + ' kemahiran disimpan', 'success'); }
    if (tanpaTP.length) showToast('Isi TP dahulu untuk ' + tanpaTP.slice(0, 4).join(', '), 'error');
    if (gagal.length) showToast('Tidak dapat disimpan: ' + gagal[0] + '. Draf masih ada, cuba lagi.', 'error');
    simpanKemajuan(); lukis();
    if (siap) rkTunda(fullKelas, K.subjek, S.sesi);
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

/* Kelas ini belum ada guru (atau belum cukup guru): daftarkan guru ini terus dari sini. */
async function ambilKelas() {
    if (!S.guru) { showToast('Isi nama guru dahulu', 'error'); const g = $('nama-guru'); if (g) g.focus(); return; }
    showLoading('Mendaftar kelas...');
    try {
        S.hak = await semakHak();
        if (!S.hak.boleh) { await daftarTambah(S.sesi, S.hak.saya, { ...K }); S.hak = await semakHak(); }
        if (S.hak.boleh) { tambahKelasSaya(K); showToast('Kelas ini didaftarkan atas nama anda', 'success'); } else showToast(daftarMesej(S.hak), 'error');
    } catch (e) { console.error(e); showToast('Tidak dapat didaftarkan: ' + e.message, 'error'); }
    hideLoading(); lukis();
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
    const n = bilUbah(), tel = telefon.matches, mudah = S.papar === 'mudah';
    return `<header class="buku-atas tepi">
      <div><a class="balik" href="index.html"><span aria-hidden="true">←</span>Kelas saya</a><h1>${esc(namaKelas(K.tahun, K.kelas))}, ${esc(namaSubjek(K.subjek))}</h1>${pilihKelas()}</div>
      <div>${suis([['P1', 'Penilaian 1'], ['P2', 'Penilaian 2']], S.pen, 'pen')}
      ${tel && !mudah ? '' : suis([['jadual', 'Semua kemahiran'], ['mudah', 'Satu kemahiran']], mudah ? 'mudah' : 'jadual', 'papar')}
      ${mudah ? '' : tel ? suis([['senarai', 'Semua'], ['kemahiran', 'Ikut kemahiran'], ['murid', 'Ikut murid']], S.senarai ? 'senarai' : S.mod, 'mod') : `
        <button class="btn gelap" data-a="undo" ${S.hist.length ? '' : 'disabled'}>Buat asal</button>
        <button class="btn ${n ? 'emas' : 'gelap'}" data-a="simpan" ${n && !S.simpan ? '' : 'disabled'}>${teksSimpan(n)}</button>`}</div>
    </header>`;
}
const pilihKelas = () => `<select class="tukar" data-i="kelas" aria-label="Tukar kelas atau subjek"><option value="">Tukar kelas</option>${bacaStor('pbd_kelas_saya', []).filter(k => !samaKelas(k, K)).map(k => `<option value="${esc(pautanBuku(k))}">${esc(namaKelas(k.tahun, k.kelas) + ', ' + namaSubjek(k.subjek))}</option>`).join('')}<option value="index.html#tambah">Kelas atau subjek lain</option></select>`;
const teksSimpan = n => S.simpan ? 'Menyimpan...' : n ? 'Simpan ' + n + ' kemahiran' : 'Semua sudah disimpan';
const suis = (item, on, a) => `<div class="suis">${item.map(([v, l]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;

function notis() {
    const d = S.semak[S.pen], st = d && d.status_semak, p = S.pen === 'P1' ? 'Penilaian 1' : 'Penilaian 2';
    let h = '';
    if (!S.hak.boleh) {
        const o = S.hak.oleh.map(hurufBesarAwal).join(' dan ');
        return `<div class="tepi" style="padding-top:12px"><div class="nota baiki"><div><b>${o ? 'Lihat sahaja. Kelas ini diisi oleh ' + esc(o) + '.' : 'Kelas ini belum ada guru.'}</b> ${o && S.hak.penuh ? 'Jika guru sudah bertukar, minta pentadbir lepaskan kelas ini.' : 'Daftar dahulu jika anda yang mengajarnya.'}</div>${S.hak.penuh ? '' : '<button class="btn awas" data-a="ambil">Saya mengajar kelas ini</button>'}</div></div>`;
    }
    if (st === 'DISEMAK') h = `<div class="nota"><div><b>Dikunci.</b> ${p} sudah disahkan oleh ${esc(d.disemak_oleh || 'penyemak')}. Anda boleh lihat sahaja.</div>${Object.keys(S.ubah).some(k => k.startsWith(S.pen)) ? '<button class="btn" data-a="buang-draf">Buang perubahan yang tidak disimpan</button>' : ''}</div>`;
    if (st === 'PERLU_BAIKI') h = `<div class="nota baiki"><div><b>Penyemak minta ${p} dibaiki.</b> ${esc(d.catatan_semak || '')}</div><button class="btn awas" data-a="hantar">Hantar semula</button></div>`;
    if (st === 'MENUNGGU_SEMAKAN') h = `<div class="nota"><div>${p} sudah dihantar semula dan sedang menunggu penyemak.</div></div>`;
    /* Kali pertama sahaja: satu ayat, tepat di tempat guru perlu menekan. */
    if (S.papar !== 'mudah' && !bacaStor('pbd_tahu_buku', 0) && st !== 'DISEMAK') h += `<div class="nota"><div><b>${telefon.matches ? 'Tekan kemahiran yang diajar.' : 'Tekan TP di sebelah nama murid.'}</b> ${telefon.matches ? 'Kemudian pilih TP di bawah nama murid dan tekan Simpan.' : 'Ramai murid sama TP? Tekan nombor berwarna di atas untuk isi semua yang kosong, kemudian ubah yang berbeza sahaja. Tekan Simpan apabila selesai.'}</div><button class="btn" data-a="faham">Faham</button></div>`;
    return h ? `<div class="tepi" style="padding-top:12px">${h}</div>` : '';
}
const barisGuru = () => S.guru ? '' :
    `<div class="guru tepi ${S.guru ? '' : 'perlu'}"><label for="nama-guru">Nama guru<input id="nama-guru" data-i="guru" value="${esc(S.guru)}" autocomplete="name" placeholder="Taip sekali sahaja"></label></div>`;

function lukis() {
    const el = $('buku'), aktif = document.activeElement, fokus = aktif && aktif.id;
    const tanda = aktif && aktif.tagName === 'TEXTAREA' ? [aktif.selectionStart, aktif.selectionEnd] : null, skrin = scrollY;
    const j0 = el.querySelector('.jadual'), t0 = el.querySelector('.topik');
    const x0 = j0 ? j0.scrollLeft : 0, y0 = j0 ? j0.scrollTop : 0, x1 = t0 ? t0.scrollLeft : 0;
    if (!S.topik.length || !S.murid.length) {
        el.innerHTML = kepala() + `<div class="kosong-hal"><h2>${S.topik.length ? 'Tiada murid aktif dalam kelas ini' : tungguTopik(K.subjek, K.tahun, S.sesi) ? 'Topik ' + esc(namaSubjek(K.subjek)) + ' Tahun ' + DARJAH_NO[K.tahun] + ' (KP2027) belum dimasukkan' : 'Tiada topik didaftarkan untuk subjek ini'}</h2>
          ${!S.topik.length && S.hak.boleh && tungguTopik(K.subjek, K.tahun, S.sesi) ? '<p>Kelas ini sudah didaftarkan atas nama anda. TP boleh diisi sebaik topik KPM dimasukkan.</p>' : ''}
          <a class="btn utama" href="${S.topik.length ? 'pengurusan-murid.html' : 'daftar-topik.html'}">${S.topik.length ? 'Urus senarai murid' : 'Daftar topik'}</a></div>`;
        return;
    }
    el.innerHTML = kepala() + barisGuru() + notis() + (S.papar === 'mudah' ? mudahHTML() : telefon.matches ? telefonHTML() : gridHTML());
    document.documentElement.style.setProperty('--atas', el.querySelector('.buku-atas').offsetHeight + 'px');
    tinggiCatatan(el.querySelectorAll('textarea')); if (scrollY !== skrin) scrollTo(0, skrin);
    const j = el.querySelector('.jadual'), t = el.querySelector('.topik');
    if (j) { j.scrollLeft = x0; j.scrollTop = y0; } if (t) t.scrollLeft = x1;
    const pn = el.querySelector('.panel'), tp = el.querySelector('.topik [aria-pressed=true]');
    if (pn) document.documentElement.style.setProperty('--panel', pn.offsetHeight + 'px');
    if (tp && !t0) t.scrollLeft = tp.offsetLeft - t.offsetLeft - 32;
    const f = S.papan && S.sel.j === 'cell' ? 'c-' + S.sel.s + '-' + S.sel.p : fokus;
    if (f && $(f)) { $(f).focus({ preventScroll: !S.papan }); if (tanda && f === fokus) $(f).setSelectionRange(...tanda); }
}
/* Kotak catatan membesar ikut teks. Baca semua dahulu, kemudian tulis semua. */
function tinggiCatatan(senarai) {
    const L = [...senarai]; L.forEach(t => { t.style.height = 'auto'; });
    L.map(t => t.scrollHeight + 2).forEach((h, i) => { L[i].style.height = h + 'px'; });
}

function medanTarikh(x) {
    const [mula, akhir] = julatTempoh(S.pen, S.sesi), hariIni = tarikhTempatan(new Date());
    return `<label for="f-tarikh">Tarikh<input id="f-tarikh" type="date" data-i="tarikh" min="${mula}" max="${akhir < hariIni ? akhir : hariIni}" value="${tarikhBagi(x)}" ${dikunci() ? 'disabled' : ''}></label>`;
}
function medanAktiviti(x) {
    const r = rekodBagi(x), u = ubahBagi(x), akt = u && u.aktiviti !== undefined ? u.aktiviti : (r && r.aktiviti_kelas) || '';
    return `<label for="f-akt">Aktiviti kelas<input id="f-akt" data-i="aktiviti" value="${esc(akt)}" placeholder="Pilihan" ${dikunci() ? 'disabled' : ''}></label>`;
}

// ── Satu kemahiran: borang berlajur (lalai ialah jadual semua subtopik) ──────
/* Lajur sama seperti borang Cetak rekod: Nama, TP, Penguasaan, Catatan.
   Di atasnya satu pintasan: "Kebanyakan murid dapat TP berapa?" mengisi semua yang
   KOSONG. Penguasaan dikira daripada TP; guru tidak memilihnya. Papan kekunci: nombor
   TP terus ke murid seterusnya, anak panah naik dan turun. Tiada TP dipilih awal. */
const kotakCatatan = (id, x, m, p, kunci) => `<textarea id="${id}" data-i="cat" data-p="${p}" rows="1" dir="auto" aria-label="Catatan ${esc(hurufBesarAwal(m.nama))}" placeholder="Catatan (pilihan)" ${kunci || S.simpan ? 'disabled' : ''}>${esc(catatanBagi(x, m.noKp))}</textarea>`;
const semuaKem = () => S.topik.flatMap((t, i) => t.s.map((x, k) => [i, k, x]));
const kemKini = L => L.findIndex(([i, k]) => i === S.t && k === S.sel.s);
/* Kemahiran terdekat sebelum ini yang sudah ada TP: sumber "Sama seperti". */
function kemSebelum() { const L = semuaKem(), i = kemKini(L); return (L.slice(0, i).reverse().find(([, , x]) => bil(x)) || [])[2]; }
/* Kemahiran lain yang masih kosong sepenuhnya, dalam kumpulan yang sama dahulu. */
function kemSekumpulan(x) {
    const T = S.topik[S.t], kosong = k => k !== x && !bil(k), g = x.kump ? T.s.filter(k => k.kump === x.kump && kosong(k)) : [];
    return g.length ? [x.kump, g] : [T.nama, T.s.filter(kosong)];
}

function mudahHTML() {
    const L = semuaKem(), i = kemKini(L), x = L[i][2], T = S.topik[S.t], n = bil(x), jum = S.murid.length, kunci = dikunci(), mati = kunci || S.simpan ? 'disabled' : '';
    const seb = !n && !kunci && kemSebelum(), r = rekodBagi(x);
    const kira = [0, ...S.sk.nom].map(v => S.murid.filter(m => nilai(x, m.noKp) === v).length), ramai = kira.indexOf(Math.max(...kira.slice(1)), 1);
    const [gNama, gLain] = kemSekumpulan(x), nU = bilUbah() + (S.salin && n ? gLain.length : 0);
    const enam = besar => `<div class="tp-enam ${besar ? 'besar' : ''}">${S.sk.nom.map(v => `<button class="tp${v}" data-a="ramai" data-v="${v}" title="${S.sk.erti[v]}" ${mati}><b>${v}</b><span>${S.sk.nama[v]}</span></button>`).join('')}</div>`;
    const soalan = kunci ? '' : !n ? `<section class="soal"><h2>Kebanyakan murid dapat TP berapa?</h2>
            <p>Tekan satu untuk mengisi semua ${jum} murid, kemudian ubah murid yang berbeza. Atau terus isi seorang demi seorang di bawah.</p>${enam(true)}
            ${seb ? `<div class="soal-lain"><button class="btn" data-a="sama">Sama seperti ${esc(seb.kod)}</button></div>` : ''}</section>`
        : n < jum ? `<section class="soal kecil-soal"><h2>${jum - n} murid belum diisi</h2><p>Isi semuanya sekali gus dengan TP:</p>${enam(false)}</section>`
        : `<section class="soal kecil-soal"><h2>Ada murid yang berbeza?</h2><p>Pilih TP lain di sebelah namanya. Jika tiada, terus tekan Simpan.</p></section>`;
    const jadual = `<table class="isi-jad"><thead><tr><th scope="col">Bil</th><th scope="col">Nama murid</th><th scope="col">TP</th><th scope="col">Penguasaan</th><th scope="col">Catatan</th></tr></thead><tbody>${S.murid.map((m, p) => {
        const v = nilai(x, m.noKp), nm = hurufBesarAwal(m.nama), kuasa = v >= S.sk.lulus;
        return `<tr class="${v && v !== ramai ? 'beza' : ''}"><td>${p + 1}</td><th scope="row">${esc(nm)}</th>
          <td><div class="enam" id="m-${p}" data-i="tp" data-p="${p}" tabindex="0" role="group" aria-label="${esc(nm + ', ' + (v ? 'TP ' + v : 'belum diisi'))}">${S.sk.nom.map(z => `<button class="${v === z ? 'tp' + z : ''}" data-a="kad" data-p="${p}" data-v="${z}" tabindex="-1" title="${S.sk.erti[z]}" aria-pressed="${v === z}" aria-label="${esc(nm)}, TP ${z}" ${mati}>${z}</button>`).join('')}</div></td>
          <td><span class="kuasa ${v ? kuasa ? 'ya' : 'belum' : ''}">${v ? kuasa ? 'Menguasai' : 'Belum menguasai' : 'Belum dinilai'}</span></td>
          <td>${kotakCatatan('cat-' + p, x, m, p, kunci)}</td></tr>`; }).join('')}</tbody></table>`;
    const lagi = `${n && gLain.length && !kunci ? `<label class="salin"><input type="checkbox" data-i="salin" ${S.salin ? 'checked' : ''}><span>Guna TP yang sama untuk <b>${gLain.length} kemahiran lain</b> yang masih kosong dalam ${esc(gNama)}</span></label>` : ''}
        <details class="butir" ${S.butir ? 'open' : ''}><summary>Tarikh ${tkh(tarikhBagi(x))}. Tukar tarikh atau aktiviti kelas</summary><div class="medan">${medanTarikh(x)}${medanAktiviti(x)}</div>
          ${r ? `<a href="rekod.html?id=${esc(r.id)}">Cetak PDF atau padam rekod ini</a>` : ''}</details>`;
    const ringkas = [...S.sk.nom].reverse().filter(v => kira[v]).map(v => `<span><b class="tp${v}">${v}</b>${kira[v]} murid</span>`).join('');
    const lain = kemSeterusnya();
    return `<main class="mudah tepi"><div class="mudah-dlm">
      <section class="kem-pilih"><label for="f-kem">Kemahiran yang diajar</label>
        <div><button class="arah" data-a="geser" data-v="-1" ${i ? '' : 'disabled'} aria-label="Kemahiran sebelum">‹</button><select id="f-kem" data-i="kem">${S.topik.map((t, a) => `<optgroup label="${esc(t.nama)}">${t.s.map((k, b) => `<option value="${a}-${b}" ${a === S.t && b === S.sel.s ? 'selected' : ''}>${bil(k) === jum ? '✓ ' : bil(k) ? '… ' : ''}${esc(k.kod + ' ' + k.teks)}</option>`).join('')}</optgroup>`).join('')}</select><button class="arah" data-a="geser" data-v="1" ${i < L.length - 1 ? '' : 'disabled'} aria-label="Kemahiran seterusnya">›</button></div>
        <h1 dir="auto" class="${(x.kod + x.teks).length < 105 ? 'muat' : ''}">${esc(x.kod)} ${esc(x.teks)}</h1></section>
      ${soalan}${jadual}${lagi}${ertiTP(S.sk)}
    </div></main>
    <footer class="mudah-kaki tepi"><div class="mudah-dlm"><div class="ringkas">${n ? ringkas : `<span>${siapTopik(T)} daripada ${T.s.length} kemahiran siap dalam topik ini</span>`}</div>
      ${S.hist.length ? '<button class="btn" data-a="undo">Buat asal</button>' : ''}
      ${nU ? `<button class="btn utama" data-a="simpan-terus" ${mati}>${S.simpan ? 'Menyimpan...' : nU > 1 ? 'Simpan ' + nU + ' kemahiran' : 'Simpan dan teruskan'}</button>`
        : lain ? `<button class="btn ${n ? 'utama' : ''}" data-a="terus">${n ? 'Kemahiran seterusnya' : 'Langkau kemahiran ini'}</button>` : '<a class="btn utama" href="index.html">Semua siap. Pilih kelas lain</a>'}</div></footer>`;
}
/* Mengisi murid yang KOSONG sahaja: satu TP untuk semua, atau TP masing-masing
   daripada kemahiran sebelum ini. Satu klik = satu "Buat asal". */
function isiKosong(dari, v) {
    if (dikunci() || S.simpan) return;
    const x = S.topik[S.t].s[S.sel.s]; rekodUndo();
    S.murid.forEach(m => { const z = dari ? nilai(dari, m.noKp) : v; if (z && !nilai(x, m.noKp)) letakTP(x, m.noKp, z); });
    simpanDraf(); lukis();
}
function ubahSatu(p, v) {
    if (dikunci() || S.simpan) return;
    const x = S.topik[S.t].s[S.sel.s]; S.sel.p = p;
    if (nilai(x, S.murid[p].noKp) !== v) { rekodUndo(); letakTP(x, S.murid[p].noKp, v); simpanDraf(); }
}
function keKem(t, s) { S.t = t; S.sel = { j: 'cell', s, p: 0 }; S.salin = S.butir = false; lukis(); scrollTo(0, 0); }
/* Simpan, kemudian terus ke kemahiran seterusnya yang belum lengkap. Jika gagal,
   dikunci atau nama guru kosong, simpan() meninggalkan draf dan kita tidak bergerak. */
async function simpanTerus() {
    if (S.simpan || dikunci()) return;
    const x = S.topik[S.t].s[S.sel.s], u = ubahBagi(x);
    if (S.salin && bil(x)) { rekodUndo();
        kemSekumpulan(x)[1].forEach(k => { S.murid.forEach(m => { const v = nilai(x, m.noKp); if (v) letakTP(k, m.noKp, v); }); if (u && u.tarikh) sentuh(k).tarikh = u.tarikh; });
        S.salin = false; simpanDraf(); }
    await simpan();
    const n = !bilUbah() && kemSeterusnya(); if (n) keKem(n[0], n[1]);
}

const LEBAR = 100, LEBAR_ISI = 268;   // px: lajur biasa, lajur yang sedang diisi

/* Lajur kemahiran yang sedang diisi dibuka lebar dan memaparkan butang TP di
   sebelah setiap murid, supaya tetikus hanya bergerak lurus ke bawah. Kemahiran
   lain kekal sebagai kotak supaya seluruh topik masih kelihatan. */
function gridHTML() {
    const T = S.topik[S.t], { j, s: ss, p: pp } = S.sel, x = T.s[ss] || T.s[0], r = rekodBagi(x), u = ubahBagi(x), kunci = dikunci();
    const kump = [], buka = i => j === 'cell' && i === ss, mati = kunci || S.simpan ? 'disabled' : '';
    T.s.forEach((k, i) => { let g = kump[kump.length - 1]; if (!g || g.nama !== k.kump) kump.push(g = { nama: k.kump, s: [] }); g.s.push([k, i]); });
    const m = S.murid[pp], nama = hurufBesarAwal(m.nama), kosong = S.murid.length - bil(x);
    const enam = (f, on) => S.sk.nom.map(z => `<button class="${on === z ? 'tp' + z : ''}" data-v="${z}" ${f(z)} ${mati}>${z}</button>`).join('');
    const tajukBuka = (k, i, c, st) => `<div class="kem on buka"><div class="kem-atas"><b>${esc(k.kod)}</b><small class="${c}">${st}</small></div><span dir="auto" title="${esc(k.teks)}">${esc(k.teks)}</span>
        ${kosong && !kunci ? `<p>${kosong === S.murid.length ? 'Semua murid' : kosong + ' murid yang kosong'}</p><div class="enam warna">${S.sk.nom.map(z => `<button class="tp${z}" data-a="pukal-kem" data-v="${z}" title="${S.sk.erti[z]}" aria-label="Isi ${kosong} murid yang kosong dengan TP ${z}" ${mati}>${z}</button>`).join('')}</div>`
        : '<button class="btn utama" data-a="maju">Kemahiran seterusnya</button>'}</div>`;
    return `<nav class="topik tepi" aria-label="Topik">${S.topik.map((t, i) => { const n = siapTopik(t);
        return `<button data-a="topik" data-v="${i}" aria-pressed="${i === S.t}"><b dir="auto">${esc(t.nama)}</b><span><i class="bar"><i style="width:${n / t.s.length * 100}%"></i></i>${n}/${t.s.length}</span></button>`; }).join('')}</nav>
    <div class="jadual tepi"><div>
      <div class="brs tajuk"><div class="nama sudut"><span>${S.murid.length} murid</span><span>Purata TP</span></div>
      ${kump.map(g => `<div class="kump"><p style="width:${g.s.reduce((n, [, i]) => n + (buka(i) ? LEBAR_ISI : LEBAR), 0)}px" title="${esc(g.nama)}">${esc(g.nama)}</p><div>${g.s.map(([k, i]) => { const [c, st] = statusKem(k);
        return buka(i) ? tajukBuka(k, i, c, st) : `<button class="kem" data-a="col" data-s="${i}" title="${esc(k.teks)}" aria-label="Isi ${esc(k.kod + ' ' + k.teks)}"><b>${esc(k.kod)}</b><span dir="auto">${esc(k.teks)}</span><small class="${c}">${st}</small></button>`; }).join('')}</div></div>`).join('')}</div>
      ${S.murid.map((mm, p) => { const nm = hurufBesarAwal(mm.nama); return `<div class="brs" data-brs="${p}"><button class="nama ${pp === p ? 'on' : ''}" data-a="row" data-p="${p}" title="Isi semua kemahiran ${esc(nm)}"><span>${esc(nm)}</span><b>${purata(mm.noKp)}</b></button>${T.s.map((k, i) => {
        const v = nilai(k, mm.noKp);
        if (buka(i)) return `<div class="sel enam isi ${pp === p ? 'on' : ''}" id="c-${i}-${p}" tabindex="${pp === p ? 0 : -1}" role="group" aria-label="${esc(nm + ', ' + (v ? 'TP ' + v : 'belum diisi'))}">${enam(z => `data-a="isi" data-p="${p}" tabindex="-1" aria-pressed="${v === z}" aria-label="${esc(nm)}, TP ${z}"`, v)}</div>`;
        return `<button class="sel tp${v} ${j === 'row' && pp === p && !v ? 'on' : ''}" id="c-${i}-${p}" data-a="cell" data-s="${i}" data-p="${p}" aria-label="${esc(nm + ', ' + k.kod + ', ' + (v ? 'TP ' + v : 'belum diisi'))}">${v || ''}</button>`; }).join('')}</div>`; }).join('')}
    </div></div>
    <section class="panel tepi" aria-label="Butiran">${j === 'row' ? panelMurid(T, m, nama, mati) : `
      <div class="apa"><p class="erti">${S.sk.nama.slice(1).map((n, i) => `<span><b class="tp${i + 1}">${i + 1}</b>${n}</span>`).join('')}</p>${r ? `<a href="rekod.html?id=${esc(r.id)}">Buka rekod ini untuk PDF atau padam</a>` : ''}</div>
      <div class="medan">${medanTarikh(x)}${medanAktiviti(x)}<label for="f-cat">Catatan untuk ${esc(nama)}${kotakCatatan('f-cat', x, m, pp, kunci)}</label></div>`}
    </section>`;
}
function panelMurid(T, m, nama, mati) {
    const n = T.s.filter(k => !nilai(k, m.noKp)).length;
    return `<div class="apa"><h2>${esc(nama)}, semua kemahiran</h2><p>${n ? 'TP yang dipilih mengisi ' + n + ' kemahiran yang masih kosong dalam topik ini.' : 'Semua kemahiran dalam topik ini sudah diisi.'}</p></div>
      ${n ? `<div class="palet">${S.sk.nom.map(z => `<button class="pal tp${z}" data-a="tp" data-v="${z}" title="${S.sk.erti[z]}" ${mati}><b>${z}</b><span>${S.sk.nama[z]}</span></button>`).join('')}</div>` : ''}<button class="btn" data-a="tutup-murid">Tutup</button>`;
}

function telefonHTML() {
    const T = S.topik[S.t], kunci = dikunci(), n = bilUbah();
    const kaki = `<footer class="tel-kaki tepi"><button class="btn" data-a="undo" ${S.hist.length ? '' : 'disabled'}>Buat asal</button><button class="btn utama" data-a="simpan" ${n && !S.simpan ? '' : 'disabled'}>${teksSimpan(n)}</button></footer>`;
    if (S.senarai) return `<div class="tepi">${S.topik.map((t, i) => `<details ${i === S.t ? 'open' : ''}><summary><b dir="auto">${esc(t.nama)}</b><span>${siapTopik(t)}/${t.s.length}</span></summary>${t.s.map((x, s) => { const [c, st] = statusKem(x);
        return `<button class="snr ${i === S.t && s === S.sel.s ? 'on' : ''}" data-a="lompat" data-v="${i}" data-s="${s}"><b>${esc(x.kod)}</b><span dir="auto">${esc(x.teks)}</span><small class="${c}">${st}</small></button>`; }).join('')}</details>`).join('')}<button class="pautan" data-a="papar" data-v="mudah">Isi satu kemahiran satu skrin</button></div>` + kaki;
    const km = S.mod === 'kemahiran', { s, p } = S.sel, x = T.s[s], m = S.murid[p];
    const baris = km ? S.murid.map((mm, i) => [hurufBesarAwal(mm.nama), nilai(x, mm.noKp), s, i]) : T.s.map((k, i) => [k.kod + ' ' + k.teks, nilai(k, m.noKp), i, p]);
    const kosong = baris.filter(b => !b[1]).length;
    return `<div class="tel"><div class="tel-kad tepi"><div class="tel-tajuk"><div><h2 dir="auto">${km ? esc(x.kump || x.kod) : esc(hurufBesarAwal(m.nama))}</h2><p dir="auto">${km ? esc(x.kod + ' ' + x.teks) : esc(T.nama) + ', ' + (baris.length - kosong) + '/' + baris.length + ' diisi'}</p></div>
        <button class="arah" data-a="arah" data-v="-1" aria-label="${km ? 'Kemahiran' : 'Murid'} sebelum">‹</button><button class="arah" data-a="arah" data-v="1" aria-label="${km ? 'Kemahiran' : 'Murid'} seterusnya">›</button></div>
      ${kosong && !kunci ? `<b>Isi ${kosong} ${km ? 'murid' : 'kemahiran'} yang kosong dengan TP</b><div class="enam">${S.sk.nom.map(v => `<button class="tp${v}" data-a="pukal" data-v="${v}" aria-label="Isi semua yang kosong dengan TP ${v}">${v}</button>`).join('')}</div>` : ''}</div>
      ${km ? `<div class="tel-medan tepi">${medanTarikh(x)}${medanAktiviti(x)}</div>` : ''}
      <div class="tepi">${baris.map(([nama, v, si, pi]) => `<div class="tel-brs"><b dir="auto">${esc(nama)}</b><div class="enam">${S.sk.nom.map(z => `<button class="${v === z ? 'tp' + z : ''}" data-a="satu" data-s="${si}" data-p="${pi}" data-v="${z}" aria-pressed="${v === z}" aria-label="${esc(nama)}, TP ${z}" ${kunci ? 'disabled' : ''}>${z}</button>`).join('')}</div></div>`).join('')}</div></div>` + kaki;
}

// ── Kawalan ──────────────────────────────────────────────────────────────────
const pusing = (i, d, n) => (i + d + n) % n;
let seret = null, abaiKlik = false;
document.addEventListener('click', e => {
    if (abaiKlik) { abaiKlik = false; return; }
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    const a = b.dataset.a, v = b.dataset.v, s = +b.dataset.s, p = +b.dataset.p, T = S.topik[S.t];
    S.papan = false;
    if (a === 'tp') return tetapTP(+v);
    if (a === 'faham') tulisStor('pbd_tahu_buku', 1);
    if (a === 'simpan') return simpan();
    if (a === 'simpan-terus') return simpanTerus();
    if (a === 'terus') { const n = kemSeterusnya(); return n && keKem(n[0], n[1]); }
    if (a === 'geser') { const L = semuaKem(), n = L[kemKini(L) + +v]; return n && keKem(n[0], n[1]); }
    if (a === 'papar') { S.papar = v; tulisStor('pbd_paparan', v); S.sel.j = 'cell'; S.senarai = v === 'jadual' && telefon.matches; lukis(); scrollTo(0, 0); return; }
    if (a === 'kad') { ubahSatu(p, nilai(T.s[S.sel.s], S.murid[p].noKp) === +v ? 0 : +v); lukis(); $('m-' + p).focus({ preventScroll: true }); return; }
    if (a === 'ramai' || a === 'sama') return isiKosong(a === 'sama' ? kemSebelum() : null, +v);
    if (a === 'hantar') return hantarSemula();
    if (a === 'undo') { if (S.hist.length) { S.ubah = JSON.parse(S.hist.pop()); simpanDraf(); } }
    if (a === 'ambil') { ambilKelas(); return; }
    if (a === 'buang-draf') { Object.keys(S.ubah).forEach(k => { if (k.startsWith(S.pen)) delete S.ubah[k]; }); S.hist = []; simpanDraf(); }
    if (a === 'pen') { S.pen = v; }
    if (a === 'mod') { S.senarai = v === 'senarai'; if (!S.senarai) S.mod = v; scrollTo(0, 0); }
    if (a === 'topik') { S.t = +v; S.sel = { j: 'cell', s: 0, p: 0 }; const j = document.querySelector('.jadual'); if (j) j.scrollLeft = j.scrollTop = 0; }
    if (a === 'lompat') { S.t = +v; S.sel = { j: 'cell', s, p: 0 }; S.senarai = false; S.mod = 'kemahiran'; scrollTo(0, 0); }
    if (a === 'cell' || a === 'col') {      // buka lajur itu tepat di bawah tetikus
        const kiri = b.getBoundingClientRect().left, x = T.s[s];
        S.sel = { j: 'cell', s, p: a === 'cell' ? p : Math.max(0, S.murid.findIndex(m => !nilai(x, m.noKp))) };
        return lukisDiSini(kiri);
    }
    if (a === 'maju') {
        const n = kemSeterusnya(), k = document.querySelector('.kem.buka').getBoundingClientRect().left;
        if (!n) { showToast('Semua kemahiran sudah diisi', 'success'); return; }
        S.t = n[0]; S.sel = { j: 'cell', s: n[1], p: Math.max(0, S.murid.findIndex(m => !nilai(n[2], m.noKp))) };
        return lukisDiSini(k);
    }
    if (a === 'tutup-murid') { letakPada(S.t, S.sel.s); return lukisDiSini(); }
    if (a === 'isi' || a === 'pukal-kem') {
        if (dikunci() || S.simpan) return;
        const x = T.s[S.sel.s]; rekodUndo();
        if (a === 'isi') { const kp = S.murid[p].noKp; letakTP(x, kp, nilai(x, kp) === +v ? 0 : +v); S.sel.p = p; }
        else S.murid.forEach(m => { if (!nilai(x, m.noKp)) letakTP(x, m.noKp, +v); });
        simpanDraf();
    }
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

/* Seret tetikus ke bawah pada satu nombor: setiap murid KOSONG yang dilalui
   mendapat TP yang sama. Murid yang sudah ada TP tidak ditimpa. Sentuhan jari
   tidak dikira, supaya tablet masih boleh ditatal. */
document.addEventListener('pointerdown', e => {
    abaiKlik = false; seret = null;
    const b = e.target.closest('[data-a="isi"]');
    if (!b || b.disabled || e.button || e.pointerType === 'touch' || dikunci() || S.simpan) return;
    seret = { v: +b.dataset.v, mula: +b.dataset.p, kini: +b.dataset.p, kena: new Set() };
});
document.addEventListener('pointermove', e => {
    if (!seret) return;
    if (!(e.buttons & 1)) { seret = null; lukis(); return; }
    const el = document.elementFromPoint(e.clientX, e.clientY), b = el && el.closest('[data-brs]'); if (!b) return;
    const p = +b.dataset.brs; if (p === seret.kini) return;
    const x = S.topik[S.t].s[S.sel.s], [a, z] = [Math.min(seret.kini, p), Math.max(seret.kini, p)];
    for (let i = a; i <= z; i++) if (!nilai(x, S.murid[i].noKp)) { seret.kena.add(i);
        const t = document.querySelector(`#c-${S.sel.s}-${i} [data-v="${seret.v}"]`); if (t) t.className = 'tp' + seret.v; }
    seret.gerak = true; seret.kini = p;
    const n = $('c-' + S.sel.s + '-' + Math.max(0, Math.min(S.murid.length - 1, p + Math.sign(p - seret.mula)))); if (n) n.scrollIntoView({ block: 'nearest' });
});
document.addEventListener('pointerup', () => {
    const d = seret; seret = null; if (!d || !d.gerak) return;
    abaiKlik = true; setTimeout(() => { abaiKlik = false; }, 0);
    if (!d.kena.size) return;
    const x = S.topik[S.t].s[S.sel.s]; rekodUndo();
    d.kena.forEach(i => letakTP(x, S.murid[i].noKp, d.v)); S.sel.p = d.kini; simpanDraf(); lukis();
});
document.addEventListener('pointercancel', () => { if (seret) { seret = null; lukis(); } });

document.addEventListener('change', e => {
    const i = e.target.dataset && e.target.dataset.i; if (!i) return;
    const v = e.target.value.trim();
    if (i === 'kelas') { if (v) location.href = v; return; }   // draf sudah disimpan pada peranti
    if (i === 'kem') { const [t, k] = v.split('-').map(Number); keKem(t, k); return; }
    if (i === 'salin') { S.salin = e.target.checked; lukis(); return; }
    if (i === 'cat') { if (!dikunci() && !S.simpan) { letakCat(S.topik[S.t].s[S.sel.s], S.murid[+e.target.dataset.p].noKp, v); simpanDraf(); } setTimeout(lukis, 0); return; }
    if (S.papar === 'mudah' && i !== 'guru') S.butir = true;
    if (i === 'guru') { S.guru = v.toUpperCase(); simpanNamaGuru(S.guru); semakHak().then(h => { S.hak = h; if (h.boleh) tambahKelasSaya(K); lukis(); }).catch(x => console.warn('Daftar kelas:', x.message)); }
    else {
        if (dikunci() || S.simpan) return;
        const x = S.topik[S.t].s[S.sel.s], r = rekodBagi(x);
        if (i === 'tarikh' && (!v || e.target.validity.rangeUnderflow || e.target.validity.rangeOverflow)) { showToast('Tarikh mesti dalam ' + (S.pen === 'P1' ? 'Januari hingga Mei' : 'Jun hingga Oktober') + ' dan bukan masa depan', 'error'); lukis(); return; }
        rekodUndo(); const u = sentuh(x);
        if (i === 'tarikh') { if (r && r.tarikh_string === v) delete u.tarikh; else u.tarikh = v; }
        if (i === 'aktiviti') { if (((r && r.aktiviti_kelas) || '') === v) delete u.aktiviti; else u.aktiviti = v; }
        kemas(x); simpanDraf();
    }
    // Tangguh: klik yang mencetuskan blur mesti sampai ke butangnya dahulu
    setTimeout(lukis, 0);
});

/* Catatan panjang disimpan ke draf semasa menaip, bukan hanya selepas keluar dari
   kotak. Satu kali menulis dalam satu kotak = satu "Buat asal". */
document.addEventListener('input', e => {
    const t = e.target; if (!t.dataset || t.dataset.i !== 'cat' || dikunci() || S.simpan) return;
    if (!t.dataset.mula) { rekodUndo(); t.dataset.mula = 1; }
    letakCat(S.topik[S.t].s[S.sel.s], S.murid[+t.dataset.p].noKp, t.value.trim()); simpanDraf(); tinggiCatatan([t]);
});

const nomborTP = k => /^[0-9]$/.test(k) && +k <= S.sk.maks;
document.addEventListener('keydown', e => {
    if (S.papar === 'mudah') {
        const p = e.target.dataset && e.target.dataset.i === 'tp' ? +e.target.dataset.p : -1;
        const gerak = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (p < 0 || e.ctrlKey || e.metaKey || e.altKey || !(gerak || nomborTP(e.key))) return;
        e.preventDefault(); if (!gerak) { ubahSatu(p, +e.key); lukis(); }
        $('m-' + Math.max(0, Math.min(S.murid.length - 1, p + (gerak || 1)))).focus();
        return;
    }
    if (telefon.matches || !S.murid.length || !S.topik.length || S.sel.j !== 'cell' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target !== document.body && !(e.target.closest && e.target.closest('.sel'))) return;
    if (nomborTP(e.key)) { e.preventDefault(); S.papan = true; tetapTP(+e.key); return; }
    const d = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }[e.key]; if (!d) return;
    e.preventDefault(); S.papan = true;
    S.sel = { j: 'cell', s: Math.max(0, Math.min(S.topik[S.t].s.length - 1, S.sel.s + d[0])), p: Math.max(0, Math.min(S.murid.length - 1, S.sel.p + d[1])) };
    lukisDiSini(d[0] ? document.querySelector('.kem.buka').getBoundingClientRect().left : undefined); nampakPilihan();
});
telefon.addEventListener('change', () => { if (S.sesi) { if (telefon.matches && S.sel.j !== 'cell') S.sel = { j: 'cell', s: S.sel.s, p: S.sel.p }; lukis(); } });
addEventListener('pagehide', () => { if (S.topik.length && S.murid.length) simpanKemajuan(); });

pbdSesiLog.then(muat);
})();
