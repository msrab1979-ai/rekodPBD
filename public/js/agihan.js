// ============================================================================
// AGIHAN — kelas guru daripada MyClass (jadual waktu, projek Thumbin)
// ----------------------------------------------------------------------------
// Baca SAHAJA dua dokumen awam: myclass/config (sesi) dan myclass/induk (siapa
// mengajar apa). Tiada No. KP di dalamnya. Tidak pernah menulis ke Thumbin.
//
// Guru dikenali melalui e-mel log masuk: ID guru MyClass = 10 aksara pertama
// SHA-256(e-mel). Tanpa log masuk, nama mesti sepadan TEPAT dengan seorang guru.
// Hasilnya hanya CADANGAN: guru menyemak dan menekan Simpan sendiri.
// ============================================================================
const AGIHAN_URL = 'https://firestore.googleapis.com/v1/projects/thumbin-9a08d/databases/(default)/documents/myclass/';
/* Kod MyClass → nama subjek PBD. Senarai dua nama = [kelas DLP, kelas biasa]. */
const AGIHAN_SUBJEK = { BM: 'BAHASA MELAYU', BI: 'BAHASA INGGERIS', MAT: ['MATHEMATICS', 'MATEMATIK'], SN: ['SCEINCE', 'SAINS'], PI: 'PENDIDIKAN ISLAM', MO: 'MORAL',
    JW: 'JAWI', BA: 'BAHASA ARAB', SEJ: 'SEJARAH', PJK: 'PENDIDIKAN JASMANI & KESIHATAN', PJ: 'PENDIDIKAN JASMANI & KESIHATAN', PK: 'PENDIDIKAN JASMANI & KESIHATAN',
    PSV: 'PENDIDIKAN SENI VISUAL', AM: 'ALAM DAN MANUSIA', AM2: 'ALAM DAN MANUSIA', MZ: 'MUZIK', RBT: 'REKA BENTUK TEKNOLOGI' };

/* Tahun 1 KP2027: Pendidikan Jasmani berdiri sendiri; Tahun lain masih PJK. */
const agihanSubjek = (kod, tahun) => kod === 'PJ' && tahun === 1 ? 'PENDIDIKAN JASMANI' : AGIHAN_SUBJEK[kod];

async function agihanBaca(dok) {
    const r = await fetch(AGIHAN_URL + dok, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error('MyClass ' + r.status);
    return JSON.parse((await r.json()).fields.json.stringValue);
}
const agihanNama = n => String(n || '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(x => x && !['BIN', 'BINTI', 'BT', 'BTE', 'B'].includes(x)).join(' ');
async function agihanId(emel) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(emel.trim().toLowerCase()));
    return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
}
/* Untuk pentadbir: { "EMPAT INTEL|SAINS": [{id, nama}] }. Kelas DLP didaftarkan
   di bawah kedua-dua nama subjek supaya mana-mana pilihan guru sepadan. */
function agihanPeta(I) {
    const nama = {}, out = {}; (I.guru || []).forEach(g => { nama[g.id] = g.nama; });
    (I.kelas || []).forEach(k => Object.entries((I.agihan || {})[k.id] || {}).forEach(([kod, g]) => {
        if (!AGIHAN_SUBJEK[kod]) return;
        const fk = TAHUN_LIST[k.tahun - 1] + ' ' + String(k.nama).replace(/^\d\s*/, '').toUpperCase();
        [].concat(agihanSubjek(kod, k.tahun)).forEach(s => { const x = out[fk + '|' + s] = out[fk + '|' + s] || [];
            [].concat(g).forEach(id => { if (nama[id] && !x.some(y => y.id === id)) x.push({ id, nama: nama[id] }); }); });
    }));
    return out;
}
async function agihanIdGuru(guru, emel, nama) {
    if (emel) {
        const id = await agihanId(emel);
        if (guru.some(g => g.id === id)) return id;
    }
    const n = agihanNama(nama), s = n ? guru.filter(g => agihanNama(g.nama) === n) : [];
    return s.length === 1 ? s[0].id : '';
}
/* → [{tahun, kelas, subjek}]. `peta` = kelas PBD; `adaTopik(subjek, tahun)` memilih
   antara nama subjek DLP dan biasa. Sesi MyClass mesti sama dengan sesi PBD. */
async function agihanSaya(sesi, emel, nama, peta, adaTopik) {
    if (String((await agihanBaca('config')).sesi) !== sesi) return [];
    const I = await agihanBaca('induk'), id = await agihanIdGuru(I.guru || [], emel, nama), out = [];
    if (!id) return out;
    for (const k of I.kelas || []) for (const [kod, g] of Object.entries((I.agihan || {})[k.id] || {})) {
        if (![].concat(g).includes(id) || !AGIHAN_SUBJEK[kod]) continue;
        const tahun = TAHUN_LIST[k.tahun - 1], kelas = String(k.nama).replace(/^\d\s*/, '').toUpperCase();
        if (!tahun || !(peta[tahun] || []).includes(kelas)) continue;
        const s = agihanSubjek(kod, k.tahun), calon = Array.isArray(s) ? (k.dlp ? s : [s[1]]) : [s];
        for (const subjek of calon) if (await adaTopik(subjek, tahun)) {
            if (!out.some(x => x.tahun === tahun && x.kelas === kelas && x.subjek === subjek)) out.push({ tahun, kelas, subjek });
            break;
        }
    }
    return out;
}
