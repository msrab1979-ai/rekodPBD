// ============================================================================
// LOG MASUK — Google sahaja. Tiada kata laluan ditaip dalam sistem ini.
// ============================================================================
(function () {
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
// Hanya halaman dalam sistem ini — jangan ikut pautan luar daripada URL
const ke = /^[a-z-]+\.html(\?[^#]*)?$/.test(q.get('ke') || '') ? q.get('ke') : 'index.html';
const pergi = window.PBD_PERGI || (u => location.replace(u));
const G = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.500-4.800 7.200l7.700 6C44.400 38.100 47 32 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-7.900-6.200a24 24 0 0 0 0 21.600z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.400-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';

function papar(html) { $('log-isi').innerHTML = html; }
function paparMasuk(ralat) {
    papar(`<p>Guna e-mel yang sama seperti dalam Thumbin.</p>
      <button class="btn google" id="google">${G}Log masuk dengan Google</button>
      <p id="ralat" role="alert">${esc(ralat || '')}</p>
      <label class="semak"><input id="kongsi" type="checkbox"> Komputer kongsi: log keluar apabila pelayar ditutup</label>`);
    /* Ditetapkan SEBELUM butang ditekan: Safari menyekat popup selepas `await`. */
    const P = firebase.auth.Auth.Persistence, tetap = () => firebase.auth().setPersistence($('kongsi').checked ? P.SESSION : P.LOCAL).catch(e => console.warn(e.message));
    $('kongsi').onchange = tetap; tetap();
    $('google').onclick = masuk;
}
function paparHenti(a, tajuk, isi) {
    papar(`<h2>${tajuk}</h2><p class="log-emel">${esc(a.emel)}</p><p>${isi}</p>
      <div class="log-butang"><button class="btn utama" id="lain">Guna akaun lain</button><button class="btn" id="semula">Semak semula</button></div>`);
    $('lain').onclick = async () => { await firebase.auth().signOut(); };
    $('semula').onclick = () => semak(firebase.auth().currentUser);
}

function masuk() {
    const p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    $('google').disabled = true; $('ralat').textContent = '';
    firebase.auth().signInWithPopup(p).catch(e => {
        console.warn(e.code, e.message);
        const m = {
            'auth/popup-closed-by-user': 'Tetingkap Google ditutup sebelum selesai. Cuba lagi.',
            'auth/cancelled-popup-request': 'Tetingkap Google ditutup sebelum selesai. Cuba lagi.',
            'auth/popup-blocked': 'Pelayar menyekat tetingkap Google. Benarkan tetingkap timbul untuk laman ini, kemudian cuba lagi.',
            'auth/network-request-failed': 'Tiada sambungan internet. Cuba lagi.',
            'auth/unauthorized-domain': 'Alamat laman ini belum dibenarkan dalam Firebase. Hubungi pentadbir.',
            'auth/operation-not-allowed': 'Log masuk Google belum dihidupkan. Hubungi pentadbir.',
            'auth/configuration-not-found': 'Log masuk Google belum dihidupkan. Hubungi pentadbir.'
        }[e.code] || 'Log masuk tidak berjaya. Jika anda membuka pautan ini dari WhatsApp atau Telegram, buka semula dalam Chrome atau Safari.';
        paparMasuk(m);
    });
}

async function semak(user) {
    if (!user) { paparMasuk(); return; }
    papar('<p role="status">Menyemak akaun...</p>');
    let a;
    try { a = await pbdBacaAkaun(user); }
    catch (e) { console.error(e); paparHenti({ emel: pbdEmel(user) }, 'Akaun tidak dapat disemak', 'Semak sambungan internet, kemudian tekan "Semak semula".'); return; }
    if (a.keadaan === 'tiada') { paparHenti(a, 'Akaun ini belum dibenarkan', 'Jika anda guru sekolah ini, beritahu pentadbir e-mel di atas. Jika tersalah akaun, pilih akaun lain.'); return; }
    if (a.keadaan === 'tutup') { paparHenti(a, 'Akaun ini sudah ditutup', 'Statusnya tidak aktif dalam Thumbin. Hubungi pentadbir jika ini silap.'); return; }
    pbdTetapkanGuru(a);
    const had = PBD_HAD[ke.split('?')[0]];
    if (had && !had.includes(a.peranan)) {
        papar(`<h2>Halaman itu untuk ${had.includes('penyemak') ? 'penyemak' : 'super admin'} sahaja</h2><p>Anda masuk sebagai ${esc(hurufBesar(a.nama))}, ${esc(PBD_PERANAN[a.peranan].toLowerCase())}.</p>
          <div class="log-butang"><button class="btn utama" id="utama">Ke Kelas saya</button><button class="btn" id="lain">Guna akaun lain</button></div>`);
        $('utama').onclick = () => pergi('index.html'); $('lain').onclick = () => firebase.auth().signOut();
        return;
    }
    if (KESELAMATAN_AKTIF) { pergi(ke); return; }
    papar(`<h2>Log masuk berjaya</h2><p><b>${esc(hurufBesar(a.nama))}</b><br>${esc(PBD_PERANAN[a.peranan])}</p><p>Ini ujian. PBD masih boleh dibuka tanpa log masuk.</p>
      <div class="log-butang"><button class="btn utama" id="utama">Ke Kelas saya</button><button class="btn" id="lain">Uji akaun lain</button></div>`);
    $('utama').onclick = () => pergi('index.html'); $('lain').onclick = () => firebase.auth().signOut();
}
const hurufBesar = s => String(s || '').toLowerCase().replace(/(^|[\s'@/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

firebase.auth().onAuthStateChanged(semak);
})();
