// Nama paparan + storan peranti yang dikongsi oleh index.html dan buku.html
const DARJAH_NO = { SATU: 1, DUA: 2, TIGA: 3, EMPAT: 4, LIMA: 5, ENAM: 6 };
function hurufBesarAwal(s) { return String(s || '').toLowerCase().replace(/(^|[\s(/&-]['‘’]?)([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase()); }
/* "SCEINCE" ialah ejaan sebenar dalam pangkalan data. Betulkan paparan sahaja. */
function namaSubjek(s) { return s === 'SCEINCE' ? 'Science' : hurufBesarAwal(s).replace(/ Dan /g, ' dan '); }
function namaKelas(tahun, kelas) { return (DARJAH_NO[tahun] || tahun) + ' ' + hurufBesarAwal(kelas); }
function pautanBuku(k, lain) { return 'buku.html?' + new URLSearchParams({ tahun: k.tahun, kelas: k.kelas, subjek: k.subjek, ...lain }); }

function bacaStor(kunci, lalai) { try { return JSON.parse(localStorage.getItem(kunci)) || lalai; } catch (e) { return lalai; } }
function tulisStor(kunci, v) { try { localStorage.setItem(kunci, JSON.stringify(v)); return true; } catch (e) { return false; } }
const samaKelas = (a, b) => a.tahun === b.tahun && a.kelas === b.kelas && a.subjek === b.subjek;
function tambahKelasSaya(k) {
    const s = bacaStor('pbd_kelas_saya', []);
    if (!s.some(x => samaKelas(x, k))) { s.push({ tahun: k.tahun, kelas: k.kelas, subjek: k.subjek }); tulisStor('pbd_kelas_saya', s); }
}
/* Senarai kelas milik satu SESI. Bila sesi bertukar, senarai lama disimpan dalam
   arkib dan guru memilih kelas tahun baharu. Senarai sebelum ciri ini = 2026. */
function mulaSesiKelas(sesi) {
    const dulu = bacaStor('pbd_kelas_sesi', '2026'), arkib = bacaStor('pbd_kelas_arkib', {});
    if (dulu !== sesi) {
        arkib[dulu] = bacaStor('pbd_kelas_saya', []);
        tulisStor('pbd_kelas_arkib', arkib); tulisStor('pbd_kelas_saya', arkib[sesi] || []);
    }
    tulisStor('pbd_kelas_sesi', sesi);
}
