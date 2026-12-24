// ============================================================================
// DAFTAR KELAS — siapa memegang kelas dan subjek mana (mulai sesi 2027), dan siapa
// boleh MENGISI TP. Guru lain boleh melihat sahaja (daftarHak, daftarSekat).
// ----------------------------------------------------------------------------
// Satu dokumen bagi setiap sesi, jadi satu bacaan sudah cukup:
//   kelas_guru/{sesi} = { sesi, guru: { <id>: { nama, kelas: { "EMPAT INTEL|SAINS": 1 } } } }
//
// Disusun ikut GURU, bukan ikut kelas, supaya peraturan Firestore boleh memastikan
// seorang guru hanya mengubah kuncinya sendiri; hanya pentadbir boleh mengubah
// kunci orang lain. ID = 10 aksara SHA-256 e-mel, atau
// "n:<nama>" selagi log masuk belum aktif. E-mel tidak disimpan.
//
// Daftar ini TIDAK menyentuh rekod_pbd. Melepaskan kelas tidak memadam TP.
// Sesi 2026 tidak didaftarkan: senarai lama pada peranti belum tentu betul, dan
// mengunci kelas berdasarkannya akan menghalang guru yang sebenar.
// ============================================================================
const DAFTAR_MULA = 2027;
const daftarAktif = sesi => Number(sesi) >= DAFTAR_MULA;
/* Tetapan pentadbir (config/system_settings.daftar), dibaca bersama dapatkanTahunSemasa():
     awal  sesi yang dibuka untuk pendaftaran sebelum tahun sistem ditukar, '' = ditutup.
           Tiada tetapan: 2027 dibuka semasa sesi 2026.
     had   { "SUBJEK|TAHUN|KELAS": n } bilangan guru bagi satu kelas. '*' = semua.
           Contoh: "ALAM DAN MANUSIA|SATU|*": 2. Peraturan paling khusus menang; tiada = seorang. */
function daftarSesiAwal(kini) {
    const depan = String(+kini + 1), a = _tetapanDaftar.awal;
    return +depan >= DAFTAR_MULA && (a === undefined ? +depan === DAFTAR_MULA : a === depan) ? depan : '';
}
function daftarHad(k) {
    const h = _tetapanDaftar.had || {}, s = DAFTAR_SETARA[k.subjek] || k.subjek;
    return Math.max(1, +(h[[s, k.tahun, k.kelas].join('|')] || h[[s, k.tahun, '*'].join('|')] || h[s + '|*|*']) || 1);
}

/* Satu kelas + satu subjek = SEORANG guru, melainkan pentadbir menaikkan `had`.
   Sains dan Science (DLP) ialah subjek yang sama, begitu juga Matematik dan Mathematics:
   jika tidak, dua guru boleh memegang Sains kelas yang sama melalui dua nama. */
const DAFTAR_SETARA = { 'SCEINCE': 'SAINS', 'MATHEMATICS': 'MATEMATIK' };
const daftarSetara = k => k.tahun + ' ' + k.kelas + '|' + (DAFTAR_SETARA[k.subjek] || k.subjek);
const daftarKunci = k => k.tahun + ' ' + k.kelas + '|' + k.subjek;
function daftarUrai(kunci) { const [fk, subjek] = kunci.split('|'), i = fk.indexOf(' '); return { tahun: fk.slice(0, i), kelas: fk.slice(i + 1), subjek }; }

const guruNama = n => String(n || '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(x => x && !['BIN', 'BINTI', 'BT', 'BTE', 'B'].includes(x)).join(' ');
async function guruId(emel) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(emel.trim().toLowerCase()));
    return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
}
async function daftarSaya(emel, nama) { return { id: emel ? await guruId(emel) : 'n:' + guruNama(nama), nama }; }
/* Kunci "n:" tidak dikira lagi sebaik guru yang sama mendaftar melalui e-mel. */
function daftarSah(guru) {
    const e = new Set(Object.keys(guru).filter(i => !i.startsWith('n:')).map(i => guruNama(guru[i].nama)));
    return Object.fromEntries(Object.entries(guru).filter(([i]) => !i.startsWith('n:') || !e.has(i.slice(2))));
}
function daftarKelasSaya(guru, saya) {
    const g = guru[saya.id] || guru['n:' + guruNama(saya.nama)];
    return g ? Object.keys(g.kelas || {}).map(daftarUrai) : [];
}
const milikSaya = (id, saya) => id === saya.id || id === 'n:' + guruNama(saya.nama);
/* Nama guru LAIN yang memegang kelas ini. */
function daftarPemegang(guru, k, saya) {
    const q = daftarSetara(k);
    return Object.entries(daftarSah(guru)).filter(([id, g]) => (!saya || !milikSaya(id, saya)) && Object.keys(g.kelas || {}).some(x => daftarSetara(daftarUrai(x)) === q)).map(([, g]) => g.nama);
}
const daftarPenuh = (guru, k, saya) => daftarPemegang(guru, k, saya).length >= daftarHad(k);

async function daftarBaca(sesi) {
    const d = await firestoreRetry(() => db.collection('kelas_guru').doc(sesi).get({ source: 'server' }), 2);
    return (d.exists && d.data().guru) || {};
}
/* Transaksi: dua guru yang menekan Simpan serentak tidak boleh mendapat kelas yang sama.
   Kelas yang sudah menjadi milik guru ini sentiasa kekal. → { jadi, tolak } */
function daftarSimpan(sesi, saya, senarai) {
    const ref = db.collection('kelas_guru').doc(sesi);
    return db.runTransaction(async tx => {
        const c = await tx.get(db.collection('config').doc('system_settings')); _tetapanDaftar = (c.exists && c.data().daftar) || {};
        const d = await tx.get(ref), guru = (d.exists && d.data().guru) || {}, ada = new Set(daftarKelasSaya(guru, saya).map(daftarKunci));
        const tolak = senarai.filter(k => !ada.has(daftarKunci(k)) && daftarPenuh(guru, k, saya)).map(k => ({ k, oleh: daftarPemegang(guru, k, saya) }));
        const jadi = senarai.filter(k => !tolak.some(t => t.k === k)), kelas = {};
        jadi.forEach(k => { kelas[daftarKunci(k)] = 1; });
        tx.set(ref, { sesi, guru: { ...guru, [saya.id]: { nama: saya.nama, kelas } }, updatedAt: getTimestamp() });
        return { jadi, tolak };
    });
}
/* Pentadbir: lepaskan satu kelas, atau semua kelas seorang guru (kunci kosong). */
function daftarLepas(sesi, id, kunci) {
    const ref = db.collection('kelas_guru').doc(sesi);
    return db.runTransaction(async tx => {
        const d = await tx.get(ref), guru = (d.exists && d.data().guru) || {}; if (!guru[id]) return;
        const kelas = { ...(guru[id].kelas || {}) };
        if (kunci) delete kelas[kunci]; else Object.keys(kelas).forEach(k => delete kelas[k]);
        tx.set(ref, { sesi, guru: { ...guru, [id]: { ...guru[id], kelas } }, updatedAt: getTimestamp() });
    });
}

// ── Siapa boleh mengisi TP ───────────────────────────────────────────────────
/* SETIAP laluan yang menulis rekod_pbd atas arahan guru MESTI memanggil daftarHak atau
   daftarSekat sejurus sebelum menulis: buku.js, rekod.js, rekod-pbd.js, isipantas.js.
   `nama` = nama guru pada peranti ini, BUKAN nama_guru yang dimuatkan daripada rekod.
   Sesi sebelum 2027 tidak disekat. → { boleh, oleh: [nama], penuh, saya, k } */
async function daftarHak(sesi, fullKelas, subjek, nama) {
    if (!daftarAktif(sesi)) return { boleh: true, oleh: [], penuh: false };
    const a = await pbdSesiLog, k = { ...daftarUrai(fullKelas + '|' + subjek) }, saya = await daftarSaya((a && a.emel) || '', nama || '');
    const guru = await daftarBaca(sesi), oleh = daftarPemegang(guru, k, null);
    return { boleh: daftarKelasSaya(guru, saya).some(x => daftarSetara(x) === daftarSetara(k)), oleh, penuh: oleh.length >= daftarHad(k), saya, k };
}
const daftarMesej = h => h.oleh.length ? 'Lihat sahaja. Hanya ' + h.oleh.map(hurufBesarAwal).join(' dan ') + ' boleh mengisi ' + namaKelas(h.k.tahun, h.k.kelas) + ', ' + namaSubjek(h.k.subjek) + '.'
    : 'Lihat sahaja. ' + namaKelas(h.k.tahun, h.k.kelas) + ', ' + namaSubjek(h.k.subjek) + ' belum didaftarkan. Tambah kelas ini dalam Kelas saya dahulu.';
/* '' jika guru ini boleh mengisi; jika tidak, ayat untuk dipaparkan. */
async function daftarSekat(sesi, fullKelas, subjek, nama) { const h = await daftarHak(sesi, fullKelas, subjek, nama); return h.boleh ? '' : daftarMesej(h); }
/* Tambah satu kelas tanpa menyentuh kelas lain guru itu. → true jika berjaya */
async function daftarTambah(sesi, saya, k) {
    const milik = daftarKelasSaya(await daftarBaca(sesi), saya);
    return !(await daftarSimpan(sesi, saya, milik.concat(k))).tolak.length;
}
/* Pentadbir: `ubah(tetapan)` mengubah salinan terkini dalam transaksi, jadi dua admin tidak saling menimpa. */
function daftarUbahTetapan(ubah) {
    const ref = db.collection('config').doc('system_settings');
    return db.runTransaction(async tx => {
        const d = await tx.get(ref), lama = (d.exists && d.data().daftar) || {}, t = { ...lama, had: { ...(lama.had || {}) } };
        ubah(t); tx.update(ref, { daftar: t, updatedAt: getTimestamp() }); return t;
    }).then(t => { _tetapanDaftar = t; });
}
