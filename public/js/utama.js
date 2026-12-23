// ============================================================================
// KELAS SAYA — halaman utama guru
// ----------------------------------------------------------------------------
// Senarai kelas disimpan pada peranti. Kali pertama, ia dicari daripada rekod
// bertanda nama guru itu. Kemajuan datang daripada kiraan yang disimpan oleh
// buku.html; halaman ini sengaja TIDAK membaca rekod_pbd setiap kali dibuka.
// ============================================================================
(function () {
const $ = id => document.getElementById(id);
let sesi = '', semakan = [];
const senaraiKelas = () => bacaStor('pbd_kelas_saya', []);

function lukisHero() {
    const nama = namaGuruTersimpan(), a = bacaStor('pbd_akhir', null);
    const siapa = nama ? `<p class="siapa">${esc(hurufBesarAwal(nama))}${KESELAMATAN_AKTIF ? '' : '<button class="pautan" data-a="nama">Tukar</button>'}</p>` : '';
    if (a && a.sesi === sesi && senaraiKelas().some(k => samaKelas(k, a))) {
        const n = a.tp.filter(Boolean).length, siap = n === a.tp.length;
        $('hero').innerHTML = `<div>${siapa}<h1>Sambung ${esc(namaKelas(a.tahun, a.kelas))}, ${esc(namaSubjek(a.subjek))}</h1>
            <p dir="auto">${esc(a.kod + ' ' + a.teks)}</p></div>
          <div class="sisi"><div class="kotak" aria-hidden="true">${a.tp.map(v => `<span class="tp${v}"></span>`).join('')}</div>
            <p>${siap ? 'Semua ' + n + ' murid sudah diisi.' : n + ' daripada ' + a.tp.length + ' murid sudah diisi.'}</p>
            <a class="btn emas" href="${esc(pautanBuku(a, { pen: a.pen }))}">Sambung isi rekod</a></div>`;
    } else {
        $('hero').innerHTML = `<div>${siapa}<h1>${nama ? 'Pilih kelas untuk mula merekod' : 'Isi PBD satu kelas dalam satu halaman'}</h1>
          <p>${nama ? 'Buka satu kelas untuk melihat semua topik dan kemahiran, kemudian isi TP terus di situ.' : 'Beritahu nama anda dahulu. Sistem akan cari kelas yang pernah anda rekod.'}</p></div>
          <div class="sisi"><button class="btn emas" data-a="${nama ? 'tambah' : 'nama'}">${nama ? 'Tambah kelas' : 'Masukkan nama saya'}</button></div>`;
    }
}

function lukisSenarai() {
    const maju = bacaStor('pbd_maju', {}), s = senaraiKelas()
        .sort((a, b) => (DARJAH_NO[a.tahun] - DARJAH_NO[b.tahun]) || a.kelas.localeCompare(b.kelas) || a.subjek.localeCompare(b.subjek));
    $('senarai').innerHTML = s.length ? s.map(k => {
        const fk = k.tahun + ' ' + k.kelas, m = maju[[sesi, fk, k.subjek].join('|')];
        const d = semakan.filter(x => x.kelas === fk && x.subjek === k.subjek);
        const baiki = d.find(x => x.status_semak === 'PERLU_BAIKI'), sah = d.filter(x => x.status_semak === 'DISEMAK');
        const st = baiki ? `<span class="oren">Perlu dibaiki, Penilaian ${baiki.penilaian.slice(1)}</span>`
            : sah.length ? `<span class="hijau">Penilaian ${sah.map(x => x.penilaian.slice(1)).sort().join(' dan ')} disahkan</span>` : '';
        const nama = namaKelas(k.tahun, k.kelas) + ', ' + namaSubjek(k.subjek);
        return `<div class="kls"><a href="${esc(pautanBuku(k))}"><span class="n"><b>${esc(nama)}</b>${m ? `<span class="kecil">${m.murid} murid</span>` : ''}</span>
          <span class="m">${m ? `<span class="bar"><i style="width:${m.jum ? m.siap / m.jum * 100 : 0}%"></i></span><span>${m.siap}/${m.jum} kemahiran</span>` : '<span class="kecil">Buka untuk lihat kemajuan</span>'}</span>
          <span class="s">${m ? 'Penilaian ' + m.pen.slice(1) : ''}${st}</span></a>
          <button class="x" data-a="buang" data-k="${esc(JSON.stringify(k))}" aria-label="Buang ${esc(nama)} daripada senarai ini">×</button></div>`;
    }).join('') : '<p class="kecil" style="padding:20px 0">Belum ada kelas dalam senarai ini. Tekan "Tambah kelas atau subjek".</p>';
    const b = semakan.filter(x => x.status_semak === 'PERLU_BAIKI' && s.some(k => k.tahun + ' ' + k.kelas === x.kelas && k.subjek === x.subjek));
    $('amaran').innerHTML = b.map(x => { const k = s.find(z => z.tahun + ' ' + z.kelas === x.kelas && z.subjek === x.subjek);
        return `<div class="nota baiki"><div><b>${esc(namaKelas(k.tahun, k.kelas) + ', ' + namaSubjek(k.subjek))} perlu dibaiki.</b> ${esc(x.catatan_semak || '')}</div><a class="btn awas" href="${esc(pautanBuku(k, { pen: x.penilaian }))}">Baiki sekarang</a></div>`; }).join('');
}
const lukis = () => { lukisHero(); lukisSenarai(); };

/* Sekali sahaja bagi setiap nama: cari kelas daripada rekod bertanda nama itu. */
async function cariKelas(nama) {
    showLoading('Mencari kelas anda...');
    try {
        const snap = await firestoreRetry(() => db.collection('rekod_pbd').where('nama_guru', '==', nama).where('tahun_rekod', '==', sesi).get());
        const awal = senaraiKelas().length;
        snap.forEach(d => { const r = d.data(); if (r.tahun && r.kelas && r.subjek) tambahKelasSaya({ tahun: r.tahun, kelas: r.kelas.replace(r.tahun + ' ', ''), subjek: r.subjek }); });
        const n = senaraiKelas().length - awal;
        showToast(n ? n + ' kelas dijumpai' : 'Tiada rekod atas nama ini. Tambah kelas anda sendiri.', n ? 'success' : 'info');
    } catch (e) { showToast('Tidak dapat mencari kelas: ' + e.message, 'error'); }
    hideLoading();
}

function bukaNama() { $('nama').value = namaGuruTersimpan(); $('d-nama').returnValue = ''; $('d-nama').showModal(); }
$('d-nama').addEventListener('close', async () => {
    const n = $('nama').value.trim().replace(/\s+/g, ' ').toUpperCase();
    if ($('d-nama').returnValue !== 'ok' || !n || n === namaGuruTersimpan()) return;
    // Peranti kongsi: kelas guru sebelum ini tidak patut kekal dalam senarai guru baharu
    if (namaGuruTersimpan() && senaraiKelas().length && confirm('Kosongkan senarai kelas guru sebelum ini pada peranti ini?\n\nRekod PBD tidak terjejas.')) {
        tulisStor('pbd_kelas_saya', []); tulisStor('pbd_akhir', null);
    }
    simpanNamaGuru(n); await cariKelas(n); lukis();
});

async function bukaTambah() {
    showLoading('Memuatkan kelas...');
    try {
        const [peta, sj] = await Promise.all([pbdSenaraiKelas(), firestoreRetry(() => db.collection('subjek').where('aktif', '==', true).get())]);
        const nama = []; sj.forEach(d => nama.push(d.data().subjek));
        const isi = (el, a, papar) => { el.innerHTML = '<option value="">Pilih</option>' + a.map(v => `<option value="${esc(v)}">${esc(papar(v))}</option>`).join(''); };
        isi($('a-subjek'), nama.sort(), namaSubjek);
        isi($('a-tahun'), TAHUN_LIST.filter(t => peta[t]), t => 'Tahun ' + DARJAH_NO[t]);
        const kelas = () => isi($('a-kelas'), peta[$('a-tahun').value] || [], hurufBesarAwal);
        $('a-tahun').onchange = kelas; kelas();
        $('d-tambah').returnValue = ''; $('d-tambah').showModal();
    } catch (e) { showToast('Tidak dapat memuatkan kelas: ' + e.message, 'error'); }
    hideLoading();
}
$('d-tambah').addEventListener('close', () => {
    if ($('d-tambah').returnValue !== 'ok') return;
    tambahKelasSaya({ tahun: $('a-tahun').value, kelas: $('a-kelas').value, subjek: $('a-subjek').value }); lukis();
});

$('tambah').onclick = bukaTambah;
$('keluar').onclick = e => { e.preventDefault(); pbdLogKeluar(); };
document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'nama') bukaNama();
    if (b.dataset.a === 'tambah') bukaTambah();
    if (b.dataset.a === 'buang') { const k = JSON.parse(b.dataset.k);
        tulisStor('pbd_kelas_saya', senaraiKelas().filter(x => !samaKelas(x, k))); lukis();
        showToast('Dibuang daripada senarai pada peranti ini. Rekod PBD tidak dipadam.', 'info'); }
});

pbdSesiLog.then(async () => {
    $('keluar').hidden = !KESELAMATAN_AKTIF;
    try {
        sesi = await dapatkanTahunSemasa(); lukis();
        // Kali pertama log masuk pada peranti ini: cari kelas atas nama akaun
        if (KESELAMATAN_AKTIF && namaGuruTersimpan() && !senaraiKelas().length && bacaStor('pbd_dicari', '') !== namaGuruTersimpan() + sesi) { tulisStor('pbd_dicari', namaGuruTersimpan() + sesi); await cariKelas(namaGuruTersimpan()); lukis(); }
        (await firestoreRetry(() => db.collection('semakan_penilaian').where('tahun_rekod', '==', sesi).get())).forEach(d => semakan.push(d.data()));
        lukis();
    } catch (e) { sesi = sesi || String(new Date().getFullYear()); lukis(); showToast('Sebahagian maklumat tidak dapat dimuatkan: ' + e.message, 'error'); }
});
})();
