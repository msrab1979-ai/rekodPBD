// ============================================================================
// KELAS GURU — skrin pentadbir: siapa memegang kelas apa, dan melepaskannya
// ----------------------------------------------------------------------------
// Kegunaan utama: guru bertukar tetapi terlupa membuang kelasnya, jadi guru
// pengganti tidak boleh mendaftar. Baris yang bercanggah dengan jadual waktu
// MyClass ditanda dan diletakkan di atas.
// ============================================================================
let kgGuru = {}, kgSesi = '', kgCari = '', kgJadual = null;

async function kgMuat() {
    const el = document.getElementById('kg'); el.innerHTML = '<p role="status">Memuatkan kelas guru...</p>';
    try {
        kgSesi = await dapatkanTahunSemasa();
        if (!daftarAktif(kgSesi)) { el.innerHTML = `<h3>Kelas setiap guru</h3><p>Pendaftaran kelas bermula sesi ${DAFTAR_MULA}. Selepas tahun sistem ditukar, setiap kelas yang didaftarkan guru muncul di sini dan boleh dilepaskan.</p>`; return; }
        kgGuru = await daftarBaca(kgSesi);
        try { kgJadual = String((await agihanBaca('config')).sesi) === kgSesi ? agihanPeta(await agihanBaca('induk')) : null; } catch (e) { kgJadual = null; console.warn('Jadual waktu:', e.message); }
        kgLukis();
    } catch (e) { console.error(e); el.innerHTML = `<h3>Kelas setiap guru</h3><p>Senarai tidak dapat dibuka. ${esc(e.message)}</p><button class="ag-btn" onclick="kgMuat()">Cuba lagi</button>`; }
}
/* Guru lain yang sepatutnya mengajar kelas ini menurut jadual waktu, atau ''. */
function kgCanggah(id, g, kunci) {
    const p = kgJadual && kgJadual[kunci]; if (!p || !p.length) return '';
    return p.some(x => x.id === id || agihanNama(x.nama) === agihanNama(g.nama)) ? '' : p.map(x => hurufBesarAwal(x.nama)).join(' dan ');
}
const kgPapar = kunci => { const k = daftarUrai(kunci); return namaKelas(k.tahun, k.kelas) + ', ' + namaSubjek(k.subjek); };
function kgLukis() {
    const G = Object.entries(daftarSah(kgGuru)).map(([id, g]) => ({ id, g, kelas: Object.keys(g.kelas || {}).sort((a, b) => kgPapar(a).localeCompare(kgPapar(b))).map(q => ({ q, lain: kgCanggah(id, g, q) })) })).filter(x => x.kelas.length);
    const jum = G.reduce((n, x) => n + x.kelas.length, 0), silap = G.reduce((n, x) => n + x.kelas.filter(k => k.lain).length, 0);
    const s = G.filter(x => !kgCari || (x.g.nama + ' ' + x.kelas.map(k => kgPapar(k.q)).join(' ')).toLowerCase().includes(kgCari))
        .sort((a, b) => b.kelas.some(k => k.lain) - a.kelas.some(k => k.lain) || a.g.nama.localeCompare(b.g.nama));
    document.getElementById('kg').innerHTML = `<h3>Kelas setiap guru, sesi ${esc(kgSesi)}</h3>
      <p>${G.length} guru memegang ${jum} kelas dan subjek. Jika guru sudah bertukar, lepaskan kelasnya supaya guru lain boleh mendaftar. TP murid tidak dipadam.</p>
      ${silap ? `<div class="ag-nota"><p><b>${silap} kelas tidak sepadan dengan jadual waktu.</b> Semak yang bertanda oren di bawah.</p></div>` : ''}
      <input id="kg-cari" type="search" placeholder="Cari nama guru atau kelas" aria-label="Cari nama guru atau kelas" value="${esc(kgCari)}">
      <div>${s.map(x => `<div class="kg-guru"><div class="kg-atas"><b>${esc(hurufBesarAwal(x.g.nama))}</b><button class="ag-btn bahaya" data-id="${esc(x.id)}">Lepaskan semua (${x.kelas.length})</button></div>
        <ul>${x.kelas.map(k => `<li class="${k.lain ? 'silap' : ''}"><div><b>${esc(kgPapar(k.q))}</b>${k.lain ? `<span>Jadual waktu: ${esc(k.lain)}</span>` : ''}</div><button class="ag-btn" data-id="${esc(x.id)}" data-q="${esc(k.q)}" aria-label="Lepaskan ${esc(kgPapar(k.q))} daripada ${esc(x.g.nama)}">Lepaskan</button></li>`).join('')}</ul></div>`).join('') || `<p class="kg-kosong">${G.length ? 'Tiada guru atau kelas sepadan.' : 'Belum ada guru mendaftar kelas.'}</p>`}</div>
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
