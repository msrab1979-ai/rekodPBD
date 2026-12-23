// ============================================================================
// KESELAMATAN — log masuk Google + senarai `pengguna`
// ----------------------------------------------------------------------------
// Google mengesahkan pemilik e-mel. Dokumen pengguna/{e-mel} menentukan sama ada
// orang itu boleh masuk dan apa peranannya:
//
//   tiada     staf yang dikenali tetapi tidak menggunakan PBD
//   guru      isi rekod, topik, murid
//   penyemak  + sahkan rekod
//   admin     + subjek, tetapan, reset, akaun guru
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

const PBD_PERANAN = { tiada: 'Tiada akses', guru: 'Guru', penyemak: 'Penyemak', admin: 'Pentadbir' };

/* Halaman mana memerlukan peranan apa. Selain ini: mana-mana akaun dibenarkan. */
const PBD_HAD = { 'admin.html': ['admin'], 'semakan.html': ['penyemak', 'admin'] };

const pbdEmel = u => String((u && u.email) || '').trim().toLowerCase();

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
