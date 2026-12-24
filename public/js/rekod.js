// ============================================================================
// REKOD.JS — Satu halaman: Form + Jadual Murid + Senarai Rekod
// ============================================================================

// ── STATE ─────────────────────────────────────────────────────────────────────
let tahunSemasa = '';
let allMurid = [];
let allMuridFiltered = [];
let allSubjekData = [];
let allSenaraiRekod = [];
let semakStatusMap = { P1: null, P2: null };
let currentRekodId = null;   // null = rekod baru, string = update rekod sedia ada
let hapusTargetId = null;
let currentPDFData = null;
let skala = skalaTP('', '');  // skala TP rekod yang sedang dibuka (firebase-config.js)

// ── INIT ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async function () {
    await pbdSesiLog;                                        // nama akaun ditetapkan di sini
    // Tarikh tempatan — toISOString() ialah UTC, jadi sebelum 8 pagi ia memberi tarikh semalam
    document.getElementById('inputTarikh').max = tarikhTempatan(new Date());
    document.getElementById('inputNamaGuru').value = namaGuruTersimpan();
    document.getElementById('inputNamaGuru').readOnly = KESELAMATAN_AKTIF;   // nama datang daripada akaun
    document.getElementById('inputNamaGuru').addEventListener('change', e => { if (!medanDariRekod) simpanNamaGuru(e.target.value); });

    try { tahunSemasa = await dapatkanTahunSemasa(); }
    catch (e) { tahunSemasa = new Date().getFullYear().toString(); }
    document.getElementById('inputTarikh').value = tarikhLalaiBorang();

    // Penguasaan dikira daripada TP mengikut skala Tahun itu
    document.getElementById('muridBody').addEventListener('change', function (e) {
        if (e.target.classList.contains('tp-dropdown')) selaraskanPenguasaan(e.target);
        updateAnalisis();
    });
    document.getElementById('muridBody').addEventListener('input', e => { if (e.target.classList.contains('catatan-input')) tinggiCatatan([e.target]); });

    // rekod.html?id=<docId> — dibuka terus daripada Buku Rekod
    const id = new URLSearchParams(location.search).get('id');
    if (id) loadRekodKeForm(id);
});

// ── HELPERS ───────────────────────────────────────────────────────────────────
function tarikhLalaiBorang() {
    return tarikhLalai(new Date().getMonth() + 1 <= 5 ? 'P1' : 'P2', tahunSemasa);
}

function selaraskanPenguasaan(dd) {
    const pen = dd.closest('tr').querySelector('.penguasaan-dropdown');
    pen.value = dd.value === '0' ? '' : penguasaanTP(parseInt(dd.value), skala.lulus);
}

/* Tetapkan skala dan butang "isi semua" (empat TP tertinggi, atau semua jika kurang). */
function tetapSkala(s) {
    skala = s;
    const gaya = ['#0891b2', '#10b981', '#16a34a', '#d97706'];
    document.getElementById('pukalTP').innerHTML = s.nom.slice(-4).map(v =>
        '<button class="btn btn-sm" style="background:' + gaya[s.maks - v] + ';color:white;" onclick="setAllTP(' + v + ')">TP ' + v + ' semua</button>').join('');
}

/* Kotak catatan membesar ikut teks. Panggil selepas jadual kelihatan. */
function tinggiCatatan(senarai) {
    const L = [...(senarai || document.querySelectorAll('#muridBody .catatan-input'))];
    L.forEach(t => { t.style.height = 'auto'; });
    L.map(t => t.scrollHeight + 2).forEach((h, i) => { L[i].style.height = h + 'px'; });
}

function pilihanTP(tp) {
    return '<option value="0"' + (!tp ? ' selected' : '') + '>–</option>' +
        skala.nom.map(v => '<option value="' + v + '"' + (tp == v ? ' selected' : '') + '>' + v + '</option>').join('');
}

function pilihanPenguasaan(tp, pen) {
    const p = tp ? pen : '';
    return '<option value=""' + (!p ? ' selected' : '') + '>Belum dinilai</option>' +
        '<option value="Menguasai"' + (p === 'Menguasai' ? ' selected' : '') + '>✅ Menguasai</option>' +
        '<option value="Belum Menguasai"' + (p && p !== 'Menguasai' ? ' selected' : '') + '>❌ Belum Menguasai</option>';
}

/* Rekod dalam penilaian yang sudah DISEMAK tidak boleh diubah. Dahulu hanya
   butang Edit dalam senarai dikunci; rekod yang sama masih boleh dibuka dan
   ditimpa melalui dropdown. Semua laluan tulis mesti melalui fungsi ini. */
/* Juga guru lain: mulai 2027 hanya guru yang mendaftar kelas itu boleh mengisi. Nama
   daripada rekod yang dibuka TIDAK dikira sebagai nama guru pada peranti ini. */
const namaPeranti = () => namaGuruTersimpan() || (medanDariRekod ? '' : document.getElementById('inputNamaGuru').value.trim().toUpperCase());
async function semakKunci(kelas, subjek, tarikhSenarai, sesi) {
    const [st, sekat] = await Promise.all([statusSemakan(kelas, subjek, sesi || tahunSemasa), daftarSekat(sesi || tahunSemasa, kelas, subjek, namaPeranti())]);
    if (sekat) return { sekat };
    for (const t of tarikhSenarai) {
        const p = tempohTarikh(t);
        if (p && st[p] && st[p].status_semak === 'DISEMAK') return st[p];
    }
    return null;
}

function paparKunci(doc) {
    if (doc.sekat) { showToast(doc.sekat, 'error'); return; }
    const t = doc.tarikh_semak;
    showDikunci(esc(doc.disemak_oleh || '-'), t && t.toDate ? formatDate(t) : '-');
}

function setKunciBorang(doc) {
    const btn = document.getElementById('btnSimpan');
    btn.disabled = !!doc;
    btn.style.opacity = doc ? '.5' : '';
    if (!doc) return;
    btn.textContent = doc.sekat ? '🔒 Lihat sahaja' : '🔒 Dikunci — sudah disemak';
    const badge = document.getElementById('modeBadge');
    badge.className = 'mode-badge edit';
    badge.textContent = doc.sekat ? '🔒 ' + doc.sekat : '🔒 Sudah disahkan penyemak';
}

/* Nama guru dan aktiviti yang dimuatkan daripada satu rekod tidak boleh terbawa
   ke rekod BAHARU yang dibuka selepasnya. */
let medanDariRekod = false;

function resetDropdownFrom(ids) {
    ids.forEach(id => {
        const el = document.getElementById(id);
        el.innerHTML = '<option value="">Pilih...</option>';
        el.disabled = true;
    });
}

function hideMuridSection(resetMurid = true) {
    document.getElementById('muridSection').style.display = 'none';
    document.getElementById('emptyState').style.display = 'block';
    document.getElementById('analisisSection').style.display = 'none';
    currentRekodId = null;
    if (resetMurid) { allMurid = []; allMuridFiltered = []; }
}

// ── CASCADE: TAHUN → KELAS → SUBJEK → TOPIK → SUBTOPIK ───────────────────────
async function onTahunChange() {
    const tahun = document.getElementById('inputTahun').value;
    resetDropdownFrom(['inputKelas','inputSubjek','inputTopik','inputSubtopik']);
    hideMuridSection();
    if (!tahun) return;

    showLoading('Memuatkan kelas...');
    try {
        const senarai = (await pbdSenaraiKelas())[tahun] || [];
        const sel = document.getElementById('inputKelas');
        sel.innerHTML = '<option value="">Pilih Kelas</option>';
        senarai.forEach(k => sel.add(new Option(k, k)));
        sel.disabled = false;
    } catch (e) { showToast('Error: ' + e.message, 'error'); }
    hideLoading();
}

async function onKelasChange() {
    const tahun = document.getElementById('inputTahun').value;
    const kelas = document.getElementById('inputKelas').value;
    resetDropdownFrom(['inputSubjek','inputTopik','inputSubtopik']);
    hideMuridSection();
    if (!tahun || !kelas) return;

    // Load murid & subjek serentak
    showLoading('Memuatkan data...');
    try {
        const [muridSnap, subjekSnap] = await Promise.all([
            firestoreRetry(() =>
                db.collection('murid')
                    .where('tahun', '==', tahun).where('kelas', '==', kelas)
                    .where('status', '==', 'AKTIF').get()),
            pbdSubjekAktif()
        ]);

        allMurid = [];
        muridSnap.forEach(d => {
            const data = d.data();
            data.agama = data.agama || 'ISLAM';
            allMurid.push({ noKp: d.id, ...data });
        });
        allMurid.sort((a, b) => a.namaMurid.localeCompare(b.namaMurid));

        allSubjekData = subjekSnap;

        // Load semak status untuk semua subjek kelas ini
        const semakSnapKelas = await firestoreRetry(() =>
            db.collection('semakan_penilaian')
                .where('kelas', '==', tahun + ' ' + kelas)
                .where('tahun_rekod', '==', tahunSemasa).get());
        const semakKelasMap = {};
        semakSnapKelas.forEach(d => {
            const data = d.data();
            if (!semakKelasMap[data.subjek]) semakKelasMap[data.subjek] = {};
            semakKelasMap[data.subjek][data.penilaian] = data.status_semak;
        });

        const sel = document.getElementById('inputSubjek');
        sel.innerHTML = '<option value="">Pilih Subjek</option>';
        allSubjekData.forEach(s => {
            const p1 = semakKelasMap[s.subjek] ? semakKelasMap[s.subjek]['P1'] : null;
            const p2 = semakKelasMap[s.subjek] ? semakKelasMap[s.subjek]['P2'] : null;
            const tanda = getSubjekTanda(p1, p2);
            const label = tanda ? s.subjek + '  ' + tanda : s.subjek;
            sel.add(new Option(label, s.id_subjek + '|' + s.subjek + '|' + (s.murid_terlibat || 'SEMUA')));
        });
        sel.disabled = false;

        // Senarai rekod dimuatkan selepas subjek dipilih; semua subjek satu kelas ialah ~400 dokumen
        allSenaraiRekod = [];
        document.getElementById('senaraiSection').style.display = 'none';
    } catch (e) { showToast('Error: ' + e.message, 'error'); }
    hideLoading();
}

async function onSubjekChange() {
    const tahun = document.getElementById('inputTahun').value;
    const subjekVal = document.getElementById('inputSubjek').value;
    resetDropdownFrom(['inputTopik','inputSubtopik']);
    hideMuridSection(false);
    // Sorok panel notifikasi bila subjek ditukar
    const panel = document.getElementById('notiSemakanPanel');
    if (panel) { panel.style.display = 'none'; panel.innerHTML = ''; }
    if (!tahun || !subjekVal) return;

    // Filter murid mengikut subjek
    const terlibat = subjekVal.split('|')[2];
    if (terlibat === 'ISLAM') allMuridFiltered = allMurid.filter(m => (m.agama || 'ISLAM') === 'ISLAM');
    else if (terlibat === 'BUKAN_ISLAM') allMuridFiltered = allMurid.filter(m => m.agama === 'BUKAN_ISLAM');
    else allMuridFiltered = [...allMurid];

    // Load topik
    const subjekName = subjekVal.split('|')[1];
    showLoading('Memuatkan topik...');
    try {
        const list = (await pbdTopik(subjekName, tahun, tahunSemasa)).filter(t => t.is_subtopik === false);
        const sel = document.getElementById('inputTopik');
        sel.innerHTML = '<option value="">Pilih Topik</option>';
        if (!list.length) { showToast('Tiada topik untuk ' + subjekName + ' Tahun ' + tahun, 'warning'); hideLoading(); return; }
        list.sort((a, b) => (a.urutan || 0) - (b.urutan || 0));
        list.forEach(t => {
            const txt = t.topik + (t.topik_pembelajaran ? ' - ' + t.topik_pembelajaran : '');
            sel.add(new Option(txt, t.id + '|' + t.topik + '|' + (t.topik_pembelajaran || '')));
        });
        sel.disabled = false;

        // Kemaskini senarai rekod & notifikasi semakan
        const kelas = document.getElementById('inputKelas').value;
        renderNotiSemakan(tahun + ' ' + kelas, subjekName, tahunSemasa,
            loadSenaraiRekod(tahun + ' ' + kelas, subjekName, tahunSemasa));
    } catch (e) { showToast('Error: ' + e.message, 'error'); }
    hideLoading();
}

async function onTopikChange() {
    const topikVal = document.getElementById('inputTopik').value;
    resetDropdownFrom(['inputSubtopik']);
    hideMuridSection(false); // kekal allMurid
    if (!topikVal) return;

    const subjekVal = document.getElementById('inputSubjek').value;
    const tahun = document.getElementById('inputTahun').value;
    const subjekName = subjekVal ? subjekVal.split('|')[1] : '';

    showLoading('Memuatkan sub-topik...');
    try {
        const list = (await pbdTopik(subjekName, tahun, tahunSemasa))
            .filter(s => s.is_subtopik === true && s.parent_topik_id === topikVal.split('|')[0]);
        const sel = document.getElementById('inputSubtopik');
        sel.innerHTML = '<option value="">Pilih Sub-Topik</option>';
        if (!list.length) { showToast('Tiada sub-topik', 'warning'); hideLoading(); return; }
        list.sort((a, b) => (a.urutan || 0) - (b.urutan || 0));
        list.forEach(st => sel.add(new Option(st.topik_pembelajaran, st.topik_pembelajaran)));
        sel.disabled = false;
    } catch (e) { showToast('Error: ' + e.message, 'error'); }
    hideLoading();
}

async function onSubtopikChange() {
    const subtopik = document.getElementById('inputSubtopik').value;
    if (!subtopik) { hideMuridSection(); return; }
    await loadMuridOrRekod();
}

// ── CORE: LOAD MURID ATAU REKOD SEDIA ADA ────────────────────────────────────
async function loadMuridOrRekod() {
    const tahun   = document.getElementById('inputTahun').value;
    const kelas   = document.getElementById('inputKelas').value;
    const subjekVal = document.getElementById('inputSubjek').value;
    const topikVal  = document.getElementById('inputTopik').value;
    const subtopik  = document.getElementById('inputSubtopik').value;

    if (!tahun || !kelas || !subjekVal || !topikVal || !subtopik) return;

    const subjekName = subjekVal.split('|')[1];
    const topikCode  = topikVal.split('|')[1];
    const fullKelas  = tahun + ' ' + kelas;
    const compositeKey = fullKelas + '_' + subjekName + '_' + topikCode + '_' + subtopik;

    showLoading('Semak rekod...');
    try {
        // Cari rekod sedia ada untuk kombinasi ini
        const snap = await firestoreRetry(() =>
            db.collection('rekod_pbd')
                .where('kelas_subjek_topik_subtopik', '==', compositeKey)
                .where('tahun_rekod', '==', tahunSemasa)
                .limit(1).get());

        if (!snap.empty) {
            // ── REKOD SEDIA ADA: load untuk edit ──
            const doc = snap.docs[0];
            const data = { id: doc.id, ...doc.data() };
            currentRekodId = doc.id;

            // Isi guru, tarikh & aktiviti dari rekod
            document.getElementById('inputNamaGuru').value = data.nama_guru || '';
            document.getElementById('inputTarikh').value = data.tarikh_string || '';
            document.getElementById('inputAktiviti').value = data.aktiviti_kelas || '';
            medanDariRekod = true;

            // Render murid dari rekod
            tetapSkala(skalaRekod(data));
            renderMuridFromRekod(data.murid || []);

            // Badge: edit
            const badge = document.getElementById('modeBadge');
            badge.className = 'mode-badge edit';
            badge.textContent = '✅ Kemaskini Rekod';

            document.getElementById('btnSimpan').textContent = '💾 Kemaskini Rekod';
            document.getElementById('btnPDF').style.display = 'inline-flex';
            currentPDFData = data;

            const kunci = await semakKunci(fullKelas, subjekName, [data.tarikh_string], data.tahun_rekod);
            setKunciBorang(kunci);
            showToast(kunci ? kunci.sekat || 'Rekod ini sudah disahkan — paparan sahaja'
                            : 'Rekod sedia ada dimuatkan — boleh terus edit', kunci ? 'warning' : 'success');
        } else {
            // ── TIADA REKOD: murid bermula "–" (belum dinilai), bukan TP3 ──
            currentRekodId = null;
            if (medanDariRekod) {
                document.getElementById('inputNamaGuru').value = namaGuruTersimpan();
                document.getElementById('inputTarikh').value = tarikhLalaiBorang();
                document.getElementById('inputAktiviti').value = '';
                medanDariRekod = false;
            }
            setKunciBorang(null);
            tetapSkala(skalaTP(tahunSemasa, tahun));
            renderMuridBaru(allMuridFiltered);

            // Badge: baru
            const badge = document.getElementById('modeBadge');
            badge.className = 'mode-badge baru';
            badge.textContent = '✏️ Rekod Baru';

            document.getElementById('btnSimpan').textContent = '💾 Simpan Rekod';
            document.getElementById('btnPDF').style.display = 'none';
            currentPDFData = null;
            const sekat = await daftarSekat(tahunSemasa, fullKelas, subjekName, namaPeranti());
            if (sekat) { setKunciBorang({ sekat }); showToast(sekat, 'warning'); }
        }

        document.getElementById('muridSection').style.display = 'block';
        document.getElementById('emptyState').style.display = 'none';
        updateAnalisis();
        tinggiCatatan();

    } catch (e) {
        showToast('Error: ' + e.message, 'error');
    }
    hideLoading();
}

// ── RENDER MURID ──────────────────────────────────────────────────────────────
function renderMuridBaru(list) {
    const tbody = document.getElementById('muridBody');
    tbody.innerHTML = '';
    if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:#999;">Tiada murid untuk subjek ini</td></tr>';
        document.getElementById('totalMurid').textContent = '0';
        return;
    }
    let bil = 1;
    list.forEach(m => {
        const row = tbody.insertRow();
        row.innerHTML =
            '<td data-label="Bil">' + bil + '</td>' +
            '<td data-label="No. KP" style="font-size:12px;">' + esc(m.noKp) + '</td>' +
            '<td data-label="Nama">' + esc(m.namaMurid) + '</td>' +
            '<td data-label="TP"><select class="form-control tp-sel tp-dropdown" aria-label="TP" data-nokp="' + esc(m.noKp) + '">' +
                pilihanTP(0) + '</select></td>' +
            '<td data-label="Penguasaan"><select disabled class="form-control pen-sel penguasaan-dropdown" aria-label="Penguasaan" data-nokp="' + esc(m.noKp) + '">' +
                pilihanPenguasaan(0) + '</select></td>' +
            '<td data-label="Catatan"><textarea rows="1" class="form-control catatan-input" aria-label="Catatan" data-nokp="' + esc(m.noKp) + '" placeholder="Catatan"></textarea></td>';
        bil++;
    });
    document.getElementById('totalMurid').textContent = list.length;
}

function renderMuridFromRekod(muridArr) {
    const tbody = document.getElementById('muridBody');
    tbody.innerHTML = '';
    if (!muridArr.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:#999;">Tiada data murid</td></tr>';
        document.getElementById('totalMurid').textContent = '0';
        return;
    }
    muridArr.forEach((m, i) => {
        const row = tbody.insertRow();
        row.innerHTML =
            '<td data-label="Bil">' + m.bil + '</td>' +
            '<td data-label="No. KP" style="font-size:12px;">' + esc(m.noKp || '') + '</td>' +
            '<td data-label="Nama">' + esc(m.namaMurid) + '</td>' +
            // TP 0 = belum dinilai. Tanpa pilihan "–" pelayar memilih TP1 secara senyap.
            '<td data-label="TP"><select class="form-control tp-sel tp-dropdown" aria-label="TP" data-index="' + i + '">' +
                pilihanTP(m.tp) + '</select></td>' +
            '<td data-label="Penguasaan"><select disabled class="form-control pen-sel penguasaan-dropdown" aria-label="Penguasaan" data-index="' + i + '">' +
                pilihanPenguasaan(m.tp, m.penguasaan || 'Menguasai') + '</select></td>' +
            '<td data-label="Catatan"><textarea rows="1" class="form-control catatan-input" aria-label="Catatan" data-index="' + i + '" placeholder="Catatan">' + esc(m.catatan || '') + '</textarea></td>';
    });
    document.getElementById('totalMurid').textContent = muridArr.length;
}

// ── ANALISIS LIVE ─────────────────────────────────────────────────────────────
function updateAnalisis() {
    const tpDDs  = document.querySelectorAll('#muridBody .tp-dropdown');
    const penDDs = document.querySelectorAll('#muridBody .penguasaan-dropdown');
    if (!tpDDs.length) return;

    const total = tpDDs.length;
    const tpCount = {0:0,1:0,2:0,3:0,4:0,5:0,6:0};
    let menguasai = 0, belum = 0;
    tpDDs.forEach(d => tpCount[parseInt(d.value)]++);
    penDDs.forEach(d => { if (d.value === 'Menguasai') menguasai++; else if (d.value) belum++; });

    let html = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(95px,1fr));gap:8px;">';
    for (const i of skala.nom) {
        const cnt = tpCount[i];
        const pct = total > 0 ? ((cnt/total)*100).toFixed(1) : 0;
        html += '<div style="background:white;padding:10px;border-radius:8px;border:2px solid var(--border);text-align:center;">' +
            '<div style="font-weight:600;font-size:12px;">TP ' + i + '</div>' +
            '<div style="font-size:20px;font-weight:700;color:var(--primary);">' + cnt + '</div>' +
            '<div style="font-size:11px;color:#888;">' + pct + '%</div>' +
            '<div style="background:#e2e8f0;height:5px;border-radius:3px;margin-top:6px;overflow:hidden;">' +
            '<div style="background:var(--primary);height:100%;width:' + pct + '%;"></div></div></div>';
    }
    html += '</div>';
    document.getElementById('analisisTP').innerHTML = html;

    const pM = total > 0 ? ((menguasai/total)*100).toFixed(1) : 0;
    const pB = total > 0 ? ((belum/total)*100).toFixed(1) : 0;
    document.getElementById('analisisPenguasaan').innerHTML =
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">' +
        '<div style="background:#f0fdf4;padding:14px;border-radius:10px;border:2px solid #86efac;text-align:center;">' +
            '<div style="font-weight:700;color:#16a34a;">✅ Menguasai</div>' +
            '<div style="font-size:26px;font-weight:700;color:#16a34a;">' + menguasai + '</div>' +
            '<div style="font-size:12px;color:#4ade80;">' + pM + '% dari ' + total + ' murid</div></div>' +
        '<div style="background:#fef2f2;padding:14px;border-radius:10px;border:2px solid #fca5a5;text-align:center;">' +
            '<div style="font-weight:700;color:#dc2626;">❌ Belum Menguasai</div>' +
            '<div style="font-size:26px;font-weight:700;color:#dc2626;">' + belum + '</div>' +
            '<div style="font-size:12px;color:#f87171;">' + pB + '% dari ' + total + ' murid</div></div>' +
        '</div>';

    document.getElementById('analisisSection').style.display = 'block';
}

// ── BULK ACTIONS ──────────────────────────────────────────────────────────────
function setAllTP(val) {
    document.querySelectorAll('#muridBody .tp-dropdown').forEach(d => { d.value = val; selaraskanPenguasaan(d); });
    updateAnalisis();
    showToast('Semua TP = ' + val, 'success');
}

// ── SIMPAN / KEMASKINI ────────────────────────────────────────────────────────
async function simpanRekod() {
    if (!validate()) return;
    const fullKelas  = document.getElementById('inputTahun').value + ' ' + document.getElementById('inputKelas').value;
    const subjekName = document.getElementById('inputSubjek').value.split('|')[1];
    const tarikh     = document.getElementById('inputTarikh').value;
    if (!tempohTarikh(tarikh) && !confirm(
        'Tarikh ' + tarikh + ' di luar Penilaian 1 (Jan–Mei) dan Penilaian 2 (Jun–Okt).\n\n' +
        'Rekod ini TIDAK akan dikira dalam mana-mana penilaian atau semakan.\n\nSimpan juga?')) return;
    try {
        const lama = currentPDFData && currentRekodId ? [currentPDFData.tarikh_string] : [];
        const kunci = await semakKunci(fullKelas, subjekName, lama.concat(tarikh), currentRekodId && currentPDFData ? currentPDFData.tahun_rekod : tahunSemasa);
        if (kunci) { paparKunci(kunci); return; }
    } catch (e) { showToast('Tidak dapat menyemak status semakan: ' + e.message, 'error'); return; }
    if (!medanDariRekod) simpanNamaGuru(document.getElementById('inputNamaGuru').value);
    if (currentRekodId) {
        await kemaskiniRekod();
    } else {
        await simpanRekodBaru();
    }
}

function validate() {
    const fields = ['inputTahun','inputKelas','inputSubjek','inputTopik','inputSubtopik','inputNamaGuru','inputTarikh'];
    for (const f of fields) {
        if (!document.getElementById(f).value.trim()) {
            showToast('⚠️ Sila lengkapkan semua maklumat sesi', 'warning');
            return false;
        }
    }
    if (!document.querySelectorAll('#muridBody .tp-dropdown').length) {
        showToast('⚠️ Tiada murid dijumpai', 'warning');
        return false;
    }
    if (![...document.querySelectorAll('#muridBody .tp-dropdown')].some(d => d.value !== '0')) {
        showToast('⚠️ Isi TP sekurang-kurangnya seorang murid', 'warning');
        return false;
    }
    return true;
}

function collectMuridData(isNew) {
    const tpDDs     = document.querySelectorAll('#muridBody .tp-dropdown');
    const penDDs    = document.querySelectorAll('#muridBody .penguasaan-dropdown');
    const catInputs = document.querySelectorAll('#muridBody .catatan-input');
    const muridArr  = [];
    let bil = 1;

    if (isNew) {
        tpDDs.forEach((dd, i) => {
            const noKp = dd.getAttribute('data-nokp');
            const m = allMuridFiltered.find(x => x.noKp === noKp);
            if (m) {
                muridArr.push({
                    bil: bil++, noKp,
                    namaMurid: m.namaMurid,
                    tp: parseInt(dd.value),
                    penguasaan: penDDs[i].value || 'Belum Menguasai',
                    catatan: catInputs[i].value.trim()
                });
            }
        });
    } else {
        const existing = currentPDFData ? (currentPDFData.murid || []) : [];
        tpDDs.forEach((dd, i) => {
            const idx = parseInt(dd.getAttribute('data-index'));
            const m = existing[idx] || {};
            muridArr.push({
                bil: m.bil || (i + 1),
                noKp: m.noKp || '',
                namaMurid: m.namaMurid || '',
                tp: parseInt(dd.value),
                penguasaan: penDDs[i].value || 'Belum Menguasai',
                catatan: catInputs[i].value.trim()
            });
        });
    }
    return muridArr;
}

async function simpanRekodBaru() {
    const tahun     = document.getElementById('inputTahun').value;
    const kelas     = document.getElementById('inputKelas').value;
    const subjekVal = document.getElementById('inputSubjek').value;
    const topikVal  = document.getElementById('inputTopik').value;
    const subtopik  = document.getElementById('inputSubtopik').value;
    const namaGuru  = document.getElementById('inputNamaGuru').value.trim().toUpperCase();
    const tarikh    = document.getElementById('inputTarikh').value;

    const idSubjek   = subjekVal.split('|')[0];
    const subjekName = subjekVal.split('|')[1];
    const topikCode  = topikVal.split('|')[1];
    const topikDesc  = topikVal.split('|')[2];
    const fullKelas  = tahun + ' ' + kelas;
    const compositeKey = fullKelas + '_' + subjekName + '_' + topikCode + '_' + subtopik;
    const aktivitiKelas = (document.getElementById('inputAktiviti').value || '').trim();

    showLoading('Menyimpan rekod...');
    try {
        const [rekodId] = await tempahIdRekod(1);

        const muridArr = collectMuridData(true);
        const totalM = muridArr.filter(m => m.penguasaan === 'Menguasai').length;

        await db.collection('rekod_pbd').add({
            id_rekod: rekodId,
            tahun, kelas: fullKelas,
            subjek: subjekName, id_subjek: idSubjek,
            topik: topikCode, topik_pembelajaran_main: topikDesc,
            sub_topik: subtopik,
            nama_guru: namaGuru,
            tarikh: firebase.firestore.Timestamp.fromDate(new Date(tarikh + 'T00:00:00')),
            tarikh_string: tarikh,
            aktiviti_kelas: aktivitiKelas,
            tp_maks: skala.maks, tp_lulus: skala.lulus,
            murid: muridArr,
            jumlah_murid: muridArr.length,
            jumlah_menguasai: totalM,
            jumlah_belum_menguasai: muridArr.length - totalM,
            kelas_subjek: fullKelas + '_' + subjekName,
            kelas_subjek_topik: fullKelas + '_' + subjekName + '_' + topikCode,
            kelas_subjek_topik_subtopik: compositeKey,
            tahun_rekod: tahunSemasa,
            createdAt: getTimestamp(),
            updatedAt: getTimestamp()
        });
        showToast('✅ Rekod berjaya disimpan! (' + rekodId + ')', 'success');
        rkTunda(fullKelas, subjekName, tahunSemasa);

        // Refresh senarai dan tukar badge ke edit
        await loadSenaraiRekod(fullKelas, subjekName, tahunSemasa);

        // Reload rekod yang baru disimpan supaya badge tukar ke "Kemaskini"
        await loadMuridOrRekod();

    } catch (e) {
        showToast('Error: ' + e.message, 'error');
    }
    hideLoading();
}

async function kemaskiniRekod() {
    if (!currentRekodId || !currentPDFData) return;
    showLoading('Menyimpan perubahan...');
    try {
        const muridArr = collectMuridData(false);
        const totalM = muridArr.filter(m => m.penguasaan === 'Menguasai').length;

        const namaGuru      = document.getElementById('inputNamaGuru').value.trim().toUpperCase();
        const tarikh        = document.getElementById('inputTarikh').value;
        const aktivitiKelas = (document.getElementById('inputAktiviti').value || '').trim();

        await db.collection('rekod_pbd').doc(currentRekodId).update({
            murid: muridArr,
            jumlah_menguasai: totalM,
            jumlah_belum_menguasai: muridArr.length - totalM,
            nama_guru: namaGuru,
            tarikh_string: tarikh,
            tarikh: firebase.firestore.Timestamp.fromDate(new Date(tarikh + 'T00:00:00')),
            aktiviti_kelas: aktivitiKelas,
            updatedAt: getTimestamp()
        });

        currentPDFData.murid = muridArr;
        currentPDFData.jumlah_menguasai = totalM;
        currentPDFData.nama_guru = namaGuru;
        currentPDFData.tarikh_string = tarikh;
        currentPDFData.aktiviti_kelas = aktivitiKelas;

        showToast('✅ Rekod berjaya dikemaskini', 'success');

        const fullKelas  = document.getElementById('inputTahun').value + ' ' + document.getElementById('inputKelas').value;
        const subjekName = document.getElementById('inputSubjek').value.split('|')[1];
        rkTunda(currentPDFData.kelas || fullKelas, currentPDFData.subjek || subjekName, currentPDFData.tahun_rekod || tahunSemasa);
        await loadSenaraiRekod(fullKelas, subjekName, tahunSemasa);

    } catch (e) {
        showToast('Error: ' + e.message, 'error');
    }
    hideLoading();
}

// ── RESET FORM ────────────────────────────────────────────────────────────────
function resetForm() {
    document.getElementById('inputTahun').value = '';
    document.getElementById('inputNamaGuru').value = namaGuruTersimpan();
    document.getElementById('inputTarikh').value = tarikhLalaiBorang();
    document.getElementById('inputAktiviti').value = '';
    resetDropdownFrom(['inputKelas','inputSubjek','inputTopik','inputSubtopik']);
    hideMuridSection();
    document.getElementById('senaraiSection').style.display = 'none';
    allMurid = [];
    allMuridFiltered = [];
    currentRekodId = null;
    currentPDFData = null;
}

// ── SENARAI REKOD ─────────────────────────────────────────────────────────────
async function loadSenaraiRekod(fullKelas, subjek, tahunRekod) {
    const section = document.getElementById('senaraiSection');
    const tbody = document.getElementById('senaraiBody');

    try {
        let query = db.collection('rekod_pbd')
            .where('kelas', '==', fullKelas)
            .where('tahun_rekod', '==', tahunRekod);
        if (subjek) query = query.where('subjek', '==', subjek);

        const snap = await firestoreRetry(() => query.get());
        allSenaraiRekod = [];
        snap.forEach(d => allSenaraiRekod.push({ id: d.id, ...d.data() }));
        allSenaraiRekod.sort((a, b) => (b.tarikh_string || '').localeCompare(a.tarikh_string || ''));

        if (!allSenaraiRekod.length) {
            section.style.display = 'none';
            return [];
        }
        const senarai = allSenaraiRekod;

        await loadSemakStatus(fullKelas, subjek, tahunRekod);
        renderSenarai();
        section.style.display = 'block';
        return senarai;
    } catch (e) {
        console.warn('Gagal load senarai:', e.message);
    }
}

async function loadSemakStatus(kelas, subjek, tahunRekod) {
    semakStatusMap = { P1: null, P2: null };
    if (!subjek) return;
    try {
        const snap = await firestoreRetry(() =>
            db.collection('semakan_penilaian')
                .where('kelas', '==', kelas)
                .where('subjek', '==', subjek)
                .where('tahun_rekod', '==', tahunRekod).get());
        snap.forEach(d => {
            const data = { id: d.id, ...d.data() };
            if (data.penilaian === 'P1') semakStatusMap.P1 = data;
            if (data.penilaian === 'P2') semakStatusMap.P2 = data;
        });
    } catch (e) { console.warn(e.message); }
    updateStatusBar();
}

function getPenilaian(tarikh) {
    if (!tarikh) return null;
    const m = parseInt(tarikh.substring(5, 7), 10);
    if (m >= 1 && m <= 5) return 'P1';
    if (m >= 6 && m <= 10) return 'P2';
    return null;
}

function updateStatusBar() {
    const bar = document.getElementById('statusSemakBar');
    if (!bar) return;
    bar.style.display = 'block';

    function buildBar(doc, label, penilaian) {
        if (!doc || !doc.status_semak || doc.status_semak === 'BELUM_DISEMAK') {
            return '<div style="background:#fff7ed;border:2px solid #fed7aa;border-radius:10px;padding:12px 16px;">' +
                '<div style="font-weight:700;color:#ea580c;font-size:13px;">🔴 ' + label + ' — BELUM DISEMAK</div>' +
                '<div style="font-size:12px;color:#888;margin-top:3px;">Rekod belum disahkan pentadbir</div></div>';
        }
        if (doc.status_semak === 'PERLU_BAIKI') {
            const sejarah = doc.sejarah_semakan || [];
            const last = sejarah.length > 0 ? sejarah[sejarah.length - 1] : null;
            const catatan = last ? last.catatan : (doc.catatan_semak || '');
            const bilSemakan = sejarah.length;
            return '<div style="background:#fff7ed;border:2px solid #f59e0b;border-radius:10px;padding:12px 16px;">' +
                '<div style="font-weight:700;color:#b45309;font-size:13px;">⚠️ ' + label + ' — PERLU DIPERBAIKI</div>' +
                '<div style="font-size:12px;color:#555;margin-top:4px;">Semakan ' + bilSemakan + ' oleh: ' + (doc.disemak_oleh || '-') + '</div>' +
                (catatan ? '<div style="font-size:12px;color:#92400e;margin-top:4px;font-style:italic;">💬 ' + catatan + '</div>' : '') +
                '<div style="margin-top:10px;">' +
                '<button onclick="hantarSemulaRekod(\'' + penilaian + '\')" ' +
                'style="background:linear-gradient(135deg,#f59e0b,#d97706);color:white;border:none;padding:8px 18px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;">' +
                '✉️ HANTAR SEMULA SELEPAS BAIKI' +
                '</button></div>' +
                '</div>';
        }
        if (doc.status_semak === 'MENUNGGU_SEMAKAN') {
            const bilSemakan = doc.jumlah_semakan || (doc.sejarah_semakan ? doc.sejarah_semakan.length : 0);
            return '<div style="background:#f0f9ff;border:2px solid #7dd3fc;border-radius:10px;padding:12px 16px;">' +
                '<div style="font-weight:700;color:#0369a1;font-size:13px;">🔄 ' + label + ' — MENUNGGU SEMAKAN BALIK</div>' +
                '<div style="font-size:12px;color:#555;margin-top:3px;">Rekod telah dihantar semula untuk Semakan ke-' + (bilSemakan + 1) + '</div>' +
                '<div style="font-size:12px;color:#888;margin-top:2px;">Sila tunggu keputusan penyemak</div></div>';
        }
        if (doc.status_semak === 'DISEMAK') {
            const bilSemakan = doc.jumlah_semakan || (doc.sejarah_semakan ? doc.sejarah_semakan.length : 0);
            const pusingan = bilSemakan > 0 ? ' &nbsp;•&nbsp; Selesai dalam Semakan ke-' + bilSemakan : '';
            return '<div style="background:#f0fdf4;border:2px solid #86efac;border-radius:10px;padding:12px 16px;">' +
                '<div style="font-weight:700;color:#16a34a;font-size:13px;">✅ ' + label + ' — DISEMAK & DISAHKAN</div>' +
                '<div style="font-size:12px;color:#555;margin-top:3px;">Oleh: ' + (doc.disemak_oleh || '-') + pusingan + '</div>' +
                '</div>';
        }
        return '';
    }

    document.getElementById('statusP1Bar').innerHTML = buildBar(semakStatusMap.P1, 'Penilaian 1 (Jan–Mei)', 'P1');
    document.getElementById('statusP2Bar').innerHTML = buildBar(semakStatusMap.P2, 'Penilaian 2 (Jun–Okt)', 'P2');
}

// Guru hantar semula rekod selepas baiki
async function hantarSemulaRekod(penilaian) {
    const semakDoc = semakStatusMap[penilaian];
    if (!semakDoc || !semakDoc.id) { showToast('Rekod semakan tidak dijumpai', 'error'); return; }

    // Semak — jangan hantar semula kalau dah dalam MENUNGGU_SEMAKAN
    if (semakDoc.status_semak === 'MENUNGGU_SEMAKAN') {
        showToast('⚠️ Rekod sudah dihantar semula. Sila tunggu keputusan penyemak.', 'warning');
        return;
    }

    // Modal kecil — tanya nota optional
    const nota = prompt('Nota kepada penyemak (optional — boleh kosongkan):');
    if (nota === null) return; // user tekan Cancel

    showLoading('Menghantar semula...');
    try {
        const sejarah = semakDoc.sejarah_semakan || [];
        await db.collection('semakan_penilaian').doc(semakDoc.id).update({
            status_semak:     'MENUNGGU_SEMAKAN',
            nota_guru:        nota.trim(),
            tarikh_hantar_semula: getTimestamp(),
            updatedAt:        getTimestamp()
        });

        // Kemaskini local state
        semakStatusMap[penilaian].status_semak = 'MENUNGGU_SEMAKAN';
        semakStatusMap[penilaian].nota_guru = nota.trim();

        hideLoading();
        showToast('✅ Rekod berjaya dihantar semula kepada penyemak!', 'success');
        updateStatusBar();
    } catch(e) {
        showToast('Error: ' + e.message, 'error');
        hideLoading();
    }
}

function renderSenarai() {
    const tbody = document.getElementById('senaraiBody');
    tbody.innerHTML = '';
    if (!allSenaraiRekod.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:30px;color:#999;">Tiada rekod</td></tr>';
        return;
    }
    let bil = 1;
    allSenaraiRekod.forEach(rekod => {
        const p = getPenilaian(rekod.tarikh_string);
        const semakDoc = p ? semakStatusMap[p] : null;
        const dikunci = semakDoc && semakDoc.status_semak === 'DISEMAK';
        const pBadge = p === 'P1' ? '<span class="badge-p1">P1</span>'
                     : p === 'P2' ? '<span class="badge-p2">P2</span>' : '';
        const statusBadge = dikunci
            ? '<span style="background:#dcfce7;color:#16a34a;padding:3px 10px;border-radius:20px;font-size:12px;font-weight:700;">✅ DISEMAK</span>'
            : semakDoc && semakDoc.status_semak === 'PERLU_BAIKI'
            ? '<span style="background:#fef3c7;color:#92400e;padding:3px 10px;border-radius:20px;font-size:12px;font-weight:700;">⚠️ PERLU BAIKI</span>'
            : semakDoc && semakDoc.status_semak === 'MENUNGGU_SEMAKAN'
            ? '<span style="background:#e0f2fe;color:#0369a1;padding:3px 10px;border-radius:20px;font-size:12px;font-weight:700;">🔄 MENUNGGU</span>'
            : '<span style="background:#fff7ed;color:#ea580c;padding:3px 10px;border-radius:20px;font-size:12px;font-weight:700;">🔴 BELUM</span>';

        let editBtn, hapusBtn;
        if (dikunci) {
            editBtn = '<button class="btn btn-sm" style="background:#e5e7eb;color:#6b7280;cursor:not-allowed;" onclick=\'showDikunci("' + (semakDoc.disemak_oleh || '-') + '","' + (semakDoc.tarikh_semak || '') + '")\'>🔒 Dikunci</button>';
            hapusBtn = '<button class="btn btn-sm" style="background:#e5e7eb;color:#6b7280;cursor:not-allowed;">🚫</button>';
        } else {
            editBtn = '<button class="btn btn-sm btn-primary" onclick=\'loadRekodKeForm("' + rekod.id + '")\'>✏️ Edit</button>';
            hapusBtn = '<button class="btn btn-sm btn-danger" onclick=\'hapusRekod("' + rekod.id + '")\'>🗑️</button>';
        }

        const row = tbody.insertRow();
        row.innerHTML =
            '<td data-label="Bil">' + bil + '</td>' +
            '<td data-label="Topik"><strong>' + esc(rekod.topik) + '</strong><div class="rekod-meta">' + esc(rekod.topik_pembelajaran_main || '') + '</div></td>' +
            '<td data-label="Sub-topik">' + esc(rekod.sub_topik) + '</td>' +
            '<td data-label="Tarikh">' + esc(rekod.tarikh_string) + ' ' + pBadge + '</td>' +
            '<td data-label="Guru">' + (esc(rekod.nama_guru) || '<em>tiada nama</em>') + '</td>' +
            '<td data-label="Murid"><span class="badge badge-success">' + rekod.jumlah_murid + ' org</span></td>' +
            '<td data-label="Status">' + statusBadge + '</td>' +
            '<td data-label="Tindakan"><div class="table-actions">' +
                editBtn +
                '<button class="btn btn-sm btn-success" onclick=\'janaPDFById("' + rekod.id + '")\'>📄 PDF</button>' +
                hapusBtn +
            '</div></td>';
        bil++;
    });
}

// Klik Edit dalam senarai → load rekod ke form atas
async function loadRekodKeForm(rekodId) {
    showLoading('Memuatkan rekod...');
    try {
        const doc = await firestoreRetry(() => db.collection('rekod_pbd').doc(rekodId).get());
        if (!doc.exists) { showToast('Rekod tidak dijumpai', 'error'); hideLoading(); return; }
        const data = { id: doc.id, ...doc.data() };

        console.log('📋 Edit rekod data:', data);

        const tahun     = data.tahun || '';
        const fullKelas = data.kelas || '';
        // kelas field dalam Firestore = "LIMA HIGEN", tahun = "LIMA"
        // kelasOnly = "HIGEN"
        const kelasOnly = fullKelas.startsWith(tahun + ' ')
            ? fullKelas.slice((tahun + ' ').length).trim()
            : fullKelas.trim();

        // ── STEP 1: Set Tahun ─────────────────────────────────────
        document.getElementById('inputTahun').value = tahun;

        // ── STEP 2: Load & set Kelas ──────────────────────────────
        const selKelas = document.getElementById('inputKelas');
        selKelas.innerHTML = '<option value="">Pilih Kelas</option>';
        ((await pbdSenaraiKelas())[tahun] || []).forEach(k => selKelas.add(new Option(k, k)));
        selKelas.value = kelasOnly;
        selKelas.disabled = false;
        console.log('Kelas set:', kelasOnly, '| dropdown value:', selKelas.value);

        // ── STEP 3: Load murid untuk kelas ───────────────────────
        const tahunKelasKey = tahun + '_' + kelasOnly;
        console.log('Query tahun_kelas:', tahunKelasKey);
        const muridSnap = await firestoreRetry(() =>
            db.collection('murid')
                .where('tahun_kelas', '==', tahunKelasKey)
                .where('status', '==', 'AKTIF').get());
        allMurid = [];
        muridSnap.forEach(d => {
            const m = d.data();
            m.agama = m.agama || 'ISLAM';
            allMurid.push({ noKp: d.id, ...m });
        });
        allMurid.sort((a, b) => a.namaMurid.localeCompare(b.namaMurid));
        console.log('Murid loaded:', allMurid.length);

        // ── STEP 4: Load & set Subjek ─────────────────────────────
        const subjekSnap = await pbdSubjekAktif();
        allSubjekData = subjekSnap;

        const selSubjek = document.getElementById('inputSubjek');
        selSubjek.innerHTML = '<option value="">Pilih Subjek</option>';
        let subjekVal = '';
        let terlibat  = 'SEMUA';
        allSubjekData.forEach(s => {
            const val = s.id_subjek + '|' + s.subjek + '|' + (s.murid_terlibat || 'SEMUA');
            selSubjek.add(new Option(s.subjek, val));
            if (s.subjek === data.subjek) { subjekVal = val; terlibat = s.murid_terlibat || 'SEMUA'; }
        });
        selSubjek.value = subjekVal;
        selSubjek.disabled = false;
        console.log('Subjek set:', data.subjek, '| val:', subjekVal);

        // Filter murid ikut subjek
        if (terlibat === 'ISLAM') allMuridFiltered = allMurid.filter(m => m.agama === 'ISLAM');
        else if (terlibat === 'BUKAN_ISLAM') allMuridFiltered = allMurid.filter(m => m.agama === 'BUKAN_ISLAM');
        else allMuridFiltered = [...allMurid];

        // ── STEP 5: Load & set Topik ──────────────────────────────
        const semuaTopik = await pbdTopik(data.subjek, tahun, data.tahun_rekod);
        const topikList = semuaTopik.filter(t => t.is_subtopik === false);
        topikList.sort((a, b) => (a.urutan || 0) - (b.urutan || 0));

        const selTopik = document.getElementById('inputTopik');
        selTopik.innerHTML = '<option value="">Pilih Topik</option>';
        let topikVal = '';
        let topikId  = '';
        topikList.forEach(t => {
            const txt = t.topik + (t.topik_pembelajaran ? ' - ' + t.topik_pembelajaran : '');
            const val = t.id + '|' + t.topik + '|' + (t.topik_pembelajaran || '');
            selTopik.add(new Option(txt, val));
            if (t.topik === data.topik) { topikVal = val; topikId = t.id; }
        });
        selTopik.value = topikVal;
        selTopik.disabled = false;
        console.log('Topik set:', data.topik, '| id:', topikId);

        // ── STEP 6: Load & set Sub-Topik ──────────────────────────
        const selSubtopik = document.getElementById('inputSubtopik');
        selSubtopik.innerHTML = '<option value="">Pilih Sub-Topik</option>';
        if (topikId) {
            const stList = semuaTopik.filter(s => s.is_subtopik === true && s.parent_topik_id === topikId);
            stList.sort((a, b) => (a.urutan || 0) - (b.urutan || 0));
            stList.forEach(st => selSubtopik.add(new Option(st.topik_pembelajaran, st.topik_pembelajaran)));
        }
        selSubtopik.value = data.sub_topik || '';
        selSubtopik.disabled = false;
        console.log('SubTopik set:', data.sub_topik, '| dropdown:', selSubtopik.value);

        // ── STEP 7: Guru & Tarikh ─────────────────────────────────
        document.getElementById('inputNamaGuru').value = data.nama_guru || '';
        document.getElementById('inputTarikh').value   = data.tarikh_string || '';
        // Aktiviti MESTI dimuatkan: kemaskiniRekod() menulis semula medan ini, jadi
        // meninggalkannya kosong memadam catatan aktiviti asal guru.
        document.getElementById('inputAktiviti').value = data.aktiviti_kelas || '';
        medanDariRekod = true;

        // ── STEP 8: Render murid terus dari rekod ─────────────────
        currentRekodId = doc.id;
        currentPDFData = data;
        tetapSkala(skalaRekod(data));
        renderMuridFromRekod(data.murid || []);

        const badge = document.getElementById('modeBadge');
        badge.className   = 'mode-badge edit';
        badge.textContent = '✅ Kemaskini Rekod';
        document.getElementById('btnSimpan').textContent = '💾 Kemaskini Rekod';
        document.getElementById('btnPDF').style.display  = 'inline-flex';

        const kunci = await semakKunci(fullKelas, data.subjek, [data.tarikh_string], data.tahun_rekod);
        setKunciBorang(kunci);
        document.getElementById('muridSection').style.display = 'block';
        document.getElementById('emptyState').style.display   = 'none';
        updateAnalisis();
        tinggiCatatan();
        loadSenaraiRekod(fullKelas, data.subjek, tahunSemasa);

        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast(kunci ? kunci.sekat || 'Rekod ini sudah disahkan — paparan sahaja' : 'Rekod dimuatkan — sedia untuk edit', kunci ? 'warning' : 'info');

    } catch (e) {
        showToast('Error: ' + e.message, 'error');
        console.error('loadRekodKeForm error:', e);
    }
    hideLoading();
}

// ── PADAM ─────────────────────────────────────────────────────────────────────
function hapusRekod(rekodId) {
    hapusTargetId = rekodId;
    const rekod = allSenaraiRekod.find(r => r.id === rekodId);
    if (rekod) {
        document.getElementById('hapusMsg').innerHTML =
            'Adakah anda pasti mahu memadamkan rekod ini?<br><br>' +
            '<strong>Topik:</strong> ' + rekod.topik + '<br>' +
            '<strong>Kelas:</strong> ' + rekod.kelas + '<br>' +
            '<strong>Tarikh:</strong> ' + rekod.tarikh_string;
    }
    openModal('modalHapus');
}

async function confirmHapus() {
    if (!hapusTargetId) return;
    showLoading('Memadam...');
    closeModal('modalHapus');
    try {
        const dihapus = (await db.collection('rekod_pbd').doc(hapusTargetId).get()).data();
        const sekat = dihapus && await daftarSekat(dihapus.tahun_rekod, dihapus.kelas, dihapus.subjek, namaPeranti());
        if (sekat) { hideLoading(); showToast(sekat, 'error'); return; }
        await db.collection('rekod_pbd').doc(hapusTargetId).delete();
        if (dihapus) rkTunda(dihapus.kelas, dihapus.subjek, dihapus.tahun_rekod);
        showToast('✅ Rekod berjaya dipadamkan', 'success');

        // Jika rekod yang dipadam adalah yang sedang diedit, reset
        if (currentRekodId === hapusTargetId) {
            currentRekodId = null;
            currentPDFData = null;
            hideMuridSection();
        }
        hapusTargetId = null;

        const fullKelas  = document.getElementById('inputTahun').value + ' ' + document.getElementById('inputKelas').value;
        const subjekName = (document.getElementById('inputSubjek').value || '').split('|')[1] || '';
        await loadSenaraiRekod(fullKelas, subjekName, tahunSemasa);
    } catch (e) {
        showToast('Error: ' + e.message, 'error');
    }
    hideLoading();
}

function showDikunci(oleh, tarikh) {
    document.getElementById('dikunciInfo').innerHTML =
        '<div>👤 <strong>Disemak oleh:</strong> ' + (oleh || '-') + '</div>' +
        '<div>📅 <strong>Tarikh semak:</strong> ' + (tarikh || '-') + '</div>' +
        '<div style="margin-top:8px;color:#16a34a;">✅ Rekod ini telah disahkan pentadbir.</div>';
    openModal('modalRekodDikunci');
}

// ── PDF ───────────────────────────────────────────────────────────────────────
async function janaPDFById(rekodId) {
    showLoading('Memuatkan rekod...');
    try {
        const doc = await firestoreRetry(() => db.collection('rekod_pbd').doc(rekodId).get());
        if (!doc.exists) { showToast('Rekod tidak dijumpai', 'error'); hideLoading(); return; }
        currentPDFData = { id: doc.id, ...doc.data() };
        await janaPDF();
    } catch (e) {
        showToast('Error: ' + e.message, 'error');
        hideLoading();
    }
}

async function janaPDF() {
    if (!currentPDFData) { showToast('Tiada rekod untuk dijana', 'warning'); return; }
    showLoading('Menyediakan PDF...');
    try {
        await document.fonts.ready;
        const r = currentPDFData;

        document.getElementById('pdfNamaSekolah').textContent = 'SK SULTAN ISMAIL';
        document.getElementById('pdfTahunLabel').textContent = 'Tahun Akademik ' + (r.tahun_rekod || tahunSemasa);
        document.getElementById('pdfFooterDate').textContent = 'Dicetak: ' + new Date().toLocaleDateString('ms-MY', { day:'2-digit', month:'2-digit', year:'numeric' });
        document.getElementById('pdfGuru').textContent = r.nama_guru;
        document.getElementById('pdfTarikh').textContent = r.tarikh_string;
        document.getElementById('pdfSubjek').textContent = r.subjek;
        document.getElementById('pdfKelas').textContent = r.kelas;
        document.getElementById('pdfTopik').textContent = (r.topik || '') + (r.topik_pembelajaran_main ? ' — ' + r.topik_pembelajaran_main : '');
        document.getElementById('pdfSubtopik').textContent = r.sub_topik || '-';

        // Tulisan Jawi/Arab dari kanan; rumi dari kiri (jika tidak, hurufnya bertindih)
        ['pdfTopik', 'pdfSubtopik'].forEach(i => { const e = document.getElementById(i); e.classList.toggle('rumi', !/[\u0600-\u06FF]/.test(e.textContent)); });

        const tbody = document.getElementById('pdfMuridTbody');
        tbody.innerHTML = '';
        const tpCount = {1:0,2:0,3:0,4:0,5:0,6:0}, sk = skalaRekod(r);
        let menguasai = 0, belum = 0;
        const total = r.murid ? r.murid.length : 0;

        (r.murid || []).forEach(m => {
            const tp = parseInt(m.tp) || 0;                       // 0 = belum dinilai
            const pen = tp ? (m.penguasaan || 'Menguasai') : 'Belum dinilai';
            if (tp) { tpCount[tp]++; pen === 'Menguasai' ? menguasai++ : belum++; }
            const row = tbody.insertRow();
            row.innerHTML =
                '<td class="pdh-bil-col">' + m.bil + '</td>' +
                '<td style="padding:5px 6px;">' + esc(m.namaMurid) + '</td>' +
                '<td style="text-align:center;padding:5px 6px;"><span class="pdh-tp-ball tp-c' + warnaTP(tp, sk.maks) + '">' + (tp || '–') + '</span></td>' +
                '<td style="text-align:center;padding:5px 6px;"><span class="' + (pen === 'Menguasai' ? 'pdh-bdg-m' : 'pdh-bdg-b') + '">' + pen + '</span></td>' +
                '<td style="padding:5px 6px;font-size:9.5px;color:#475569;white-space:pre-wrap;overflow-wrap:anywhere;">' + esc(m.catatan || '—') + '</td>';
        });

        const tpColors = {1:'#dc2626',2:'#ea580c',3:'#d97706',4:'#65a30d',5:'#16a34a',6:'#0d9488'};
        let barHtml = '<table class="pdh-bar-tbl">';
        for (const i of sk.nom) {
            const cnt = tpCount[i];
            const pct = total > 0 ? ((cnt/total)*100).toFixed(1) : '0.0';
            const w = total > 0 ? Math.round((cnt/total)*100) : 0;
            barHtml += '<tr><td class="pdh-bar-lbl">TP ' + i + '</td>' +
                '<td><div class="pdh-bar-wrap"><div class="pdh-bar-fill" style="width:' + w + '%;background:' + tpColors[warnaTP(i, sk.maks)] + ';"></div></div></td>' +
                '<td class="pdh-bar-stat">' + cnt + ' murid (' + pct + '%)</td></tr>';
        }
        barHtml += '</table>';
        document.getElementById('pdfTPAnalysis').innerHTML = barHtml;

        const pM = total > 0 ? ((menguasai/total)*100).toFixed(1) : '0.0';
        const pB = total > 0 ? ((belum/total)*100).toFixed(1) : '0.0';
        document.getElementById('pdfMenguasaiCount').textContent = menguasai;
        document.getElementById('pdfMenguasaiInfo').textContent = pM + '% daripada ' + total + ' murid';
        document.getElementById('pdfBelumCount').textContent = belum;
        document.getElementById('pdfBelumInfo').textContent = pB + '% daripada ' + total + ' murid';

        const tmpl = document.getElementById('pdfTemplate');
        tmpl.classList.add('active');
        await new Promise(res => setTimeout(res, 300));

        const filename = 'RekodPBD_' + r.subjek.replace(/\s+/g,'_') + '_' + r.kelas.replace(/\s+/g,'_') + '_' + r.tarikh_string + '.pdf';
        await html2pdf().set({
            margin: [9, 0, 9, 0], filename,
            image: { type:'jpeg', quality:0.98 },
            html2canvas: { scale:2.5, useCORS:true, letterRendering:true, logging:false, allowTaint:true },
            pagebreak: { mode: ['css', 'legacy'], avoid: ['.pdh-tbl tbody tr', '.pdh-bar-tbl', '.pdh-pen-tbl'] },   // catatan panjang tidak terpotong dua
            jsPDF: { unit:'mm', format:'a4', orientation:'portrait', compress:true }
        }).from(tmpl).save();

        tmpl.classList.remove('active');
        showToast('PDF berjaya dijana!', 'success');
        hideLoading();
    } catch (e) {
        showToast('Error: ' + e.message, 'error');
        hideLoading();
    }
}

// ── NOTIFIKASI SEMAKAN — SENARAI PERLU DIPERBAIKI ────────────────────────────
async function renderNotiSemakan(kelas, subjek, tahunRekod, janjiSenarai) {
    const panel = document.getElementById('notiSemakanPanel');
    if (!panel) return;
    panel.style.display = 'none';
    panel.innerHTML = '';
    if (!kelas || !subjek) return;

    try {
        /* Padanan tepat ikut kelas penuh. Dahulu dipadankan ikut nama kelas sahaja, jadi
           LIMA INTEL menerima notis semakan EMPAT INTEL. */
        const [rekodList, semakMap] = await Promise.all([janjiSenarai, statusSemakan(kelas, subjek, tahunRekod)]);

        // Kira rekod PERLU_BAIKI dan status setiap penilaian
        const perluBaiki = [];
        (rekodList || []).forEach(data => {
            const bulan = data.tarikh_string ? parseInt(data.tarikh_string.substring(5,7)) : 0;
            const penilaian = bulan >= 1 && bulan <= 5 ? 'P1' : bulan >= 6 && bulan <= 10 ? 'P2' : null;
            if (!penilaian) return;
            const semak = semakMap[penilaian];
            if (semak && semak.status_semak === 'PERLU_BAIKI') {
                const key = data.topik + '|' + data.sub_topik;
                if (!perluBaiki.find(x => x.key === key)) {
                    perluBaiki.push({
                        key,
                        rekodId:   data.id,
                        topik:     data.topik || '-',
                        topikDesc: data.topik_pembelajaran_main || '',
                        subTopik:  data.sub_topik || '-',
                        namaGuru:  data.nama_guru || '-',
                        penilaian,
                        catatan:   semak.catatan_semak || '',
                        semakId:   semak.id,
                        _data: data
                    });
                }
            }
        });

        // Bina blok status MENUNGGU / DISEMAK untuk penilaian lain
        const statusBlocks = [];
        ['P1', 'P2'].forEach(p => {
            const semak = semakMap[p];
            if (!semak) return;
            const label = p === 'P1' ? 'Penilaian 1 (Jan–Mei)' : 'Penilaian 2 (Jun–Okt)';
            if (semak.status_semak === 'MENUNGGU_SEMAKAN') {
                const bil = semak.sejarah_semakan ? semak.sejarah_semakan.length + 1 : 1;
                statusBlocks.push(
                    '<div style="background:#f0f9ff;border:2px solid #7dd3fc;border-radius:10px;padding:12px 16px;margin-bottom:10px;">' +
                    '<div style="font-weight:700;color:#0369a1;">🔄 ' + label + ' — MENUNGGU SEMAKAN BALIK</div>' +
                    '<div style="font-size:13px;color:#555;margin-top:4px;">Rekod telah dihantar semula untuk Semakan ke-' + bil + '. Sila tunggu keputusan penyemak.</div>' +
                    '</div>'
                );
            } else if (semak.status_semak === 'DISEMAK') {
                const bil = semak.sejarah_semakan ? semak.sejarah_semakan.length : 1;
                statusBlocks.push(
                    '<div style="background:#f0fdf4;border:2px solid #86efac;border-radius:10px;padding:12px 16px;margin-bottom:10px;">' +
                    '<div style="font-weight:700;color:#16a34a;">✅ ' + label + ' — DISEMAK & DISAHKAN</div>' +
                    '<div style="font-size:13px;color:#555;margin-top:4px;">Selesai Semakan ke-' + bil + '. Oleh: ' + (semak.disemak_oleh || '-') + '</div>' +
                    '</div>'
                );
            }
        });

        if (perluBaiki.length === 0) {
            if (statusBlocks.length > 0) {
                panel.innerHTML = '<div style="padding:4px 0;">' + statusBlocks.join('') + '</div>';
                panel.style.display = 'block';
            }
            return;
        }

        // Ada rekod perlu baiki — bina jadual
        const rows = perluBaiki.map(r =>
            '<tr>' +
            '<td><strong>' + r.topik + '</strong>' +
                (r.topikDesc ? '<div style="font-size:12px;color:#888;">' + r.topikDesc + '</div>' : '') +
            '</td>' +
            '<td>' + r.subTopik + '</td>' +
            '<td>' + r.namaGuru + '</td>' +
            '<td><span style="background:#fef3c7;color:#92400e;padding:3px 10px;border-radius:20px;font-size:12px;font-weight:700;">' + r.penilaian + '</span></td>' +
            '<td><button class="btn-baiki" onclick="autoIsiBaiki(\'' + r.rekodId + '\')">✏️ BAIKI</button></td>' +
            '</tr>'
        ).join('');

        const catatanUnik = [...new Set(perluBaiki.map(r => r.catatan).filter(Boolean))];
        const catatanHtml = catatanUnik.length
            ? '<div style="margin-top:10px;padding:10px 14px;background:#fef9c3;border-radius:8px;font-size:13px;color:#92400e;">' +
              '💬 Catatan penyemak: <em>' + catatanUnik.join(' | ') + '</em></div>'
            : '';

        panel.innerHTML =
            (statusBlocks.length ? '<div style="padding:4px 0 8px;">' + statusBlocks.join('') + '</div>' : '') +
            '<div class="noti-perlu-baiki">' +
            '<div style="font-size:17px;font-weight:800;color:#b45309;">⚠️ REKOD PERLU DIPERBAIKI — ' + perluBaiki.length + ' rekod</div>' +
            catatanHtml +
            '<table class="noti-table">' +
            '<thead><tr>' +
            '<th>TOPIK</th><th>SUB-TOPIK</th><th>NAMA GURU</th><th>PENILAIAN</th><th>TINDAKAN</th>' +
            '</tr></thead>' +
            '<tbody>' + rows + '</tbody>' +
            '</table>' +
            '</div>';
        panel.style.display = 'block';

    } catch(e) {
        console.warn('Noti semakan error:', e.message);
    }
}

// Auto-isi form dan scroll ke rekod yang perlu dibaiki
async function autoIsiBaiki(rekodId) {
    await loadRekodKeForm(rekodId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('✏️ Rekod dimuatkan — sila baiki dan simpan semula', 'info');
}

// ── TANDA DROPDOWN SUBJEK ─────────────────────────────────────────────────────
// Tanda ikut status semakan P1 dan P2 untuk subjek tersebut
function getSubjekTanda(p1Status, p2Status) {
    const tanda = function(status) {
        if (status === 'PERLU_BAIKI')      return '⚠️';
        if (status === 'MENUNGGU_SEMAKAN') return '🔄';
        if (status === 'DISEMAK')          return '✅';
        return '';
    };
    const t1 = tanda(p1Status);
    const t2 = tanda(p2Status);
    if (t1 && t2) return t1 + ' P1 ' + t2 + ' P2';
    if (t1) return t1 + ' P1';
    if (t2) return t2 + ' P2';
    return '';
}

// ── MODAL HELPERS ─────────────────────────────────────────────────────────────
function openModal(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.add('active'); el.style.display = 'flex'; }
}
function closeModal(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.remove('active'); el.style.display = 'none'; }
}
document.addEventListener('click', e => {
    if (e.target.classList.contains('modal')) closeModal(e.target.id);
});
