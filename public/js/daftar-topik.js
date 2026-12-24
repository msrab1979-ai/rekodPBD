// ============================================================================
// TOPIK DAN KEMAHIRAN — guru membetulkan, menambah, menyorok
// ----------------------------------------------------------------------------
// Rekod PBD dipadankan dengan kemahiran melalui NAMANYA (rekod_pbd.sub_topik), bukan
// ID. Jadi menukar nama kemahiran MESTI menukar nama yang sama dalam rekod sedia ada,
// dalam batch yang sama; jika tidak, TP yang sudah diisi hilang daripada Buku Rekod.
// TP, tarikh, catatan dan nama guru dalam rekod tidak disentuh.
//
// Kemahiran rasmi KPM (medan `teks_asal`) tidak boleh dibuang, hanya disorok, dan ayat
// asalnya boleh dikembalikan. Kemahiran yang sudah ada rekod juga tidak boleh dibuang.
// ============================================================================
(function () {
const $ = id => document.getElementById(id);
const T = { subjek: '', tahun: '', sesi: '', kini: '', semua: [], senarai: [], edit: null, buka: new Set(), sibuk: false };
const urut = (a, b) => (a.urutan || 0) - (b.urutan || 0);
const kemas = s => String(s || '').replace(/\s+/g, ' ').trim();
const kodAwal = s => (kemas(s).match(/^[PKA]?\d+(?:\.\d+)+/) || [''])[0];
const col = () => db.collection('topik_pembelajaran');
const sukatan = () => sukatanSesi(T.tahun, T.sesi);
const siapa = () => namaGuruTersimpan() || 'Guru';
const cari = id => T.senarai.find(t => t.id === id);
const nomTahun = () => DARJAH_NO[T.tahun];

function tanya(tajuk, teks, ya) {
    $('dt-d-tajuk').textContent = tajuk; $('dt-d-teks').textContent = teks; $('dt-d-ya').textContent = ya;
    const d = $('dt-dialog'); d.returnValue = ''; d.showModal();
    return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'ya'), { once: true }));
}

// ── Muat ─────────────────────────────────────────────────────────────────────
async function mula() {
    showLoading('Memuatkan...');
    try {
        T.kini = T.sesi = await dapatkanTahunSemasa();
        const q = new URLSearchParams(location.search), k = bacaStor('pbd_kelas_saya', [])[0] || {};
        T.semua = await pbdSubjekAktif();
        const nama = T.semua.map(s => s.subjek).sort((a, b) => namaSubjek(a).localeCompare(namaSubjek(b)));
        nama.forEach(s => $('dt-subjek').add(new Option(namaSubjek(s), s)));
        TAHUN_LIST.forEach(t => $('dt-tahun').add(new Option('Tahun ' + DARJAH_NO[t], t)));
        T.subjek = [q.get('subjek'), k.subjek].find(s => nama.includes(s)) || '';
        T.tahun = [q.get('tahun'), k.tahun].find(t => TAHUN_LIST.includes(t)) || '';
        $('dt-subjek').value = T.subjek; $('dt-tahun').value = T.tahun;
        await muat();
    } catch (e) { ralat('Tidak dapat memuatkan topik', e); }
    hideLoading();
}
/* Sentiasa daripada pelayan: guru tidak patut membetulkan salinan lama. */
async function muat() {
    T.edit = null; T.senarai = []; lukisSukatan();
    if (!T.subjek || !T.tahun) { lukis(); return; }
    const pilihan = [T.subjek, T.tahun, T.sesi].join();
    const snap = await firestoreRetry(() => col().where('subjek', '==', T.subjek).where('tahun', '==', T.tahun).get({ source: 'server' }));
    if (pilihan !== [T.subjek, T.tahun, T.sesi].join()) return;      // guru sudah menukar pilihan
    const s = sukatan(); snap.forEach(d => { const x = { ...d.data(), id: d.id }; if ((x.sesi_mula || 0) === s) T.senarai.push(x); });
    lukis();
}
const ralat = (m, e) => { console.error(e); showToast(m + ': ' + e.message, 'error'); };

// ── Lukis ────────────────────────────────────────────────────────────────────
function lukisSukatan() {
    const m = SUKATAN_BAHARU[T.tahun];
    $('dt-sukatan').innerHTML = !m ? '' : [[String(m - 1), 'Sukatan lama (hingga ' + (m - 1) + ')'], [String(Math.max(m, T.kini)), 'KP2027 (mulai ' + m + ')']]
        .map(([v, t]) => `<button type="button" class="btn" data-sesi="${v}" aria-pressed="${sukatanSesi(T.tahun, v) === sukatan()}">${t}</button>`).join('');
}
const kotak = (nilai, asal, label) => `<div class="dt-edit"><label>${label}<textarea id="dt-teks" rows="2" maxlength="600">${esc(nilai)}</textarea></label>
    ${asal && asal !== nilai ? `<p class="kecil">Ayat asal KPM: ${esc(asal)} <button type="button" class="pautan" data-a="asal">Guna ayat asal</button></p>` : ''}
    <div class="dt-butang"><button class="btn utama" data-a="simpan">Simpan</button><button class="btn" data-a="batal">Batal</button></div></div>`;
function barisHTML(x) {
    if (T.edit && T.edit.id === x.id) return `<li>${kotak(x.topik_pembelajaran, x.teks_asal, 'Ayat kemahiran')}</li>`;
    const ubah = x.teks_asal && x.teks_asal !== x.topik_pembelajaran, off = x.aktif === false;
    return `<li class="${off ? 'sorok' : ''}"><p dir="auto">${esc(x.topik_pembelajaran)}${off ? '<b class="oren"> Disorok</b>' : ''}${ubah ? `<small>Diubah${x.diubah_oleh ? ' oleh ' + esc(hurufBesarAwal(x.diubah_oleh)) : ''}</small>` : ''}</p>
        <div class="dt-butang"><button class="btn" data-a="edit" data-id="${esc(x.id)}" aria-label="Betulkan ${esc(kodAwal(x.topik_pembelajaran) || x.topik_pembelajaran)}">Betulkan</button>
        <button class="btn" data-a="aktif" data-id="${esc(x.id)}">${off ? 'Papar semula' : 'Sorok'}</button>
        ${x.teks_asal ? '' : `<button class="btn" data-a="buang" data-id="${esc(x.id)}">Buang</button>`}</div></li>`;
}
function topikHTML(t) {
    const anak = T.senarai.filter(x => x.is_subtopik && x.parent_topik_id === t.id).sort(urut), papar = anak.filter(x => x.aktif !== false).length;
    let kump = '', li = '';
    anak.forEach(x => { if ((x.kumpulan || '') !== kump) { kump = x.kumpulan || ''; if (kump) li += `<li class="dt-kump">${esc(kump)}</li>`; } li += barisHTML(x); });
    const tambah = T.edit && T.edit.baharu === t.id;
    return `<details data-id="${esc(t.id)}" ${T.buka.has(t.id) ? 'open' : ''}><summary><b dir="auto">${esc(t.topik_pembelajaran || t.topik)}</b><span>${papar} kemahiran${anak.length > papar ? ', ' + (anak.length - papar) + ' disorok' : ''}${t.aktif === false ? ', topik disorok' : ''}</span></summary>
        ${T.edit && T.edit.id === t.id ? kotak(t.topik_pembelajaran, t.teks_asal, 'Nama topik') : `<div class="dt-butang dt-topik"><button class="btn" data-a="edit" data-id="${esc(t.id)}">Betulkan nama topik</button>${anak.length || t.teks_asal ? '' : `<button class="btn" data-a="buang" data-id="${esc(t.id)}">Buang topik</button>`}</div>`}
        <ul>${li}${tambah ? `<li>${kotak('', '', 'Kemahiran baharu. Mulakan dengan kod, contoh: ' + esc(contohKod(anak, t)) + ' Menyebut nombor.')}</li>` : ''}</ul>
        ${tambah ? '' : `<button class="btn" data-a="tambah" data-id="${esc(t.id)}">+ Tambah kemahiran</button>`}</details>`;
}
function contohKod(anak, t) {
    const k = anak.map(x => kodAwal(x.topik_pembelajaran)).filter(Boolean).pop(); if (!k) return (kodAwal(t.topik_pembelajaran) || '1.1').replace(/\.0$/, '.1') + '.1';
    return k.replace(/\d+$/, n => +n + 1);
}
function lukis() {
    const el = $('dt-isi');
    if (!T.subjek || !T.tahun) { el.innerHTML = '<p>Pilih subjek dan Tahun untuk melihat topiknya.</p>'; return; }
    const induk = T.senarai.filter(t => !t.is_subtopik).sort(urut), sub = T.senarai.filter(t => t.is_subtopik), sumber = (T.senarai.find(t => t.sumber) || {}).sumber, s = sukatan();
    el.innerHTML = `<div class="dt-tajuk"><h2>${esc(namaSubjek(T.subjek))} Tahun ${nomTahun()}</h2><p>${induk.length} topik, ${sub.length} kemahiran${sumber ? '. Sumber: ' + esc(sumber) : ''}</p></div>
        ${s && String(T.kini) < String(s) ? `<div class="nota"><div>Sukatan ini digunakan dalam Buku rekod mulai sesi ${s}. Sesi sekarang masih ${esc(T.kini)}.</div></div>` : ''}
        ${induk.map(topikHTML).join('') || `<div class="nota baiki"><div><b>Topik ${esc(namaSubjek(T.subjek))} Tahun ${nomTahun()} belum dimasukkan${s ? ' bagi KP2027' : ''}.</b> Tambah topik pertama di bawah, atau minta pentadbir memasukkannya daripada dokumen KPM.</div></div>`}
        ${T.edit && T.edit.topik ? kotak('', '', 'Nama topik baharu, contoh: 8.0 Nama topik') : '<button class="btn" data-a="topik">+ Tambah topik</button>'}`;
    const t = $('dt-teks'); if (t) { besar(t); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
}
const besar = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };

// ── Rekod yang memakai kemahiran atau topik ini ──────────────────────────────
/* Hanya sesi yang memakai sukatan yang sama. Penapis kesamaan sahaja, jadi tiada indeks komposit. */
async function rekodBagi(x, had) {
    let q = db.collection('rekod_pbd').where('subjek', '==', x.subjek);
    q = x.is_subtopik ? q.where('sub_topik', '==', x.topik_pembelajaran) : q.where('topik', '==', x.topik);
    const out = [];
    (await firestoreRetry(() => q.get({ source: 'server' }))).forEach(d => { const r = d.data();
        if (String(r.kelas || '').startsWith(x.tahun + ' ') && sukatanSesi(x.tahun, r.tahun_rekod) === (x.sesi_mula || 0)
            && (!x.is_subtopik || r.topik === x.topik)) out.push({ ref: d.ref, r }); });
    return had ? out.slice(0, had) : out;
}

// ── Simpan ───────────────────────────────────────────────────────────────────
async function simpan() {
    const E = T.edit, teks = kemas($('dt-teks').value);
    if (!E || T.sibuk) return;
    if (teks.length < 3) { showToast('Tulis ayatnya dahulu', 'warning'); return; }
    if (E.baharu || E.topik) return simpanBaharu(E, teks);
    const x = cari(E.id);
    if (teks === x.topik_pembelajaran) { T.edit = null; lukis(); return; }
    if (T.senarai.some(y => y.id !== x.id && y.is_subtopik === x.is_subtopik && (y.parent_topik_id || '') === (x.parent_topik_id || '') && kemas(y.topik_pembelajaran).toUpperCase() === teks.toUpperCase())) {
        showToast('Ayat ini sudah ada dalam senarai', 'error'); return; }
    await kerja('Menyimpan...', async () => {
        const kena = await rekodBagi(x);
        if (kena.length) {
            hideLoading();
            if (!await tanya('Rekod TP sudah ada', `${kena.length} rekod sudah menggunakan ${x.is_subtopik ? 'kemahiran' : 'topik'} ini. Namanya dalam rekod itu akan ikut bertukar. TP dan catatan murid tidak berubah.`, 'Tukar nama')) return;
            showLoading('Menyimpan...');
        }
        const d = await col().doc(x.id).get({ source: 'server' });
        if (!d.exists || d.data().topik_pembelajaran !== x.topik_pembelajaran) throw new Error('topik ini baru sahaja diubah oleh guru lain. Muat semula halaman');
        const kini = getTimestamp(), tulis = kena.map(({ ref, r }) => [ref, x.is_subtopik
            ? { sub_topik: teks, kelas_subjek_topik_subtopik: r.kelas + '_' + r.subjek + '_' + r.topik + '_' + teks, updatedAt: kini }
            : { topik_pembelajaran_main: teks, updatedAt: kini }]);
        // Kepingan terakhir membawa dokumen topik, jadi kegagalan di tengah boleh diulang
        const dahulu = [...(d.data().nama_dahulu || []).filter(n => n !== x.topik_pembelajaran && n !== teks), x.topik_pembelajaran].slice(-10);
        tulis.push([col().doc(x.id), { topik_pembelajaran: teks, ...(x.is_subtopik ? { nama_dahulu: dahulu } : {}), diubah_oleh: siapa(), updatedAt: kini }]);
        for (let i = 0; i < tulis.length; i += 400) { const b = db.batch(); tulis.slice(i, i + 400).forEach(([ref, v]) => b.update(ref, v)); await b.commit(); }
        await pbdKemasVersi();
        if (kena.length) await rkKemasBanyak(kena.map(k => k.r));
        showToast('Sudah dibetulkan' + (kena.length ? '. ' + kena.length + ' rekod dikemas kini' : ''), 'success');
        await muat();
    });
}
async function simpanBaharu(E, teks) {
    const sj = T.semua.find(s => s.subjek === T.subjek), t = E.baharu && cari(E.baharu), kod = kodAwal(teks);
    const adik = T.senarai.filter(x => t ? x.parent_topik_id === t.id : !x.is_subtopik).sort(urut);
    if (adik.some(x => kemas(x.topik_pembelajaran).toUpperCase() === teks.toUpperCase())) { showToast('Ayat ini sudah ada dalam senarai', 'error'); return; }
    if (t && kod && adik.some(x => kodAwal(x.topik_pembelajaran) === kod)) { showToast('Kod ' + kod + ' sudah digunakan', 'error'); return; }
    // Kod yang sama awalannya: masuk selepas kemahiran terakhir dalam kumpulan itu
    const awal = kod.replace(/\d+$/, ''), jiran = awal ? adik.filter(x => kodAwal(x.topik_pembelajaran).replace(/\d+$/, '') === awal).pop() : null;
    const akhir = adik.length ? adik[adik.length - 1].urutan || adik.length : 0, i = jiran ? adik.indexOf(jiran) : -1;
    const urutan = jiran && adik[i + 1] ? ((jiran.urutan || 0) + (adik[i + 1].urutan || 0)) / 2 : akhir + 1;
    let kodT = t ? t.topik : (teks.match(/^\d+(?:\.\d+)*/) || [teks.slice(0, 4).toUpperCase()])[0];
    if (!t) { const ada = new Set(adik.map(x => x.topik)), asas = kodT; for (let n = 2; ada.has(kodT); n++) kodT = asas + '-' + n; }
    await kerja('Menyimpan...', async () => {
        await col().add({ id_subjek: sj.id_subjek, subjek: T.subjek, tahun: T.tahun, topik: kodT, topik_pembelajaran: teks, is_subtopik: !!t, parent_topik_id: t ? t.id : null,
            urutan, aktif: true, ...(jiran && jiran.kumpulan ? { kumpulan: jiran.kumpulan } : {}), ...(sukatan() ? { sesi_mula: sukatan() } : {}),
            diubah_oleh: siapa(), createdAt: getTimestamp(), updatedAt: getTimestamp() });
        await pbdKemasVersi(); showToast(t ? 'Kemahiran ditambah' : 'Topik ditambah', 'success'); await muat();
    });
}
async function tukarAktif(x) {
    const sorok = x.aktif !== false;
    await kerja('Menyimpan...', async () => {
        if (sorok && (await rekodBagi(x, 1)).length) {
            hideLoading();
            if (!await tanya('Sorok kemahiran ini?', 'Kemahiran ini sudah ada TP. Ia akan hilang daripada Buku rekod, tetapi TP itu kekal dan masih dikira dalam analisa. Anda boleh memaparkannya semula.', 'Sorok')) return;
            showLoading('Menyimpan...');
        }
        await col().doc(x.id).update({ aktif: !sorok, diubah_oleh: siapa(), updatedAt: getTimestamp() });
        await pbdKemasVersi(); showToast(sorok ? 'Disorok daripada Buku rekod' : 'Dipaparkan semula', 'success'); await muat();
    });
}
async function buang(x) {
    await kerja('Menyemak...', async () => {
        const n = (await rekodBagi(x)).length; hideLoading();
        if (n) { showToast('Tidak boleh dibuang: ' + n + ' rekod TP menggunakannya. Tekan Sorok.', 'error'); return; }
        if (!x.is_subtopik && T.senarai.some(y => y.parent_topik_id === x.id)) { showToast('Buang kemahirannya dahulu', 'error'); return; }
        if (!await tanya('Buang?', '"' + x.topik_pembelajaran + '" akan dibuang.', 'Buang')) return;
        showLoading('Membuang...'); await col().doc(x.id).delete();
        await pbdKemasVersi(); showToast('Sudah dibuang', 'success'); await muat();
    });
}
async function kerja(msj, f) {
    if (T.sibuk) return; T.sibuk = true; showLoading(msj);
    try { await f(); } catch (e) { ralat('Tidak berjaya', e); }
    T.sibuk = false; hideLoading();
}

// ── Tindakan ─────────────────────────────────────────────────────────────────
$('dt-isi').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, id = b.dataset.id, x = id && cari(id);
    if (a === 'edit') { T.edit = { id }; lukis(); }
    else if (a === 'tambah') { T.edit = { baharu: id }; lukis(); }
    else if (a === 'topik') { T.edit = { topik: true }; lukis(); }
    else if (a === 'batal') { T.edit = null; lukis(); }
    else if (a === 'asal') { const t = $('dt-teks'); t.value = cari(T.edit.id).teks_asal; besar(t); t.focus(); }
    else if (a === 'simpan') simpan();
    else if (a === 'aktif') tukarAktif(x);
    else if (a === 'buang') buang(x);
});
$('dt-isi').addEventListener('toggle', e => { const id = e.target.dataset && e.target.dataset.id; if (id) T.buka[e.target.open ? 'add' : 'delete'](id); }, true);
$('dt-isi').addEventListener('input', e => { if (e.target.id === 'dt-teks') besar(e.target); });
$('dt-isi').addEventListener('keydown', e => { if (e.target.id !== 'dt-teks') return;
    if (e.key === 'Enter') { e.preventDefault(); simpan(); } else if (e.key === 'Escape') { T.edit = null; lukis(); } });
$('dt-pilih').addEventListener('submit', e => e.preventDefault());
async function tukar() {
    T.subjek = $('dt-subjek').value; T.tahun = $('dt-tahun').value; T.buka.clear(); showLoading('Memuatkan...');
    try { await muat(); } catch (e) { ralat('Tidak dapat memuatkan topik', e); } hideLoading();
}
$('dt-subjek').addEventListener('change', tukar);
$('dt-tahun').addEventListener('change', () => { T.sesi = T.kini; tukar(); });
$('dt-sukatan').addEventListener('click', e => { const b = e.target.closest('[data-sesi]'); if (b) { T.sesi = b.dataset.sesi; tukar(); } });
mula();
})();
