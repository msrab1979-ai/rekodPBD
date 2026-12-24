// ============================================================================
// FIREBASE CONFIG v2.1 — Sistem Rekod PBD
// SK Sultan Ismail | hipersispbd
// FIX: projectId filled | removed db.settings() | clean persistence
// ============================================================================

const firebaseConfig = {
    apiKey: "AIzaSyDOGhlWApQwmgAySm85CSlN_NJTx75MSr4",
    authDomain: "hipersispbd.firebaseapp.com",
    projectId: "hipersispbd",
    storageBucket: "hipersispbd.firebasestorage.app",
    messagingSenderId: "774275417457",
    appId: "1:774275417457:web:5ba0db20bd2c8298a662d0"
};

// Init once only — prevents "app already exists" on page reload
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

const db = firebase.firestore();

db.enablePersistence().catch(function(){});

// ============================================================================
// RETRY WRAPPER — auto-retry gagal queries (3x)
// Pakai: const snap = await firestoreRetry(() => db.collection('x').get());
// ============================================================================
async function firestoreRetry(queryFn, maxRetries = 3) {
    let lastError;
    for (let i = 1; i <= maxRetries; i++) {
        try {
            return await queryFn();
        } catch (err) {
            lastError = err;
            if (i < maxRetries) {
                console.warn('🔁 Retry ' + i + '/' + maxRetries + ' — ' + err.message);
                await new Promise(r => setTimeout(r, i * 1200));
            }
        }
    }
    console.error('❌ Firestore failed after ' + maxRetries + ' retries');
    throw lastError;
}

// ============================================================================
// OFFLINE BANNER — tunjuk kepada user waktu internet putus
// ============================================================================
(function initOfflineBanner() {
    let banner = null;

    function getBanner() {
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'offlineBanner';
            banner.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;z-index:99999;padding:11px 16px;text-align:center;font-size:14px;font-weight:600;background:linear-gradient(135deg,#fef3c7,#fde68a);color:#92400e;border-bottom:2px solid #f59e0b;box-shadow:0 2px 6px rgba(0,0,0,0.12);';
            banner.innerHTML = '<strong>Tiada internet.</strong> Jangan tutup halaman ini. Tekan Simpan semula selepas sambungan pulih.';
            if (document.body) document.body.prepend(banner);
        }
        return banner;
    }

    function update() {
        const b = getBanner();
        if (b) b.style.display = navigator.onLine ? 'none' : 'block';
    }

    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    document.addEventListener('DOMContentLoaded', update);
    update();
})();

// ============================================================================
// HELPERS — shared across all pages
// ============================================================================
function getTimestamp() {
    return firebase.firestore.FieldValue.serverTimestamp();
}

function formatDate(timestamp) {
    if (!timestamp) return '';
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0') + '/' + d.getFullYear();
}

function formatDateForStorage(date) {
    const d = new Date(date);
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}

function showLoading(msg) {
    const el = document.getElementById('loader');
    if (el) {
        el.style.display = 'flex';
        const m = el.querySelector('.loader-message');
        if (m && msg) m.textContent = msg;
    }
}

function hideLoading() {
    const el = document.getElementById('loader');
    if (el) el.style.display = 'none';
}

function showToast(message, type) {
    const toast = document.createElement('div');
    toast.className = 'toast toast-' + (type || 'info');
    toast.textContent = message;
    const container = document.getElementById('toast-container');
    if (container) {
        container.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 100);
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    } else {
        alert(message);
    }
}

const TAHUN_LIST = ['SATU','DUA','TIGA','EMPAT','LIMA','ENAM'];

/* Teks daripada pangkalan data mesti di-escape sebelum masuk innerHTML. */
function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ============================================================================
// SESI & TEMPOH — satu sumber untuk semua halaman
// ============================================================================
/* config.tahunSemasa ialah suis tahun. JANGAN guna new Date().getFullYear()
   untuk tahun_rekod: pada Januari kalendar sudah bertukar sedangkan sekolah
   mungkin masih melengkapkan sesi lama. */
let _janjiSesi = null, _skalaTP = {}, _tetapanDaftar = {};   // _tetapanDaftar: lihat daftar-kelas.js
function dapatkanTahunSemasa() {
    if (!_janjiSesi) {
        _janjiSesi = firestoreRetry(() => db.collection('config').doc('system_settings').get())
            .then(d => { const c = (d.exists && d.data()) || {}; _skalaTP = c.skalaTP || {}; _tetapanDaftar = c.daftar || {}; return String(c.tahunSemasa || new Date().getFullYear()); })
            .catch(e => { _janjiSesi = null; throw e; });
    }
    return _janjiSesi;
}

// ============================================================================
// SKALA TP — berapa TP, dan TP berapa dikira menguasai. SATU sumber sahaja.
// ----------------------------------------------------------------------------
// Tahun 1 mulai 2027 (KP2027): TP1 Tahu, TP2 Faham, TP3 Buat. Tahun lain: 1–6.
// Pentadbir menetapkannya ikut sesi dan Tahun (js/tetapan-tp.js), disimpan dalam
// config/system_settings.skalaTP = { '2027': { SATU: { maks: 3, lulus: 3 } } }.
// Setiap rekod baharu menyimpan tp_maks dan tp_lulus, jadi rekod lama sentiasa
// dibaca dengan skala asalnya. JANGAN tulis 1–6 atau `tp >= 3` terus dalam halaman.
// ============================================================================
const TP_NAMA = { 3: ['', 'Tahu', 'Faham', 'Buat'], 4: ['', 'Tahu', 'Faham', 'Buat', 'Amal'],
                  6: ['', 'Tahu', 'Faham', 'Boleh buat', 'Sistematik', 'Tekal', 'Kreatif'] };
/* Tafsiran RASMI, disalin perkataan demi perkataan. JANGAN ubah ayatnya.
   6: Panduan Pelaksanaan PBD Edisi ke-2 (KPM, 2019), Jadual 3.1.
   3 dan 4: Dokumen Kurikulum KP2027 (Matematik Tahun 1), Jadual 8 dan 9.
   KPM menamakan TP hanya dalam skala 3 dan 4. Nama pendek skala 6 di atas ialah kata
   kunci daripada Jadual 3.1, bukan nama rasmi. "Beradab, Terpuji, Mithali" serta
   "Cemerlang, Baik, Sederhana, Lemah" TIADA dalam panduan itu sebagai nama TP. */
const TP_TAFSIR = {
    3: ['', 'Murid boleh menyatakan sesuatu perkara dengan beradab berasaskan pengetahuan dan kemahiran',
        'Murid boleh menerangkan sesuatu perkara dengan beradab berasaskan pengetahuan dan kemahiran',
        'Murid boleh membuat sesuatu perkara dengan beradab berasaskan pengetahuan dan kemahiran'],
    6: ['', 'Murid tahu perkara asas atau boleh melakukan kemahiran asas atau memberi respons terhadap perkara yang asas',
        'Murid menunjukkan kefahaman dengan menjelaskan sesuatu perkara yang dipelajari dalam bentuk komunikasi',
        'Murid menggunakan pengetahuan untuk melaksanakan sesuatu kemahiran atau tugasan pada suatu situasi',
        'Murid menggunakan pengetahuan dan melaksanakan sesuatu kemahiran atau tugasan iaitu mengikut prosedur atau secara analitik dan sistematik',
        'Murid menggunakan pengetahuan dan melaksanakan sesuatu kemahiran atau tugasan pada situasi baharu dengan mengikut prosedur atau secara analitik dan sistematik serta tekal dan bersikap positif',
        'Murid berupaya menggunakan pengetahuan dan kemahiran sedia ada untuk digunakan pada situasi baharu secara analitik, sistematik, bersikap positif, kreatif dan inovatif dalam penghasilan idea baharu serta boleh dicontohi']
};
TP_TAFSIR[4] = [...TP_TAFSIR[3], 'Murid boleh mengamalkan perlakuan dengan beradab berasaskan pengetahuan dan kemahiran dalam kehidupannya secara kreatif dan inovatif'];
const _skala = (maks, lulus) => ({ maks, lulus, nama: TP_NAMA[maks], erti: TP_TAFSIR[maks], nom: Array.from({ length: maks }, (_, i) => i + 1) });
/* Panggil selepas `await dapatkanTahunSemasa()`: tetapan dibaca bersama-samanya. */
function skalaTP(sesi, tahun) {
    const x = (_skalaTP[sesi] || {})[tahun];
    if (x && TP_NAMA[x.maks] && x.lulus >= 1 && x.lulus <= x.maks) return _skala(x.maks, x.lulus);
    return tahun === 'SATU' && +sesi >= 2027 ? _skala(3, 3) : _skala(6, 3);
}
/* Skala satu rekod sedia ada. Rekod tanpa tp_maks (sebelum ciri ini) ikut sesinya. */
function skalaRekod(r) {
    return TP_NAMA[r.tp_maks] ? _skala(r.tp_maks, r.tp_lulus || 3) : skalaTP(r.tahun_rekod, r.tahun || String(r.kelas || '').split(' ')[0]);
}
/* Nombor warna 1–6: tahap tertinggi skala pendek mesti kelihatan tinggi. */
const warnaTP = (v, maks) => maks === 3 ? [0, 1, 3, 5][v] || 0 : v;
/* Sama, tetapi 1–2 (merah, jingga) hanya bagi BELUM menguasai: untuk Analisa dan Semakan */
const warnaStatus = (v, sk) => !v ? 0 : v < sk.lulus ? Math.min(v, 2) : Math.max(3, warnaTP(v, sk.maks));

/* Sesi bermula 2026. config.tahunList menyimpan darjah (SATU–ENAM), bukan sesi. */
function senaraiSesi(tahunSemasa) {
    const out = [];
    for (let y = Math.max(2026, parseInt(tahunSemasa, 10) || 2026); y >= 2026; y--) out.push(String(y));
    return out;
}

function tarikhTempatan(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
           String(d.getDate()).padStart(2, '0');
}

/* P1 = Jan–Mei, P2 = Jun–Okt. Nov–Dis = null: rekod itu tidak dikira dalam
   mana-mana penilaian, jadi borang mesti memberi amaran. */
function tempohTarikh(t) {
    const m = parseInt(String(t || '').substring(5, 7), 10);
    return m >= 1 && m <= 5 ? 'P1' : m >= 6 && m <= 10 ? 'P2' : null;
}

function julatTempoh(penilaian, sesi) {
    return penilaian === 'P1' ? [sesi + '-01-01', sesi + '-05-31'] : [sesi + '-06-01', sesi + '-10-31'];
}

/* Hari ini jika dalam tempoh; jika tempoh sudah tamat, hari persekolahan
   terakhir dalam tempoh itu (Terengganu: Jumaat & Sabtu cuti). */
function tarikhLalai(penilaian, sesi) {
    const [mula, akhir] = julatTempoh(penilaian, sesi);
    const kini = tarikhTempatan(new Date());
    if (kini >= mula && kini <= akhir) return kini;
    if (kini < mula) return mula;
    const d = new Date(akhir + 'T00:00:00');
    while (d.getDay() === 5 || d.getDay() === 6) d.setDate(d.getDate() - 1);
    return tarikhTempatan(d);
}

function penguasaanTP(tp, lulus) { return tp >= lulus ? 'Menguasai' : 'Belum Menguasai'; }

/* Purata → TP → status. SATU peraturan bagi setiap halaman dan PDF: purata dibundarkan
   (sama seperti angka ke SPPB), kemudian dibandingkan dengan ambang menguasai. */
function tpPurata(purata, sk) { return Math.min(sk.maks, Math.max(1, Math.round(purata))); }
function statusTP(purata, sk) {
    const tp = tpPurata(purata, sk), ya = tp >= sk.lulus;
    return { tp, ya, teks: 'TP' + tp + ' ' + penguasaanTP(tp, sk.lulus), ikon: ya ? '🟢' : '🔴' };
}
function ertiTP(sk) {
    return '<details class="erti-tp"><summary>Maksud setiap TP mengikut KPM</summary><ol>' +
        sk.nom.map(v => '<li><b>TP' + v + (sk.maks < 6 ? ' ' + sk.nama[v] : '') + '</b> ' + sk.erti[v] + '.</li>').join('') + '</ol><p>TP' + sk.lulus + (sk.lulus < sk.maks ? ' ke atas' : '') +
        ' dikira menguasai. Sumber: ' + (sk.maks < 6 ? 'Dokumen Kurikulum KP2027.' : 'Panduan Pelaksanaan PBD Edisi ke-2, Jadual 3.1.') + '</p></details>';
}

// ============================================================================
// PILIHAN KONGSI — jimat bacaan Firestore (had percuma: 50,000 sehari)
// ----------------------------------------------------------------------------
// config/pilihan = { kelas: {SATU: [...], ...}, versi: <masa>, dikemas }
//   kelas  senarai kelas, supaya dropdown tidak membaca ~1,100 dokumen murid
//   versi  bertukar setiap kali topik atau subjek diubah; pelayar menyimpan
//          topik dan subjek sehingga nombor ini berubah
// SESIAPA YANG MENULIS koleksi murid MESTI memanggil pbdKemasKelas(), dan yang
// menulis topik_pembelajaran atau subjek MESTI memanggil pbdKemasVersi().
// ============================================================================
const _rujPilihan = () => db.collection('config').doc('pilihan');
let _janjiPilihan = null, _janjiKelas = null;
/* Satu bacaan bagi setiap halaman. null = tidak dapat dibaca, jadi jangan percaya simpanan. */
function _pilihan() {
    return _janjiPilihan || (_janjiPilihan = firestoreRetry(() => _rujPilihan().get(), 2)
        .then(d => (d.exists && d.data()) || {})
        .catch(e => { console.warn('Pilihan kongsi:', e.message); _janjiPilihan = null; return null; }));
}

function _petaKelas(snap) {
    const peta = {};
    snap.forEach(d => { const m = d.data(); if (m.tahun && m.kelas && m.status === 'AKTIF') (peta[m.tahun] = peta[m.tahun] || new Set()).add(m.kelas); });
    Object.keys(peta).forEach(t => { peta[t] = Array.from(peta[t]).sort(); });
    return peta;
}
const _adaIsi = peta => Object.fromEntries(Object.entries(peta).filter(([, k]) => k.length));
/* Semua tahun ditulis, termasuk yang kosong: `merge` menggabungkan peta ikut kunci. */
const _tulisKelas = peta => _rujPilihan().set({ kelas: Object.fromEntries(TAHUN_LIST.map(t => [t, peta[t] || []])), dikemas: getTimestamp() }, { merge: true });

/* Senarai kelas {TAHUN: [kelas]}. Kali pertama (atau selepas reset) ia dibina
   daripada koleksi murid, kemudian semua orang membaca satu dokumen sahaja. */
function pbdSenaraiKelas() {
    return _janjiKelas || (_janjiKelas = (async () => {
        const p = await _pilihan();
        if (p && p.kelas) return _adaIsi(p.kelas);
        const peta = _petaKelas(await firestoreRetry(() => db.collection('murid').where('status', '==', 'AKTIF').get()));
        if (p && Object.keys(peta).length) _tulisKelas(peta).catch(e => console.warn('Senarai kelas tidak disimpan:', e.message));
        return peta;
    })().catch(e => { _janjiKelas = null; throw e; }));
}

/* Selepas murid ditambah, dipindah atau dipadam. `pasangan` = [[tahun, kelas], ...]
   yang terjejas; satu bacaan setiap satu. Tanpa `pasangan`, senarai dibina semula
   oleh pembaca seterusnya. Tidak pernah membuang ralat: murid sudah disimpan. */
async function pbdKemasKelas(pasangan) {
    try {
        if (pasangan) {
            const unik = Object.values(Object.fromEntries(pasangan.filter(([t, k]) => t && k).map(x => [x.join('|'), x])));
            const ada = await Promise.all(unik.map(async ([t, k]) => [t, k, !(await firestoreRetry(() => db.collection('murid')
                .where('tahun', '==', t).where('kelas', '==', k).where('status', '==', 'AKTIF').limit(1).get({ source: 'server' }))).empty]));
            await db.runTransaction(async tx => {
                const d = await tx.get(_rujPilihan()), lama = d.exists && d.data().kelas;
                if (!lama) return;                       // belum dibina: pembaca pertama membinanya
                const peta = {}; TAHUN_LIST.forEach(t => { peta[t] = new Set(lama[t] || []); });
                ada.forEach(([t, k, wujud]) => { if (peta[t]) peta[t][wujud ? 'add' : 'delete'](k); });
                TAHUN_LIST.forEach(t => { peta[t] = Array.from(peta[t]).sort(); });
                tx.update(_rujPilihan(), { kelas: peta, dikemas: getTimestamp() });
            });
        } else await _rujPilihan().set({ kelas: null, dikemas: getTimestamp() }, { merge: true });
    } catch (e) {
        console.warn('Senarai kelas:', e.message);
        await _rujPilihan().set({ kelas: null }, { merge: true }).catch(x => console.warn('Senarai kelas mungkin lapuk:', x.message));
    }
    _janjiPilihan = _janjiKelas = null;
}

async function pbdKemasVersi() {
    try { await _rujPilihan().set({ versi: Date.now(), dikemas: getTimestamp() }, { merge: true }); }
    catch (e) { console.warn('Versi topik:', e.message); }
    _janjiPilihan = null;
}

/* Simpan pada peranti sehingga `versi` bertukar (paling lama 7 hari). Hasil kosong
   tidak disimpan. Paling banyak 12 simpanan, supaya draf guru tidak kesempitan. */
async function _ikutVersi(kunci, ambil) {
    const p = await _pilihan(), v = (p && p.versi) || 0, K = 'pbd_simpan_' + kunci;
    if (p) try { const c = JSON.parse(localStorage.getItem(K) || 'null'); if (c && c.v === v && Date.now() - c.pada < 6048e5) return c.isi; } catch (e) { /* baca semula */ }
    const isi = await ambil();
    if (p && isi.length) try {
        const lama = Object.keys(localStorage).filter(k => k.startsWith('pbd_simpan_') && k !== K).map(k => { let n = 0; try { n = JSON.parse(localStorage.getItem(k)).pada; } catch (e) { /* buang dahulu */ } return [n, k]; }).sort((a, b) => b[0] - a[0]);
        lama.slice(11).forEach(([, k]) => localStorage.removeItem(k));
        localStorage.setItem(K, JSON.stringify({ v, pada: Date.now(), isi }));
    } catch (e) { try { Object.keys(localStorage).filter(k => k.startsWith('pbd_simpan_')).forEach(k => localStorage.removeItem(k)); } catch (x) { /* storan disekat */ } }
    return isi;
}
/* SUKATAN IKUT SESI. Kurikulum Persekolahan 2027 bermula dengan Tahun 1 pada sesi 2027.
   Topiknya ditanda `sesi_mula: 2027`; topik tanpa medan itu ialah sukatan lama. Sesi 2026
   melihat topik lama sahaja, sesi 2027 topik baharu sahaja, jadi rekod lama tidak terjejas.
   Tahun 2 pada 2028: tambah DUA: 2028 SELEPAS topiknya dimasukkan. */
const SUKATAN_BAHARU = { SATU: 2027 };
const sukatanSesi = (tahun, sesi) => SUKATAN_BAHARU[tahun] && Number(sesi) >= SUKATAN_BAHARU[tahun] ? SUKATAN_BAHARU[tahun] : 0;

/* Subjek KP2027 yang topiknya belum dimasukkan: guru tetap boleh mendaftar kelasnya, dan
   Buku Rekod memberitahu topiknya belum ada. Buang daripada senarai selepas dimasukkan. */
const TUNGGU_TOPIK = { SATU: ['BAHASA INGGERIS', 'PENDIDIKAN ISLAM', 'MORAL'] };
const tungguTopik = (subjek, tahun, sesi) => !!sukatanSesi(tahun, sesi) && (TUNGGU_TOPIK[tahun] || []).includes(subjek);

/* Semua topik dan subtopik satu subjek satu tahun dalam satu sesi (lalai: sesi semasa). */
async function pbdTopik(subjek, tahun, sesi) {
    const s = sukatanSesi(tahun, sesi || await dapatkanTahunSemasa());
    return (await _semuaTopik(subjek, tahun)).filter(t => (t.sesi_mula || 0) === s);
}
function _semuaTopik(subjek, tahun) {
    return _ikutVersi('topik_' + subjek + '_' + tahun, async () => {
        const out = []; (await firestoreRetry(() => db.collection('topik_pembelajaran').where('subjek', '==', subjek).where('tahun', '==', tahun).get()))
            .forEach(d => { const { createdAt, updatedAt, ...x } = d.data(); out.push({ id: d.id, ...x }); });
        return out;
    });
}
/* Semua subjek, termasuk yang tidak aktif. */
function pbdSubjek() {
    return _ikutVersi('subjek', async () => {
        const out = []; (await firestoreRetry(() => db.collection('subjek').get())).forEach(d => { const { createdAt, updatedAt, ...x } = d.data(); out.push({ id: d.id, ...x }); });
        return out;
    });
}
const pbdSubjekAktif = async () => (await pbdSubjek()).filter(s => s.aktif === true).sort((a, b) => (a.urutan || 0) - (b.urutan || 0));
/* Tahun yang mempunyai topik bagi satu subjek dalam satu sesi. Satu dokumen setiap tahun,
   kecuali Tahun yang mempunyai dua sukatan. */
async function pbdTahunAda(subjek, sesi) {
    sesi = sesi || await dapatkanTahunSemasa();
    const ada = await _ikutVersi('tahun_' + sesi + '_' + subjek, async () => (await Promise.all(TAHUN_LIST.map(async t =>
        SUKATAN_BAHARU[t] ? ((await pbdTopik(subjek, t, sesi)).length ? t : '') :
        (await firestoreRetry(() => db.collection('topik_pembelajaran').where('subjek', '==', subjek).where('tahun', '==', t).limit(1).get())).empty ? '' : t))).filter(Boolean));
    return TAHUN_LIST.filter(t => ada.includes(t) || tungguTopik(subjek, t, sesi));
}

/* Tempah n nombor rekod dalam transaksi. Dahulu lastRekodId dibaca kemudian
   ditulis berasingan: dua guru menyimpan serentak mendapat nombor yang sama. */
async function tempahIdRekod(n) {
    const ref = db.collection('config').doc('system_settings');
    const mula = await db.runTransaction(async tx => {
        const d = await tx.get(ref);
        const lama = (d.exists && d.data().lastRekodId) || 0;
        tx.update(ref, { lastRekodId: lama + n });
        return lama + 1;
    });
    return Array.from({ length: n }, (_, i) => 'R' + String(mula + i).padStart(5, '0'));
}

// Nama guru diingat pada peranti ini sahaja
function namaGuruTersimpan() { try { return localStorage.getItem('pbd_guru') || ''; } catch (e) { return ''; } }
function simpanNamaGuru(n) { try { localStorage.setItem('pbd_guru', String(n || '').trim().toUpperCase()); } catch (e) { /* abaikan */ } }

/* Status semakan satu kelas+subjek: {P1: doc|null, P2: doc|null}. */
async function statusSemakan(kelas, subjek, sesi) {
    const snap = await firestoreRetry(() => db.collection('semakan_penilaian')
        .where('kelas', '==', kelas).where('subjek', '==', subjek)
        .where('tahun_rekod', '==', sesi).get());
    const out = { P1: null, P2: null };
    snap.forEach(d => { const x = { id: d.id, ...d.data() }; if (x.penilaian in out) out[x.penilaian] = x; });
    return out;
}

console.log('%c🔥 Sistem Rekod PBD — hipersispbd', 'background:#667eea;color:#fff;padding:5px 12px;border-radius:4px;font-weight:bold;');
