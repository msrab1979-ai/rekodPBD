// ============================================================================
// DAFTAR KELAS — siapa memegang kelas dan subjek mana (mulai sesi 2027)
// ----------------------------------------------------------------------------
// Satu dokumen bagi setiap sesi, jadi satu bacaan sudah cukup:
//   kelas_guru/{sesi} = { sesi, guru: { <id>: { nama, kelas: { "EMPAT INTEL|SAINS": 1 } } } }
//
// Disusun ikut GURU, bukan ikut kelas, supaya peraturan Firestore boleh memastikan
// seorang guru hanya mengubah kuncinya sendiri; hanya pentadbir boleh mengubah
// kunci orang lain. ID = 10 aksara SHA-256 e-mel (sama seperti MyClass), atau
// "n:<nama>" selagi log masuk belum aktif. E-mel tidak disimpan.
//
// Daftar ini TIDAK menyentuh rekod_pbd. Melepaskan kelas tidak memadam TP.
// Sesi 2026 tidak didaftarkan: senarai lama pada peranti belum tentu betul, dan
// mengunci kelas berdasarkannya akan menghalang guru yang sebenar.
// ============================================================================
const DAFTAR_MULA = 2027;
const daftarAktif = sesi => Number(sesi) >= DAFTAR_MULA;
/* Dua guru bagi satu kelas memang berlaku dalam tiga subjek ini (jadual waktu 2027:
   23 kelas Pendidikan Islam, 20 kelas PJK, dan setiap kelas Alam dan Manusia: AM + AM2). Subjek lain: seorang. */
const daftarHad = subjek => ['PENDIDIKAN ISLAM', 'PENDIDIKAN JASMANI & KESIHATAN', 'ALAM DAN MANUSIA'].includes(subjek) ? 2 : 1;
const daftarKunci = k => k.tahun + ' ' + k.kelas + '|' + k.subjek;
function daftarUrai(kunci) { const [fk, subjek] = kunci.split('|'), i = fk.indexOf(' '); return { tahun: fk.slice(0, i), kelas: fk.slice(i + 1), subjek }; }

async function daftarSaya(emel, nama) { return { id: emel ? await agihanId(emel) : 'n:' + agihanNama(nama), nama }; }
/* Kunci "n:" tidak dikira lagi sebaik guru yang sama mendaftar melalui e-mel. */
function daftarSah(guru) {
    const e = new Set(Object.keys(guru).filter(i => !i.startsWith('n:')).map(i => agihanNama(guru[i].nama)));
    return Object.fromEntries(Object.entries(guru).filter(([i]) => !i.startsWith('n:') || !e.has(i.slice(2))));
}
function daftarKelasSaya(guru, saya) {
    const g = guru[saya.id] || guru['n:' + agihanNama(saya.nama)];
    return g ? Object.keys(g.kelas || {}).map(daftarUrai) : [];
}
const milikSaya = (id, saya) => id === saya.id || id === 'n:' + agihanNama(saya.nama);
/* Nama guru LAIN yang memegang kelas ini. */
function daftarPemegang(guru, k, saya) {
    const q = daftarKunci(k);
    return Object.entries(daftarSah(guru)).filter(([id, g]) => (!saya || !milikSaya(id, saya)) && (g.kelas || {})[q]).map(([, g]) => g.nama);
}
const daftarPenuh = (guru, k, saya) => daftarPemegang(guru, k, saya).length >= daftarHad(k.subjek);

async function daftarBaca(sesi) {
    const d = await firestoreRetry(() => db.collection('kelas_guru').doc(sesi).get({ source: 'server' }), 2);
    return (d.exists && d.data().guru) || {};
}
/* Transaksi: dua guru yang menekan Simpan serentak tidak boleh mendapat kelas yang sama.
   Kelas yang sudah menjadi milik guru ini sentiasa kekal. → { jadi, tolak } */
function daftarSimpan(sesi, saya, senarai) {
    const ref = db.collection('kelas_guru').doc(sesi);
    return db.runTransaction(async tx => {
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
