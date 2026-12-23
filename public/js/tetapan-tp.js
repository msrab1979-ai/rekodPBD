// ============================================================================
// TETAPAN TP — skrin pentadbir: berapa TP bagi setiap Tahun, ikut sesi
// ----------------------------------------------------------------------------
// Disimpan dalam config/system_settings.skalaTP dan dibaca oleh skalaTP() dalam
// firebase-config.js. Tahun yang sudah ada rekod DIKUNCI: menukar skala di tengah
// sesi mengubah maksud TP yang sudah disimpan. Kunci disemak semula semasa simpan.
// ============================================================================
let ttSesi = '', ttKunci = {};

const ttAdaRekod = async (sesi, tahun) => !(await firestoreRetry(() => db.collection('rekod_pbd')
    .where('tahun_rekod', '==', sesi).where('tahun', '==', tahun).limit(1).get({ source: 'server' }))).empty;

async function ttMuat(sesi) {
    const el = document.getElementById('tt');
    if (!sesi) el.innerHTML = '<p role="status">Memuatkan tetapan TP...</p>';
    try {
        _janjiSesi = null;                                   // baca tetapan terkini
        const kini = await dapatkanTahunSemasa(), depan = String(+kini + 1);
        // Hujung tahun: yang hendak disediakan biasanya sesi depan
        ttSesi = sesi || (new Date().getMonth() >= 10 && +kini === new Date().getFullYear() ? depan : kini);
        const ada = await Promise.all(TAHUN_LIST.map(t => ttAdaRekod(ttSesi, t)));
        ttKunci = Object.fromEntries(TAHUN_LIST.map((t, i) => [t, ada[i]]));
        ttLukis([kini, depan]);
    } catch (e) {
        console.error(e);
        el.innerHTML = `<h3>Tahap Penguasaan (TP)</h3><p>Tetapan tidak dapat dibuka. ${esc(e.message)}</p><button class="ag-btn" onclick="ttMuat()">Cuba lagi</button>`;
    }
}

function ttLukis(sesi) {
    const lulus = s => s.nom.slice(1).map(v => `<option value="${v}" ${v === s.lulus ? 'selected' : ''}>TP${v} ${s.nama[v]}</option>`).join('');
    document.getElementById('tt').innerHTML = `<div class="tt-atas"><div><h3>Tahap Penguasaan (TP)</h3>
        <p>Tetapkan sebelum guru mula mengisi. Tahun yang sudah ada rekod dikunci.</p></div>
        <label>Sesi<select id="tt-sesi">${sesi.map(s => `<option ${s === ttSesi ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label></div>
      <table class="tt-jad"><thead><tr><th>Tahun</th><th>Bilangan TP</th><th>Menguasai mulai</th></tr></thead><tbody>${TAHUN_LIST.map((t, i) => {
        const s = skalaTP(ttSesi, t), k = ttKunci[t] ? 'disabled' : '';
        return `<tr data-t="${t}"><th scope="row">Tahun ${i + 1}${k ? '<span>Dikunci, sudah ada rekod</span>' : ''}</th>
          <td><select data-m="maks" aria-label="Bilangan TP Tahun ${i + 1}" ${k}>${Object.keys(TP_NAMA).map(m => `<option value="${m}" ${+m === s.maks ? 'selected' : ''}>${m} TP</option>`).join('')}</select></td>
          <td><select data-m="lulus" aria-label="Tahun ${i + 1} menguasai mulai" ${k}>${lulus(s)}</select></td></tr>`; }).join('')}</tbody></table>
      <button class="ag-btn utama" id="tt-simpan" ${TAHUN_LIST.every(t => ttKunci[t]) ? 'disabled' : ''}>Simpan tetapan TP ${esc(ttSesi)}</button>`;
    document.getElementById('tt-sesi').onchange = e => ttMuat(e.target.value);
    document.getElementById('tt-simpan').onclick = ttSimpan;
    document.querySelectorAll('#tt [data-m=maks]').forEach(x => { x.onchange = () => {
        x.closest('tr').querySelector('[data-m=lulus]').innerHTML = lulus(_skala(+x.value, 3)); }; });
}

async function ttSimpan() {
    const pilih = {};
    document.querySelectorAll('#tt tr[data-t]').forEach(r => { if (!ttKunci[r.dataset.t])
        pilih[r.dataset.t] = { maks: +r.querySelector('[data-m=maks]').value, lulus: +r.querySelector('[data-m=lulus]').value }; });
    // Hanya baris yang benar-benar bertukar; yang lain tidak disentuh
    const ubah = Object.keys(pilih).filter(t => { const s = skalaTP(ttSesi, t); return s.maks !== pilih[t].maks || s.lulus !== pilih[t].lulus; });
    if (!ubah.length) { showToast('Tiada perubahan untuk disimpan', 'info'); return; }
    const btn = document.getElementById('tt-simpan'); btn.disabled = true; btn.textContent = 'Menyimpan...';
    try {
        const ada = await Promise.all(ubah.map(t => ttAdaRekod(ttSesi, t))), kena = ubah.filter((t, i) => ada[i]);
        if (kena.length) showToast('Tidak disimpan: guru sudah mula mengisi Tahun ' + kena.map(t => TAHUN_LIST.indexOf(t) + 1).join(', '), 'error');
        else {
            const ref = db.collection('config').doc('system_settings');
            await db.runTransaction(async tx => {
                const d = await tx.get(ref), semua = { ...((d.exists && d.data().skalaTP) || {}) };
                semua[ttSesi] = { ...(semua[ttSesi] || {}), ...Object.fromEntries(ubah.map(t => [t, pilih[t]])) };
                tx.update(ref, { skalaTP: semua, updatedAt: getTimestamp() });
            });
            showToast('Tetapan TP sesi ' + ttSesi + ' disimpan', 'success');
        }
    } catch (e) { console.error(e); showToast('Tidak dapat disimpan: ' + e.message, 'error'); }
    ttMuat(ttSesi);
}
