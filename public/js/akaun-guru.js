// ============================================================================
// AKAUN GURU — salin senarai staf Thumbin ke koleksi `pengguna`
// ----------------------------------------------------------------------------
// Thumbin (projek thumbin-9a08d) ialah SATU-SATUNYA tempat staf didaftar atau
// ditutup. Di sini pentadbir hanya memilih peranan dalam PBD.
//
// Kenapa perlu disalin: peraturan Firestore hanya boleh membaca pangkalan data
// projeknya sendiri, jadi PBD tidak dapat bertanya terus kepada Thumbin.
//
// Koleksi yang dibaca ialah `profil` (nama, status, adaPin), BUKAN `users`:
// No. KP, PIN dan peranti staf tidak pernah sampai ke pelayar ini. Tiada apa-apa
// ditulis ke Thumbin. Sambungannya tidak disimpan selepas senarai dibaca.
// ============================================================================
const AG_THUMBIN = {
    apiKey: 'AIzaSyD4cdf67VAdYp4dyeGOdYP8rmlYWas80F8',
    authDomain: 'thumbin-9a08d.firebaseapp.com',
    projectId: 'thumbin-9a08d',
    appId: '1:145474704887:web:d1571de6d32d33279f0af2'
};
let agSenarai = [], agApp = null, agCari = '';

/* Fungsi tulen: senarai Thumbin + senarai PBD → senarai baharu yang belum disimpan. */
function agBinaPelan(profil, pengguna, saya) {
    const lama = {}; pengguna.forEach(p => { lama[p.emel] = p; });
    const T = {}; profil.forEach(p => { const e = String(p.emel || '').trim().toLowerCase(); if (e.includes('@')) T[e] = p; });
    const nT = Object.keys(T).length, aktif = pengguna.filter(p => p.status === 'aktif').length;
    /* Bacaan separuh jalan akan menutup akaun semua orang. */
    if (!nT || nT < aktif / 2) return { ralat: `Thumbin hanya memulangkan ${nT} staf sedangkan PBD ada ${aktif} akaun aktif. Tiada apa-apa diubah.` };
    const nama = s => String(s || '').trim().replace(/\s+/g, ' ').toUpperCase();
    const out = Object.keys(T).map(emel => {
        const o = lama[emel], status = T[emel].status === 'aktif' ? 'aktif' : 'tutup';
        if (!o) return status === 'aktif' ? { emel, nama: nama(T[emel].nama), peranan: 'tiada', status, tanda: 'baharu', asal: null } : null;
        const b = { emel, nama: nama(T[emel].nama) || o.nama, peranan: o.peranan, status, asal: o };
        b.tanda = o.status !== status ? (status === 'aktif' ? 'buka' : 'tutup') : o.nama !== b.nama ? 'nama' : '';
        return b;
    }).filter(Boolean);
    pengguna.filter(p => !T[p.emel]).forEach(p => out.push({ ...p, status: 'tutup', asal: p, tanda: p.status === 'aktif' ? 'tutup' : '' }));
    /* Pentadbir tidak boleh mengunci dirinya sendiri keluar. */
    out.forEach(p => { if (p.emel === saya && p.status !== 'aktif') { p.status = 'aktif'; p.tanda = ''; } });
    return { senarai: out };
}
const agBerubah = p => !p.asal || p.asal.nama !== p.nama || p.asal.peranan !== p.peranan || p.asal.status !== p.status;

async function agMuat() {
    const kotak = document.getElementById('ag'), u = firebase.auth().currentUser;
    if (!u) {
        kotak.innerHTML = '<p>Log masuk dengan akaun Google pentadbir untuk mengurus akaun guru.</p><button class="ag-btn utama" id="ag-masuk">Log masuk dengan Google</button>';
        document.getElementById('ag-masuk').onclick = () => { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
            firebase.auth().signInWithPopup(p).then(agMuat).catch(e => showToast('Log masuk tidak berjaya: ' + (e.code || e.message), 'error')); };
        return;
    }
    kotak.innerHTML = '<p role="status">Memuatkan senarai...</p>';
    try {
        const a = await pbdBacaAkaun(u);
        if (a.peranan !== 'admin' || a.keadaan !== 'ok') { kotak.innerHTML = `<p><b>${esc(a.emel)}</b> bukan akaun pentadbir.</p><button class="ag-btn" id="ag-lain">Guna akaun lain</button>`;
            document.getElementById('ag-lain').onclick = () => firebase.auth().signOut().then(agMuat); return; }
        const s = await db.collection('pengguna').get(); agSenarai = [];
        s.forEach(d => { const p = { nama: '', peranan: 'tiada', status: 'aktif', ...d.data(), emel: d.id }; agSenarai.push({ ...p, asal: p, tanda: '' }); });
        /* Disediakan sekarang supaya popup terbuka terus dari klik (Safari). */
        if (!agApp) { agApp = firebase.initializeApp(AG_THUMBIN, 'thumbin'); agApp.auth().setPersistence(firebase.auth.Auth.Persistence.NONE); }
        agLukis();
    } catch (e) { console.error(e); kotak.innerHTML = `<p>Senarai tidak dapat dibuka. ${esc(e.message)}</p>`; }
}

function agLukis() {
    const saya = pbdEmel(firebase.auth().currentUser), kira = r => agSenarai.filter(p => p.status === 'aktif' && p.peranan === r).length;
    const ubah = agSenarai.filter(agBerubah).length, t = x => agSenarai.filter(p => p.tanda === x), B = t('baharu'), H = [...t('tutup')], N = t('nama').length + t('buka').length;
    const urut = { baharu: 0, tutup: 1, buka: 2, nama: 3, '': 4 }, pr = { admin: 0, penyemak: 1, guru: 2, tiada: 3 };
    const s = agSenarai.filter(p => !agCari || (p.nama + ' ' + p.emel).toLowerCase().includes(agCari))
        .sort((a, b) => urut[a.tanda] - urut[b.tanda] || (a.status > b.status) - (a.status < b.status) || pr[a.asal ? a.asal.peranan : 'tiada'] - pr[b.asal ? b.asal.peranan : 'tiada'] || a.nama.localeCompare(b.nama));
    const L = { baharu: 'Baharu', tutup: 'Tidak lagi aktif di Thumbin', buka: 'Aktif semula', nama: 'Nama berubah' };
    document.getElementById('ag').innerHTML = `
      <div class="ag-atas"><div><h3>Siapa boleh masuk PBD</h3><p>${kira('guru')} guru, ${kira('penyemak')} penyemak, ${kira('admin')} pentadbir. Nama dan status datang dari Thumbin.</p></div>
        <button class="ag-btn" id="ag-selaras">Semak senarai Thumbin</button></div>
      ${B.length || H.length || N ? `<div class="ag-nota"><p>${[B.length && `<b>${B.length} staf baharu</b>, belum ada akses`, H.length && `<b>${H.length} akaun akan ditutup</b>`, N && `${N} butiran dikemas kini`].filter(Boolean).join('. ')}.</p>
        ${B.some(p => p.peranan === 'tiada') ? '<button class="ag-btn" id="ag-semua">Jadikan semua yang baharu Guru</button>' : ''}</div>` : ''}
      <input id="ag-cari" type="search" placeholder="Cari nama atau e-mel" aria-label="Cari nama atau e-mel" value="${esc(agCari)}">
      <div class="ag-senarai">${s.map(p => `<div class="ag-baris ${p.status === 'tutup' ? 'tutup' : ''}"><div><b>${esc(p.nama || '(tiada nama)')}</b><span>${esc(p.emel)}</span></div>
        <span class="ag-tanda ${p.tanda}">${L[p.tanda] || (p.status === 'tutup' ? 'Ditutup' : '')}</span>
        <select data-e="${esc(p.emel)}" aria-label="Peranan ${esc(p.nama)}" ${p.status === 'tutup' || p.emel === saya ? 'disabled' : ''}>${Object.entries(PBD_PERANAN).map(([k, v]) => `<option value="${k}" ${p.peranan === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`).join('') || '<p>Tiada staf sepadan. Tekan "Semak senarai Thumbin" jika senarai masih kosong.</p>'}</div>
      <div class="ag-kaki"><span>${ubah ? ubah + ' perubahan belum disimpan' : 'Tiada perubahan'}</span><button class="ag-btn utama" id="ag-simpan" ${ubah ? '' : 'disabled'}>Simpan</button></div>`;
    const el = i => document.getElementById(i);
    el('ag-selaras').onclick = agSelaras; el('ag-simpan').onclick = agSimpan;
    if (el('ag-semua')) el('ag-semua').onclick = () => { B.forEach(p => { p.peranan = 'guru'; }); agLukis(); };
    el('ag-cari').oninput = e => { agCari = e.target.value.trim().toLowerCase(); agLukis(); const c = el('ag-cari'); c.focus(); c.setSelectionRange(c.value.length, c.value.length); };
    el('ag').querySelectorAll('select').forEach(x => x.onchange = () => { agSenarai.find(p => p.emel === x.dataset.e).peranan = x.value; const f = x.dataset.e; agLukis(); const y = document.querySelector(`#ag select[data-e="${CSS.escape(f)}"]`); if (y) y.focus(); });
}

async function agSelaras() {
    const b = document.getElementById('ag-selaras'), saya = pbdEmel(firebase.auth().currentUser), A = agApp.auth();
    b.disabled = true; b.textContent = 'Membaca Thumbin...';
    try {
        const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ login_hint: saya });
        await A.signInWithPopup(p);
        const snap = await agApp.firestore().collection('profil').get({ source: 'server' }), profil = [];
        snap.forEach(d => profil.push({ emel: d.id, nama: d.data().nama, status: d.data().status }));
        /* Peranan yang sudah ditukar tetapi belum disimpan tidak hilang. */
        const belum = {}; agSenarai.forEach(x => { if (agBerubah(x)) belum[x.emel] = x.peranan; });
        const P = agBinaPelan(profil, agSenarai.filter(x => x.asal).map(x => x.asal), saya);
        if (P.ralat) { showToast(P.ralat, 'error'); return; }
        agSenarai = P.senarai; agSenarai.forEach(x => { if (belum[x.emel]) x.peranan = belum[x.emel]; });
        if (!agSenarai.some(agBerubah)) showToast('Senarai sudah sama dengan Thumbin.', 'success');
    } catch (e) {
        console.warn(e.code, e.message);
        showToast({ 'permission-denied': 'Akaun ini bukan pentadbir Thumbin.', 'auth/popup-closed-by-user': 'Tetingkap Google ditutup sebelum selesai.',
            'auth/popup-blocked': 'Pelayar menyekat tetingkap Google. Benarkan tetingkap timbul, kemudian cuba lagi.',
            'auth/unauthorized-domain': 'Alamat PBD belum dibenarkan dalam Firebase Thumbin.' }[e.code] || 'Thumbin tidak dapat dibaca: ' + e.message, 'error');
    } finally { A.signOut().catch(() => {}); agLukis(); }
}

async function agSimpan() {
    const u = agSenarai.filter(agBerubah); if (!u.length) return;
    const b = document.getElementById('ag-simpan'); b.disabled = true; b.textContent = 'Menyimpan...';
    try {
        for (let i = 0; i < u.length; i += 200) {
            const batch = db.batch();
            u.slice(i, i + 200).forEach(p => batch.set(db.collection('pengguna').doc(p.emel), { nama: p.nama, peranan: p.peranan, status: p.status, dikemas: getTimestamp() }));
            await batch.commit();
        }
        u.forEach(p => { p.asal = { emel: p.emel, nama: p.nama, peranan: p.peranan, status: p.status }; p.tanda = ''; });
        showToast(u.length + ' akaun disimpan', 'success');
    } catch (e) { console.error(e); showToast('Tidak dapat disimpan: ' + e.message, 'error'); }
    agLukis();
}
