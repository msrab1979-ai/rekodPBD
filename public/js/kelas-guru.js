// ============================================================================
// KELAS GURU — skrin pentadbir: siapa memegang kelas apa, dan melepaskannya
// ----------------------------------------------------------------------------
// Kegunaan utama: guru bertukar tetapi terlupa membuang kelasnya, jadi guru
// pengganti tidak boleh mendaftar.
// ============================================================================
let kgGuru = {}, kgSesi = '', kgCari = '';

async function kgMuat() {
    const el = document.getElementById('kg'); el.innerHTML = '<p role="status">Memuatkan kelas guru...</p>';
    try {
        _janjiSesi = null;                                   // baca tetapan terkini
        const kini = await dapatkanTahunSemasa();
        kgSesi = daftarAktif(kini) ? kini : String(DAFTAR_MULA);
        await ktLukis(kini);
        kgGuru = await daftarBaca(kgSesi);
        kgLukis();
    } catch (e) { console.error(e); el.innerHTML = `<h3>Kelas setiap guru</h3><p>Senarai tidak dapat dibuka. ${esc(e.message)}</p><button class="ag-btn" onclick="kgMuat()">Cuba lagi</button>`; }
}
const kgPapar = kunci => { const k = daftarUrai(kunci); return namaKelas(k.tahun, k.kelas) + ', ' + namaSubjek(k.subjek); };
function kgLukis() {
    const G = Object.entries(daftarSah(kgGuru)).map(([id, g]) => ({ id, g, kelas: Object.keys(g.kelas || {}).sort((a, b) => kgPapar(a).localeCompare(kgPapar(b))).map(q => ({ q })) })).filter(x => x.kelas.length);
    const jum = G.reduce((n, x) => n + x.kelas.length, 0);
    const s = G.filter(x => !kgCari || (x.g.nama + ' ' + x.kelas.map(k => kgPapar(k.q)).join(' ')).toLowerCase().includes(kgCari))
        .sort((a, b) => a.g.nama.localeCompare(b.g.nama));
    document.getElementById('kg').innerHTML = `<h3>Kelas setiap guru, sesi ${esc(kgSesi)}</h3>
      <p>${G.length} guru memegang ${jum} kelas dan subjek. Jika guru sudah bertukar, lepaskan kelasnya supaya guru lain boleh mendaftar. TP murid tidak dipadam.</p>
      <input id="kg-cari" type="search" placeholder="Cari nama guru atau kelas" aria-label="Cari nama guru atau kelas" value="${esc(kgCari)}">
      <div>${s.map(x => `<div class="kg-guru"><div class="kg-atas"><b>${esc(hurufBesarAwal(x.g.nama))}</b><button class="ag-btn bahaya" data-id="${esc(x.id)}">Lepaskan semua (${x.kelas.length})</button></div>
        <ul>${x.kelas.map(k => `<li><div><b>${esc(kgPapar(k.q))}</b></div><button class="ag-btn" data-id="${esc(x.id)}" data-q="${esc(k.q)}" aria-label="Lepaskan ${esc(kgPapar(k.q))} daripada ${esc(x.g.nama)}">Lepaskan</button></li>`).join('')}</ul></div>`).join('') || `<p class="kg-kosong">${G.length ? 'Tiada guru atau kelas sepadan.' : 'Belum ada guru mendaftar kelas.'}</p>`}</div>
      <dialog id="kg-tanya" aria-labelledby="kg-tajuk"><form method="dialog"><h3 id="kg-tajuk"></h3><p id="kg-isi"></p><div class="kg-butang"><button class="ag-btn" value="">Batal</button><button class="ag-btn bahaya penuh" value="ya">Lepaskan</button></div></form></dialog>`;
    const c = document.getElementById('kg-cari');
    c.oninput = () => { kgCari = c.value.trim().toLowerCase(); kgLukis(); const y = document.getElementById('kg-cari'); y.focus(); y.setSelectionRange(y.value.length, y.value.length); };
    document.querySelectorAll('#kg [data-id]').forEach(b => { b.onclick = () => kgLepas(b.dataset.id, b.dataset.q || ''); });
}
function kgLepas(id, q) {
    const d = document.getElementById('kg-tanya'), nama = hurufBesarAwal(kgGuru[id].nama), n = Object.keys(kgGuru[id].kelas).length;
    document.getElementById('kg-tajuk').textContent = q ? 'Lepaskan ' + kgPapar(q) + ' daripada ' + nama + '?' : 'Lepaskan semua ' + n + ' kelas ' + nama + '?';
    document.getElementById('kg-isi').textContent = 'Guru lain boleh mendaftar selepas ini. TP murid yang sudah disimpan tidak dipadam.';
    d.returnValue = ''; d.showModal();
    d.onclose = async () => {
        if (d.returnValue !== 'ya') return;
        try { await daftarLepas(kgSesi, id, q); kgGuru = await daftarBaca(kgSesi); showToast(q ? kgPapar(q) + ' sudah dilepaskan' : n + ' kelas ' + nama + ' sudah dilepaskan', 'success'); }
        catch (e) { console.error(e); showToast('Tidak dapat dilepaskan: ' + e.message, 'error'); }
        kgLukis();
    };
}

// ── Tetapan pendaftaran: buka awal, dan kelas yang diajar lebih daripada seorang guru ──
let ktKini = '', ktSubjek = [], ktKelas = {}, ktP = { s: '', t: '*', k: '*' };
async function ktLukis(kini) {
    if (!document.getElementById('kt')) return;
    ktKini = kini; ktKelas = await pbdSenaraiKelas();
    ktSubjek = (await pbdSubjekAktif()).map(s => s.subjek).filter(s => !DAFTAR_SETARA[s]).sort((a, b) => namaSubjek(a).localeCompare(namaSubjek(b)));
    ktPapar();
}
const ktNama = q => { const [s, t, k] = q.split('|'); return [namaSubjek(s), t === '*' ? 'Semua Tahun' : k === '*' ? 'Tahun ' + DARJAH_NO[t] + ', semua kelas' : namaKelas(t, k)]; };
function ktPapar() {
    const el = document.getElementById('kt'), depan = String(+ktKini + 1), had = Object.entries(_tetapanDaftar.had || {}).sort((a, b) => ktNama(a[0]).join().localeCompare(ktNama(b[0]).join()));
    const pilih = (id, L, v) => `<select id="${id}">${L.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
    el.innerHTML = `<h3>Pendaftaran kelas</h3><p>Guru memilih kelasnya sendiri di halaman utama. Hanya guru yang mendaftar boleh mengisi TP kelas itu; guru lain boleh melihat sahaja.</p>
      ${+depan >= DAFTAR_MULA ? `<label class="kt-awal">Guru boleh mendaftar kelas tahun ${depan} sekarang${pilih('kt-awal', [[depan, 'Ya, dibuka'], ['', 'Tidak, ditutup']], daftarSesiAwal(ktKini))}</label>` : ''}
      <h4>Kelas yang ada lebih daripada seorang guru</h4><p>Setiap kelas dan subjek dipegang seorang guru, kecuali yang anda tambah di sini.</p>
      <form id="kt-borang"><label>Subjek${pilih('kt-s', [['', 'Pilih subjek'], ...ktSubjek.map(s => [s, namaSubjek(s)])], ktP.s)}</label>
        <label>Tahun${pilih('kt-t', [['*', 'Semua Tahun'], ...TAHUN_LIST.map(t => [t, 'Tahun ' + DARJAH_NO[t]])], ktP.t)}</label>
        <label>Kelas${pilih('kt-k', [['*', 'Semua kelas'], ...(ktKelas[ktP.t] || []).map(k => [k, namaKelas(ktP.t, k)])], ktP.k)}</label>
        <label>Bilangan guru${pilih('kt-n', [2, 3, 4, 1].map(n => [String(n), n + ' guru']), '2')}</label><button class="ag-btn utama">Tambah</button></form>
      <ul class="kt-had">${had.map(([q, n]) => { const [a, b] = ktNama(q); return `<li><div><b>${esc(a)}</b><span>${esc(b)}</span></div><strong>${n} guru</strong><button class="ag-btn" data-buang="${esc(q)}" aria-label="Buang ${esc(a + ', ' + b)}">Buang</button></li>`; }).join('') || '<li class="kg-kosong">Belum ada. Semua kelas seorang guru.</li>'}</ul>`;
    const g = id => document.getElementById(id);
    if (g('kt-awal')) g('kt-awal').onchange = e => ktSimpan(t => { t.awal = e.target.value; }, e.target.value ? 'Pendaftaran ' + depan + ' dibuka' : 'Pendaftaran ' + depan + ' ditutup');
    g('kt-s').onchange = e => { ktP.s = e.target.value; };
    g('kt-t').onchange = e => { ktP.t = e.target.value; ktP.k = '*'; ktPapar(); g('kt-t').focus(); };
    g('kt-k').onchange = e => { ktP.k = e.target.value; };
    g('kt-borang').onsubmit = e => { e.preventDefault();
        if (!ktP.s) { showToast('Pilih subjek dahulu', 'error'); g('kt-s').focus(); return; }
        const q = [ktP.s, ktP.t, ktP.k].join('|'), n = +g('kt-n').value; ktSimpan(t => { t.had[q] = n; }, ktNama(q).join(', ') + ': ' + n + ' guru'); };
    el.querySelectorAll('[data-buang]').forEach(b => { b.onclick = () => ktSimpan(t => { delete t.had[b.dataset.buang]; }, 'Sudah dibuang. Guru yang sudah mendaftar kekal.'); });
}
async function ktSimpan(ubah, mesej) {
    document.querySelectorAll('#kt button, #kt select').forEach(x => { x.disabled = true; });
    try { await daftarUbahTetapan(ubah); showToast(mesej, 'success'); } catch (e) { console.error(e); showToast('Tidak dapat disimpan: ' + e.message, 'error'); }
    ktPapar();
}
