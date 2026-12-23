// ============================================================================
// KESELAMATAN — log masuk Google + senarai `pengguna`
// ----------------------------------------------------------------------------
// Google mengesahkan pemilik e-mel. Dokumen pengguna/{e-mel} menentukan sama ada
// orang itu boleh masuk dan apa peranannya:
//
//   tiada     staf yang dikenali tetapi tidak menggunakan PBD
//   guru      isi rekod, topik, murid
//   penyemak  + sahkan rekod
//   admin     Super admin: + subjek, tetapan, reset, akaun guru, tambah super admin
//
// Senarai itu disalin daripada Thumbin oleh pentadbir (js/akaun-guru.js). Tiada
// kata laluan, No. KP atau PIN disimpan di sini.
//
// Pagar SEBENAR ialah firestore.selamat.rules. Fail ini hanya menghantar
// pengguna ke halaman log masuk.
//
// KESELAMATAN_AKTIF kekal false sehingga senarai pengguna diisi dan diuji.
// Semasa false, log-masuk.html menjadi halaman UJIAN: log masuk sebenar, tetapi
// tiada halaman yang dikunci. Turutan: lihat CLAUDE.md § Keselamatan.
// ============================================================================
const KESELAMATAN_AKTIF = false;

const PBD_PERANAN = { tiada: 'Tiada akses', guru: 'Guru', penyemak: 'Penyemak', admin: 'Super admin' };

/* Halaman mana memerlukan peranan apa. Selain ini: mana-mana akaun dibenarkan. */
const PBD_HAD = { 'admin.html': ['admin'], 'semakan.html': ['penyemak', 'admin'] };

const pbdEmel = u => String((u && u.email) || '').trim().toLowerCase();

/* Adakah log masuk Google sudah dihidupkan dalam Firebase? Selagi belum, admin.html
   masih menerima kata laluan lama; sebaik hidup, kata laluan tidak lagi diterima.
   Hanya jawapan jelas "belum" dikira belum. Rangkaian gagal ≠ belum. */
let _janjiGoogle = null;
function pbdGoogleHidup() {
    return _janjiGoogle || (_janjiGoogle = fetch('https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=' + firebaseConfig.apiKey, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerId: 'google.com', continueUri: location.origin + '/log-masuk.html' })
    }).then(async r => r.ok || !/CONFIGURATION_NOT_FOUND|OPERATION_NOT_ALLOWED/.test(await r.text())).catch(() => true));
}

function pbdPilihGoogle(emel) {
    const p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters(emel ? { login_hint: emel } : { prompt: 'select_account' });
    return p;
}
const pbdRalatGoogle = e => ({
    'auth/popup-closed-by-user': 'Tetingkap Google ditutup sebelum selesai. Cuba lagi.',
    'auth/cancelled-popup-request': 'Tetingkap Google ditutup sebelum selesai. Cuba lagi.',
    'auth/popup-blocked': 'Pelayar menyekat tetingkap Google. Benarkan tetingkap timbul untuk laman ini, kemudian cuba lagi.',
    'auth/network-request-failed': 'Tiada sambungan internet. Cuba lagi.',
    'auth/user-mismatch': 'Itu bukan akaun yang sedang log masuk.',
    'auth/unauthorized-domain': 'Alamat laman ini belum dibenarkan dalam Firebase.',
    'auth/operation-not-allowed': 'Log masuk Google belum dihidupkan dalam Firebase.',
    'auth/configuration-not-found': 'Log masuk Google belum dihidupkan dalam Firebase.'
}[e.code] || 'Log masuk tidak berjaya: ' + (e.code || e.message));

/* → { emel, nama, peranan, keadaan }; keadaan: ok | tiada | tutup */
async function pbdBacaAkaun(user) {
    const emel = pbdEmel(user);
    const d = await firestoreRetry(() => db.collection('pengguna').doc(emel).get());
    if (!d.exists) return { emel, nama: '', peranan: '', keadaan: 'tiada' };
    const p = d.data(), boleh = ['guru', 'penyemak', 'admin'].includes(p.peranan);
    return { emel, nama: p.nama || '', peranan: p.peranan, keadaan: p.status !== 'aktif' ? 'tutup' : boleh ? 'ok' : 'tiada' };
}

/* Nama dalam rekod datang daripada akaun. Peranti kongsi: kelas guru sebelum ini
   tidak patut muncul kepada guru yang baru masuk. */
function pbdTetapkanGuru(akaun) {
    try {
        const dulu = localStorage.getItem('pbd_emel');
        if (dulu && dulu !== akaun.emel) { localStorage.removeItem('pbd_kelas_saya'); localStorage.removeItem('pbd_akhir'); localStorage.removeItem('pbd_dicari'); localStorage.removeItem('pbd_kelas_arkib'); }
        localStorage.setItem('pbd_emel', akaun.emel);
    } catch (e) { /* abaikan */ }
    if (akaun.nama) simpanNamaGuru(akaun.nama);
}

const pbdSesiLog = new Promise(resolve => {
    if (!KESELAMATAN_AKTIF) { resolve(null); return; }
    const hal = location.pathname.split('/').pop() || 'index.html';
    if (hal === 'log-masuk.html') { resolve(null); return; }
    const keLog = () => location.replace('log-masuk.html?' + new URLSearchParams({ ke: hal + location.search }));
    firebase.auth().onAuthStateChanged(async user => {
        if (!user) { keLog(); return; }
        try {
            const a = await pbdBacaAkaun(user);
            if (a.keadaan !== 'ok' || (PBD_HAD[hal] && !PBD_HAD[hal].includes(a.peranan))) { keLog(); return; }
            pbdTetapkanGuru(a);
            resolve(a);
        } catch (e) { console.error('Semakan akaun gagal:', e); keLog(); }
    });
});

/* Log keluar membuang salinan luar talian juga — jika tidak, nama dan No. KP
   murid kekal dalam IndexedDB komputer kongsi. */
async function pbdLogKeluar() {
    try { await firebase.auth().signOut(); } catch (e) { console.warn(e.message); }
    try { sessionStorage.clear(); } catch (e) { /* abaikan */ }
    try { await db.terminate(); await db.clearPersistence(); } catch (e) { console.warn(e.message); }
    location.replace('log-masuk.html');
}
