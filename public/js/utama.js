// ============================================================================
// KELAS SAYA — halaman utama guru
// ----------------------------------------------------------------------------
// Direka untuk guru yang pertama kali membuka sistem: SATU soalan pada satu masa.
//   belum ada nama  → "Siapa nama anda?"
//   belum ada kelas → subjek, kemudian tanda SEMUA kelas yang diajar
//   sebelum tahun dibuka → bahagian "Kelas anda tahun 2027" (daftarSesiAwal) sahaja; kelas 2026
//                          disorok di sebalik pautan "Buka kelas 2026", senarainya kekal
//   sudah ada kelas → kad kelas; tekan untuk mengisi, atau Buang jika tidak lagi mengajarnya
//
// Senarai kelas disimpan pada peranti. Kali pertama, ia dicari daripada rekod
// bertanda nama guru itu. Kemajuan datang daripada kiraan yang disimpan oleh
// buku.html; halaman ini sengaja TIDAK membaca rekod_pbd setiap kali dibuka.
// ============================================================================
(function () {
const $ = id => document.getElementById(id), pergi = window.PBD_PERGI || (u => { location.href = u; });
let sesi = '', semakan = [], emel = '', tukarNama = false, P = null, memuat = false, sedia = false, admin = true, D = {}, saya = null, depan = '', kelasDepan = [], bukaLama = false;
const senaraiKelas = () => bacaStor('pbd_kelas_saya', []);
const papar = k => namaKelas(k.tahun, k.kelas) + ', ' + namaSubjek(k.subjek);

function lukisTanya() {
    const nama = namaGuruTersimpan(), ada = senaraiKelas().length;
    $('siapa').innerHTML = (nama && !tukarNama ? esc(hurufBesarAwal(nama)) + (KESELAMATAN_AKTIF ? '' : '<button class="pautan" data-a="nama">Tukar nama</button>') : '')
        + (KESELAMATAN_AKTIF ? '<button class="pautan" data-a="keluar">Log keluar</button>' : '');
    if (!nama || tukarNama) {
        $('tanya').innerHTML = `<h1>Siapa nama anda?</h1><p>Nama ini akan tertulis dalam setiap rekod PBD yang anda isi.</p>
          <form id="f-nama"><input id="nama" aria-label="Nama guru" placeholder="Contoh: Aminah binti Yaacob" autocomplete="name" value="${esc(tukarNama ? nama : '')}" required><button class="btn emas">Teruskan</button></form>`;
        $('f-nama').onsubmit = simpanNama;
    } else $('tanya').innerHTML = `<h1>Selamat datang, ${esc(hurufBesarAwal(nama))}</h1><p>${P ? (P.milik.length ? 'Tambah atau buang kelas anda, tahun ' + esc(P.sesi) + '.' : 'Kelas mana yang anda ajar pada tahun ' + esc(P.sesi) + '?') : !depan || (ada && bukaLama) ? 'Tekan kelas untuk mula mengisi PBD.' : kelasDepan.length ? 'Kelas anda untuk tahun ' + esc(depan) + ' sudah didaftarkan.' : 'Daftar kelas anda untuk tahun ' + esc(depan) + '.'}</p>`;
    const kini = !nama || tukarNama ? 0 : 1;
    $('langkah').innerHTML = [KESELAMATAN_AKTIF ? 'Log masuk' : 'Nama guru', 'Pilih kelas', 'Isi TP'].map((t, i) =>
        `<li class="${i < kini ? 'siap' : i === kini ? 'kini' : ''}" ${i === kini ? 'aria-current="step"' : ''}>${t}</li>`).join('');
}

function lukisSenarai() {
    const nama = namaGuruTersimpan(), maju = bacaStor('pbd_maju', {}), a = bacaStor('pbd_akhir', null);
    const akhir = k => a && a.sesi === sesi && samaKelas(k, a) ? 1 : 0;
    const s = senaraiKelas().sort((x, y) => akhir(y) - akhir(x) || (DARJAH_NO[x.tahun] - DARJAH_NO[y.tahun]) || x.kelas.localeCompare(y.kelas) || x.subjek.localeCompare(y.subjek));
    const kad = s.map(k => {
        const fk = k.tahun + ' ' + k.kelas, m = maju[[sesi, fk, k.subjek].join('|')], d = semakan.filter(x => x.kelas === fk && x.subjek === k.subjek);
        const baiki = d.find(x => x.status_semak === 'PERLU_BAIKI'), sah = d.filter(x => x.status_semak === 'DISEMAK').map(x => x.penilaian.slice(1)).sort();
        const n = akhir(k) ? a.tp.filter(Boolean).length : 0, separuh = n && n < a.tp.length;
        const sambung = separuh ? `<span>Kemahiran terakhir: ${n} daripada ${a.tp.length} murid diisi</span>` : '';
        const st = !m ? '<span>Tekan untuk mula</span>'
            : `<span>${m.siap === 0 ? 'Belum ada kemahiran yang siap' : m.siap === m.jum ? '<b class="hijau">Semua kemahiran sudah siap</b>' : m.siap + ' daripada ' + m.jum + ' kemahiran siap'}</span><span class="bar"><i style="width:${m.jum ? m.siap / m.jum * 100 : 0}%"></i></span>${sambung}`;
        return `<div class="kad"><a href="${esc(pautanBuku(k, akhir(k) ? { pen: a.pen } : {}))}">
          <span class="kad-n">${esc(namaKelas(k.tahun, k.kelas))}</span><span class="kad-s">${esc(namaSubjek(k.subjek))}</span>
          <span class="kad-m">${st}${baiki ? `<b class="oren">Penilaian ${baiki.penilaian.slice(1)} perlu dibaiki</b>` : ''}${sah.length ? `<b class="hijau">Penilaian ${sah.join(' dan ')} disahkan</b>` : ''}</span>
          <span class="btn utama">${separuh ? 'Sambung isi PBD' : 'Isi PBD'}</span></a>
          <button class="kad-buang" data-a="buang" data-k="${esc(JSON.stringify(k))}" aria-label="Buang ${esc(papar(k))}">Buang</button></div>`;
    }).join('');
    $('s-lain').hidden = !!P; $('s-admin').hidden = !!P || !admin;
    /* Semasa pendaftaran awal, sesi lama sudah selesai: satu tugas sahaja di skrin ini. */
    const tutup = !nama || tukarNama || !s.length || !!P;
    $('s-kelas').hidden = tutup || (!!depan && !bukaLama);
    $('s-lama').hidden = tutup || !depan; $('b-lama').textContent = (bukaLama ? 'Tutup' : 'Buka') + ' kelas ' + sesi; $('b-lama').setAttribute('aria-expanded', bukaLama);
    $('h-kelas').hidden = !depan; $('h-kelas').textContent = 'Kelas tahun ' + sesi;
    lukisDepan(nama);
    $('senarai').innerHTML = kad + (depan ? '' : '<button class="kad tambah" data-a="tambah"><span aria-hidden="true">+</span>Tambah kelas</button>');
    const b = semakan.filter(x => x.status_semak === 'PERLU_BAIKI' && s.some(k => k.tahun + ' ' + k.kelas === x.kelas && k.subjek === x.subjek));
    $('amaran').innerHTML = b.map(x => { const k = s.find(z => z.tahun + ' ' + z.kelas === x.kelas && z.subjek === x.subjek);
        return `<div class="nota baiki"><div><b>${esc(papar(k))} perlu dibaiki.</b> ${esc(x.catatan_semak || '')}</div><a class="btn awas" href="${esc(pautanBuku(k, { pen: x.penilaian }))}">Baiki sekarang</a></div>`; }).join('');
}
/* Pendaftaran awal: guru menyediakan kelas tahun hadapan sebelum tahun sistem ditukar.
   Hanya daftar pusat ditulis; senarai sesi semasa pada peranti ini tidak disentuh. */
function lukisDepan(nama) {
    const el = $('s-depan'), n = kelasDepan.length; el.hidden = !depan || !nama || tukarNama || !!P; if (el.hidden) return;
    el.innerHTML = `<div class="nota"><div><b>${n ? 'Kelas anda tahun ' + esc(depan) : 'Daftar kelas anda untuk tahun ' + esc(depan)}</b>${n ? `<div class="cip-lihat">${kelasDepan.map(k => `<span>${esc(papar(k))}</span>`).join('')}</div>`
        : '<br>Pilih subjek dan kelas yang anda akan ajar. Kelas yang sudah diambil guru lain tidak boleh dipilih.'}</div><button class="btn ${n ? '' : 'utama'}" data-a="depan">${n ? 'Tambah atau buang' : 'Daftar kelas ' + esc(depan)}</button></div>`;
}
async function muatDepan() {
    depan = daftarSesiAwal(sesi); kelasDepan = [];
    if (!depan || !namaGuruTersimpan()) return;
    try { kelasDepan = daftarKelasSaya(await daftarBaca(depan), await daftarSaya(emel, namaGuruTersimpan())); }
    catch (e) { console.warn('Kelas tahun hadapan:', e.message); }
}
const lukis = () => { lukisTanya(); lukisSenarai(); lukisPilih();
    if (sedia && namaGuruTersimpan() && !tukarNama && !senaraiKelas().length && !depan && !P && !memuat) bukaPilih(); };

/* Daftar pusat ialah punca sebenar mulai 2027: senarai pada peranti ini disamakan
   dengannya, jadi telefon dan komputer guru sentiasa sama. Jika tidak dapat dibaca,
   senarai pada peranti kekal. */
async function selarasDaftar() {
    try {
        saya = await daftarSaya(emel, namaGuruTersimpan()); D = await daftarBaca(sesi);
        const baharu = daftarKelasSaya(D, saya), hilang = bacaStor('pbd_daftar_id', '') === saya.id ? senaraiKelas().filter(k => !baharu.some(x => samaKelas(x, k))) : [];
        tulisStor('pbd_daftar_id', saya.id); tulisStor('pbd_kelas_saya', baharu);
        if (hilang.length) showToast(hilang.map(papar).join('; ') + ' tidak lagi dalam senarai anda', 'info');
    } catch (e) { console.warn('Daftar kelas:', e.message); }
}

/* Sekali sahaja bagi setiap nama: cari kelas daripada rekod bertanda nama itu. */
async function cariKelas(nama) {
    showLoading('Mencari kelas anda...');
    try {
        const snap = await firestoreRetry(() => db.collection('rekod_pbd').where('nama_guru', '==', nama).where('tahun_rekod', '==', sesi).get());
        const awal = senaraiKelas().length;
        snap.forEach(d => { const r = d.data(); if (r.tahun && r.kelas && r.subjek) tambahKelasSaya({ tahun: r.tahun, kelas: r.kelas.replace(r.tahun + ' ', ''), subjek: r.subjek }); });
        const n = senaraiKelas().length - awal;
        if (n && !daftarSesiAwal(sesi)) showToast(n + ' kelas anda dijumpai', 'success');
    } catch (e) { showToast('Tidak dapat mencari kelas: ' + e.message, 'error'); }
    hideLoading();
}

async function simpanNama(e) {
    e.preventDefault();
    const n = $('nama').value.trim().replace(/\s+/g, ' ').toUpperCase(), dulu = namaGuruTersimpan();
    if (!n) return;
    tukarNama = false;
    if (n !== dulu) {
        // Peranti kongsi: kelas guru sebelum ini tidak patut kekal dalam senarai guru baharu
        if (dulu && senaraiKelas().length && !daftarAktif(sesi) && confirm('Kosongkan senarai kelas guru sebelum ini pada peranti ini?\n\nRekod PBD tidak terjejas.')) {
            tulisStor('pbd_kelas_saya', []); tulisStor('pbd_akhir', null);
        }
        simpanNamaGuru(n); if (daftarAktif(sesi)) await selarasDaftar(); else await cariKelas(n);
        await muatDepan();
    }
    lukis();
}

// ── Pilih kelas: satu subjek, tanda semua kelasnya, simpan sekali ────────────
const lain = k => daftarAktif(P.sesi) && saya ? daftarPemegang(D, k, saya).map(hurufBesarAwal).join(' dan ') : '';
const penuh = k => daftarAktif(P.sesi) && !!saya && daftarPenuh(D, k, saya) && !adaDalam(P.milik, k);
const notaTolak = t => `<div class="nota baiki"><div><b>${t.map(k => esc(papar(k)) + ' masih didaftarkan oleh ' + esc(lain(k))).join('. ')}.</b> ${KESELAMATAN_AKTIF ? '' : 'Jika itu nama anda, tekan Tukar nama dan tulis nama yang sama. '}Jika guru itu sudah bertukar, minta pentadbir lepaskan kelas itu.</div></div>`;
const adaDalam = (s, k) => s.some(x => daftarSetara(x) === daftarSetara(k));
const terbanyak = s => { const n = {}; s.forEach(k => { n[k.subjek] = (n[k.subjek] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ''; };
async function bukaPilih(untuk = sesi) {
    memuat = true; showLoading('Memuatkan kelas...');
    try {
        const [peta, sj] = await Promise.all([pbdSenaraiKelas(), pbdSubjekAktif()]);
        const nama = sj.map(s => s.subjek);
        const x = { peta, ada: {}, subjek: nama.sort((a, b) => namaSubjek(a).localeCompare(namaSubjek(b))), pilih: senaraiKelas(), tolak: [], sesi: untuk, milik: [], dlp: {} };
        /* Satu butang bagi Sains dan Matematik: kelas DLP terus mendapat topik bahasa Inggeris. */
        Object.entries(DAFTAR_SETARA).forEach(([v, s]) => { if (nama.includes(v) && nama.includes(s)) x.dlp[s] = v; });
        x.subjek = x.subjek.filter(s => !Object.values(x.dlp).includes(s));
        if (daftarAktif(untuk)) { saya = await daftarSaya(emel, namaGuruTersimpan()); D = await daftarBaca(untuk); }
        if (untuk !== sesi) x.pilih = daftarKelasSaya(D, saya);
        x.milik = x.pilih;
        x.s = terbanyak(x.pilih) || terbanyak(Object.values(bacaStor('pbd_kelas_arkib', {})).flat());
        x.s = DAFTAR_SETARA[x.s] || x.s; if (!x.subjek.includes(x.s)) x.s = '';
        if (x.s) await tahunAda(x, x.s);
        P = x; lukis(); scrollTo(0, 0);
    } catch (e) { showToast('Tidak dapat memuatkan kelas: ' + e.message, 'error'); }
    memuat = false; hideLoading();
}
/* Tahun yang mempunyai topik bagi satu subjek. Tahun tanpa topik ialah jalan mati,
   jadi ia tidak ditawarkan. */
function tahunAda(x, subjek) {
    const ambil = s => pbdTahunAda(s, x.sesi).then(a => new Set(a)).catch(e => { console.warn('Tahun bagi subjek:', e.message); return new Set(TAHUN_LIST); });
    return x.ada[subjek] || (x.ada[subjek] = Promise.all([ambil(subjek), x.dlp[subjek] ? ambil(x.dlp[subjek]) : null]).then(a => (x.ada[subjek].siap = a)));
}
/* Nama subjek sebenar bagi satu kelas, atau '' jika tiada topik. */
function subjekKelas(tahun, kelas) {
    const [biasa, dlp] = P.ada[P.s].siap;
    return dlp && /\(DLP\)/i.test(kelas) && dlp.has(tahun) ? P.dlp[P.s] : biasa.has(tahun) ? P.s : '';
}
function lukisPilih() {
    const el = $('s-pilih'); el.hidden = !P || !namaGuruTersimpan() || tukarNama; if (el.hidden) { el.innerHTML = ''; return; }
    const f = document.activeElement && document.activeElement.dataset.f, n = P.pilih.length, siap = P.s && P.ada[P.s] && P.ada[P.s].siap;
    const kira = s => P.pilih.filter(k => (DAFTAR_SETARA[k.subjek] || k.subjek) === s).length, butang = (a, v, t, on, fid) => `<button class="btn" data-a="${a}" data-v="${esc(v)}" data-f="${esc(fid)}" aria-pressed="${on}">${t}</button>`;
    el.innerHTML = (P.tolak.length ? notaTolak(P.tolak) : '')
        + (n ? `<div class="baris-pilih"><h2>Kelas anda</h2><div class="cip">${P.pilih.map(k => `<button data-a="p-buang" data-k="${esc(JSON.stringify(k))}" aria-label="Buang ${esc(papar(k))}">${esc(papar(k))}<span aria-hidden="true">×</span></button>`).join('')}</div></div>` : '')
        + `<div class="baris-pilih"><h2>${n ? 'Tambah kelas: pilih subjek' : 'Subjek apa yang anda ajar?'}</h2><div role="group" aria-label="Subjek">${P.subjek.map(s => butang('p-subjek', s, esc(namaSubjek(s)) + (kira(s) ? `<i>${kira(s)}</i>` : ''), s === P.s, 's-' + s)).join('')}</div></div>`
        + (P.s ? `<div class="baris-pilih" id="p-kelas"><h2>Kelas mana yang anda ajar ${esc(namaSubjek(P.s))}?</h2><p>Tekan semua kelas anda. Tekan sekali lagi untuk buang.</p>${!siap ? '<p role="status">Memuatkan kelas...</p>'
            : Object.keys(DARJAH_NO).map(t => [t, (P.peta[t] || []).filter(k => subjekKelas(t, k))]).filter(x => x[1].length).map(([t, K]) => `<div class="baris-tahun"><b>Tahun ${DARJAH_NO[t]}</b><div role="group" aria-label="Tahun ${DARJAH_NO[t]}">${K.map(k => butangKelas({ tahun: t, kelas: k, subjek: subjekKelas(t, k) })).join('')}</div></div>`).join('')
              || '<p>Topik untuk subjek ini belum didaftarkan. <a href="daftar-topik.html">Daftar topik</a></p>'}</div>` : '')
        + `<div class="bar-pilih"><span>${n ? n + ' kelas dipilih' : 'Belum ada kelas dipilih'}</span>${senaraiKelas().length || P.sesi !== sesi ? '<button class="btn" data-a="p-batal">Batal</button>' : ''}<button class="btn utama" data-a="p-simpan" ${n || P.milik.length ? '' : 'disabled'}>Simpan</button></div>`;
    const x = f && el.querySelector('[data-f="' + CSS.escape(f) + '"]'); if (x) x.focus({ preventScroll: true });
}
/* Kelas yang sudah penuh tidak boleh ditekan; nama pemegangnya ditunjukkan. */
function butangKelas(k) {
    const on = adaDalam(P.pilih, k), n = lain(k), mati = !on && penuh(k), nama = hurufBesarAwal(k.kelas).replace(/\(dlp\)/i, '(DLP)');
    return `<button class="btn" data-a="p-kelas" data-v="${esc(k.tahun + '|' + k.kelas)}" data-f="${esc(k.tahun + k.kelas)}" aria-pressed="${on}" ${mati ? 'disabled' : ''}><span>${esc(nama)}${n ? `<small>${mati ? '' : 'Bersama '}${esc(n)}</small>` : ''}</span></button>`;
}
const tukarPilih = k => { P.pilih = adaDalam(P.pilih, k) ? P.pilih.filter(x => daftarSetara(x) !== daftarSetara(k)) : P.pilih.concat(k); lukisPilih(); };
async function pilih(a, b) {
    if (a === 'p-batal') { P = null; lukis(); scrollTo(0, 0); }
    if (a === 'p-kelas') { const [tahun, kelas] = b.dataset.v.split('|'); tukarPilih({ tahun, kelas, subjek: subjekKelas(tahun, kelas) }); }
    if (a === 'p-buang') tukarPilih(JSON.parse(b.dataset.k));
    if (a === 'p-simpan') {
        let s = P.pilih, tolak = [];
        const untuk = P.sesi;
        if (daftarAktif(untuk)) {
            b.disabled = true; b.textContent = 'Menyimpan...';
            try { const h = await daftarSimpan(untuk, saya, s); s = h.jadi; tolak = h.tolak.map(t => t.k); if (tolak.length) D = await daftarBaca(untuk); }
            catch (e) { console.error(e); showToast('Tidak dapat disimpan: ' + e.message, 'error'); lukisPilih(); return; }
        }
        if (untuk === sesi) tulisStor('pbd_kelas_saya', s); else kelasDepan = s;
        if (tolak.length) { P.pilih = P.milik = s; P.tolak = tolak; lukis(); scrollTo(0, 0); return; }   // guru lain mendaftar sebentar tadi
        P = null; lukis(); scrollTo(0, 0); showToast(untuk === sesi ? s.length + ' kelas disimpan dalam senarai anda' : s.length + ' kelas didaftarkan untuk tahun ' + untuk, 'success');
        muatSemakan().catch(e => console.warn('Status semakan:', e.message));
    }
    if (a === 'p-subjek') { const x = P; x.s = b.dataset.v; const janji = tahunAda(x, x.s); lukisPilih(); await janji; if (P !== x || x.s !== b.dataset.v) return; lukisPilih();
        $('p-kelas').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
}

/* Buang = keluarkan daripada senarai guru ini sahaja. Rekod PBD tidak disentuh. */
function buangKelas(k) {
    const d = $('d-buang'), draf = bacaStor('pbd_draf_' + sesi + '_' + k.tahun + ' ' + k.kelas + '_' + k.subjek, null);
    $('db-tajuk').textContent = 'Tidak lagi mengajar ' + papar(k) + '?';
    $('db-isi').textContent = 'Kelas ini dibuang daripada senarai anda sahaja. TP murid yang sudah disimpan tidak dipadam.' + (draf ? ' Ada TP yang belum disimpan dalam kelas ini.' : '');
    d.returnValue = ''; d.showModal();
    d.onclose = async () => { if (d.returnValue !== 'ya') return;
        const baki = senaraiKelas().filter(x => !samaKelas(x, k));
        if (daftarAktif(sesi)) try { saya = await daftarSaya(emel, namaGuruTersimpan()); await daftarSimpan(sesi, saya, baki); }
            catch (e) { console.error(e); showToast('Tidak dapat dibuang: ' + e.message, 'error'); return; }
        tulisStor('pbd_kelas_saya', baki); lukis(); showToast(papar(k) + ' dibuang daripada senarai anda', 'info'); };
}

$('laman').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'nama') { tukarNama = true; lukis(); $('nama').focus(); }
    if (b.dataset.a === 'keluar') pbdLogKeluar();
    if (b.dataset.a === 'tambah') bukaPilih();
    if (b.dataset.a === 'depan') bukaPilih(depan);
    if (b.dataset.a === 'lama') { bukaLama = !bukaLama; lukis(); }
    if (b.dataset.a.startsWith('p-')) pilih(b.dataset.a, b);
    if (b.dataset.a === 'buang') buangKelas(JSON.parse(b.dataset.k));
});

/* Status semakan kelas guru ini sahaja. Membaca seluruh sesi boleh mencecah ~1,000
   dokumen setiap kali seorang guru membuka halaman utama. */
const semakanSiap = {};
async function muatSemakan() {
    await Promise.all(senaraiKelas().map(async k => {
        const id = [k.tahun, k.kelas, k.subjek].join('|'); if (semakanSiap[id]) return; semakanSiap[id] = 1;
        try { const s = await statusSemakan(k.tahun + ' ' + k.kelas, k.subjek, sesi); semakan.push(...Object.values(s).filter(Boolean)); }
        catch (e) { delete semakanSiap[id]; throw e; }
    }));
    lukisSenarai();
}

async function mula(akaun) {
    /* Guru biasa tidak perlu melihat pautan yang akan menolaknya. */
    admin = !akaun || akaun.peranan !== 'guru'; emel = (akaun && akaun.emel) || '';
    try {
        sedia = false; P = null; sesi = await dapatkanTahunSemasa(); mulaSesiKelas(sesi); depan = daftarSesiAwal(sesi); lukis();
        if (daftarAktif(sesi)) { if (namaGuruTersimpan()) await selarasDaftar(); }
        // Kali pertama log masuk pada peranti ini: cari kelas atas nama akaun
        else if (KESELAMATAN_AKTIF && namaGuruTersimpan() && !senaraiKelas().length && bacaStor('pbd_dicari', '') !== namaGuruTersimpan() + sesi) { tulisStor('pbd_dicari', namaGuruTersimpan() + sesi); await cariKelas(namaGuruTersimpan()); }
        await muatDepan();
        sedia = true; lukis();
        await muatSemakan();
        if (location.hash === '#tambah' && namaGuruTersimpan()) { history.replaceState(null, '', location.pathname); bukaPilih(depan || sesi); }
    } catch (e) { sesi = sesi || String(new Date().getFullYear()); sedia = true; lukis(); showToast('Sebahagian maklumat tidak dapat dimuatkan: ' + e.message, 'error'); }
}
window.PBD_MULA_UTAMA = mula;
pbdSesiLog.then(mula);
})();
