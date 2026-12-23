// Google, Thumbin dan staf TIRUAN untuk mockup dan ujian tempatan. Semua nama rekaan.
(function () {
const N = ['AMINAH BINTI YAACOB', 'AZLAN BIN RAMLI', 'FARIDAH BINTI MUSA', 'HAFIZ BIN SULAIMAN', 'KAMARIAH BINTI DERAMAN', 'LIM SIEW LING', 'MASTURA BINTI JUSOH', 'NORAINI BINTI SAAD', 'RAZALI BIN HAMID', 'ROSNAH BINTI AWANG', 'SHAHRUL BIN NIZAM', 'WAN ZURAIDA BINTI WAN DAUD'];
const e = n => n.toLowerCase().replace(/ (bin|binti) /g, ' ').split(' ').slice(0, 2).join('.') + '@contoh.my';
const staf = N.map(n => [e(n), n, 'aktif']);
const PROFIL = Object.fromEntries([...staf.filter(x => x[1] !== 'RAZALI BIN HAMID'), [e('RAZALI BIN HAMID'), 'RAZALI BIN HAMID', 'tidak aktif'],
    ['siti.hajar@contoh.my', 'SITI HAJAR BINTI MANAF', 'aktif'], ['zulkifli.omar@contoh.my', 'ZULKIFLI BIN OMAR', 'aktif'], ['kerani.contoh@contoh.my', 'MAZNAH BINTI ISA (KERANI)', 'aktif']].map(([a, nama, status]) => [a, { nama, status, adaPin: true }]));
const PENGGUNA = Object.fromEntries(staf.map(([a, nama, status], i) => [a, { nama, status, peranan: i === 0 ? 'admin' : i === 3 ? 'penyemak' : 'guru' }]));
PENGGUNA[e('LIM SIEW LING')].nama = 'LIM SIEW LIN';
PENGGUNA['bekas.guru@contoh.my'] = { nama: 'BEKAS GURU CONTOH', status: 'tutup', peranan: 'guru' };
window.TIRUAN = { PROFIL, PENGGUNA, AKAUN: [['azlan.ramli@contoh.my', 'Guru baharu, belum pernah isi PBD'], ['faridah.musa@contoh.my', 'Guru yang sudah ada kelas'], ['hafiz.sulaiman@contoh.my', 'Penyemak'], ['aminah.yaacob@contoh.my', 'Pentadbir'], ['orang.luar@contoh.com', 'Orang luar yang ada akaun Google'], ['bekas.guru@contoh.my', 'Guru yang sudah berpindah']] };

window.pilihAkaun = () => new Promise((ok, tidak) => {
    const d = document.createElement('dialog');
    d.innerHTML = '<form method="dialog"><h2>Simulasi: pilih akaun</h2><p class="kecil">Pada sistem sebenar, tetingkap Google muncul di sini.</p>' + TIRUAN.AKAUN.map(([a, b]) => `<button class="btn" style="flex-direction:column;align-items:flex-start;padding:8px 14px" value="${a}"><span>${a}</span><span class="kecil" style="font-weight:400">${b}</span></button>`).join('') + '</form>';
    document.body.append(d); d.showModal();
    d.querySelectorAll('button').forEach(b => { b.type = 'button'; b.onclick = () => d.close(b.value); });
    d.onclose = () => { const v = d.returnValue; d.remove(); v ? ok({ email: v }) : tidak(Object.assign(new Error('x'), { code: 'auth/popup-closed-by-user' })); };
});
window.buatAuth = (simpan, auto) => { let user = simpan ? JSON.parse(localStorage.getItem('mock_user') || 'null') : null; const f = [];
    const tukar = u => { user = u; if (simpan) localStorage.setItem('mock_user', JSON.stringify(u)); f.forEach(x => x(u)); };
    return { get currentUser() { return user; }, onAuthStateChanged(x) { f.push(x); setTimeout(() => f.includes(x) && x(user), 5); return () => f.splice(f.indexOf(x), 1); }, async setPersistence() {}, async signInWithPopup() { const u = auto ? { email: 'aminah.yaacob@contoh.my' } : await pilihAkaun(); u.reauthenticateWithPopup = async () => { window.__sahSemula = (window.__sahSemula || 0) + 1; }; tukar(u); }, async signOut() { tukar(null); } }; };
window.pasangTiruan = simpan => {
    const A = buatAuth(simpan), T = buatAuth(false, true), auth = () => A, asal = firebase.initializeApp;
    auth.Auth = { Persistence: { LOCAL: 'local', SESSION: 'session', NONE: 'none' } };
    auth.GoogleAuthProvider = class { setCustomParameters() {} }; firebase.auth = auth;
    firebase.initializeApp = (o, nama) => nama !== 'thumbin' ? asal(o) : { auth: () => T, firestore: () => ({ collection: c => ({ async get() {
        await new Promise(r => setTimeout(r, 500)); if (c !== 'profil' || !T.currentUser) throw Object.assign(new Error('x'), { code: 'permission-denied' });
        return { forEach: g => Object.entries(TIRUAN.PROFIL).forEach(([id, d]) => g({ id, data: () => d })) }; } }) }) };
};
})();
