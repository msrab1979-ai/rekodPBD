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
let _janjiSesi = null;
function dapatkanTahunSemasa() {
    if (!_janjiSesi) {
        _janjiSesi = firestoreRetry(() => db.collection('config').doc('system_settings').get())
            .then(d => String((d.exists && d.data().tahunSemasa) || new Date().getFullYear()))
            .catch(e => { _janjiSesi = null; throw e; });
    }
    return _janjiSesi;
}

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

function penguasaanTP(tp) { return tp >= 3 ? 'Menguasai' : 'Belum Menguasai'; }

/* Senarai kelas {TAHUN: [kelas]} daripada koleksi murid, disimpan sepanjang
   sesi pelayar. Dahulu Analisa membaca ~1,000 rekod PBD (setiap satu dengan
   array murid) semata-mata untuk mengisi satu dropdown. */
async function pbdSenaraiKelas() {
    try {
        const c = JSON.parse(sessionStorage.getItem('pbd_kelas') || 'null');
        if (c && Date.now() - c.pada < 3600000) return c.peta;
    } catch (e) { /* storan disekat — baca semula */ }
    const snap = await firestoreRetry(() => db.collection('murid').where('status', '==', 'AKTIF').get());
    const peta = {};
    snap.forEach(d => {
        const m = d.data();
        if (!m.tahun || !m.kelas) return;
        (peta[m.tahun] = peta[m.tahun] || new Set()).add(m.kelas);
    });
    Object.keys(peta).forEach(t => { peta[t] = Array.from(peta[t]).sort(); });
    try { sessionStorage.setItem('pbd_kelas', JSON.stringify({ pada: Date.now(), peta })); } catch (e) { /* abaikan */ }
    return peta;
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
