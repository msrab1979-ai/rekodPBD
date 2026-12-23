// ============================================================================
// ADMIN PANEL — super admin masuk dengan Google
// Sistem Rekod PBD - SK Sultan Ismail
// ============================================================================

let currentAdminTab = 'murid';
let resetType = '';
let deleteSubjekItem = null;
let allRekodData = [];

// ============================================================================
// LOG MASUK
// ============================================================================

let adminGoogle = false;    // true = masuk dengan akaun Google super admin

document.addEventListener('DOMContentLoaded', mulaAdmin);

const bukaPanel = buka => {
    document.getElementById('loginScreen').style.display = buka ? 'none' : 'flex';
    document.getElementById('adminPanel').style.display = buka ? 'block' : 'none';
};
function mesejMasuk(teks, butang) {
    document.getElementById('masukMesej').textContent = teks || '';
    const b = document.getElementById('btnGoogle');
    b.style.display = butang ? '' : 'none'; if (butang) b.lastElementChild.textContent = butang;
}

/* Super admin masuk dengan Google dan diingat pada peranti itu: tiada kata laluan.
   Kata laluan lama hanya muncul selagi Google belum dihidupkan dalam Firebase. */
async function mulaAdmin() {
    if (KESELAMATAN_AKTIF) {
        localStorage.removeItem('adminRemembered');
        pbdSesiLog.then(() => { adminGoogle = true; bukaPanel(true); loadAdminData(); });
        return;
    }
    mesejMasuk('Menyemak akaun...');
    if (!await pbdGoogleHidup()) {
        mesejMasuk(''); document.getElementById('masukLama').style.display = '';
        if (localStorage.getItem('adminRemembered') === 'true') { bukaPanel(true); loadAdminData(); }
        return;
    }
    localStorage.removeItem('adminRemembered');
    firebase.auth().onAuthStateChanged(semakAdmin);
}

async function semakAdmin(user) {
    adminGoogle = false;
    if (!user) { bukaPanel(false); mesejMasuk('Guna akaun Google super admin. Tiada kata laluan diperlukan.', 'Log masuk dengan Google'); return; }
    mesejMasuk('Menyemak akaun...');
    try {
        const a = await pbdBacaAkaun(user);
        if (a.peranan !== 'admin' || a.keadaan !== 'ok') {
            bukaPanel(false); mesejMasuk(a.emel + ' bukan super admin. Minta super admin sedia ada menambah e-mel ini.', 'Guna akaun lain'); return;
        }
        adminGoogle = true; bukaPanel(true); loadAdminData();
    } catch (e) {
        console.error(e); bukaPanel(false); mesejMasuk('Akaun tidak dapat disemak. Semak internet, kemudian muat semula halaman.', 'Guna akaun lain');
    }
}

function masukGoogle() {
    firebase.auth().signInWithPopup(pbdPilihGoogle()).catch(e => { console.warn(e.code); mesejMasuk(pbdRalatGoogle(e), 'Log masuk dengan Google'); });
}

// ============================================================================
// PASSWORD VISIBILITY TOGGLE
// ============================================================================

function togglePasswordVisibility() {
    const passwordInput = document.getElementById('adminPassword');
    const toggleIcon = document.getElementById('passwordToggleIcon');
    
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleIcon.textContent = '🙈';
    } else {
        passwordInput.type = 'password';
        toggleIcon.textContent = '👁️';
    }
}

// ============================================================================
// LOGIN/LOGOUT
// ============================================================================

async function loginAdmin() {
    if (KESELAMATAN_AKTIF || await pbdGoogleHidup()) return;   // kata laluan tidak lagi diterima
    const password = document.getElementById('adminPassword').value;
    const rememberMe = document.getElementById('rememberMe').checked;
    
    if (!password) {
        showToast('Sila masukkan password', 'warning');
        return;
    }
    
    showLoading('Checking password...');
    
    try {
        const configDoc = await db.collection('config').doc('system_settings').get();
        const correctPassword = configDoc.exists ? configDoc.data().adminPassword : null;
        
        if (correctPassword && password === correctPassword) {
            if (rememberMe) {
                localStorage.setItem('adminRemembered', 'true');
            } else {
                localStorage.removeItem('adminRemembered');
            }
            
            document.getElementById('loginScreen').style.display = 'none';
            document.getElementById('adminPanel').style.display = 'block';
            loadAdminData();
            hideLoading();
        } else {
            showToast('Password salah!', 'error');
            hideLoading();
        }
    } catch (error) {
        console.error('Error checking password:', error);
        showToast('Error: ' + error.message, 'error');
        hideLoading();
    }
}

function logoutAdmin() {
    if (KESELAMATAN_AKTIF) { pbdLogKeluar(); return; }
    if (adminGoogle) { firebase.auth().signOut(); return; }   // semakAdmin memaparkan skrin log masuk
    localStorage.removeItem('adminRemembered');
    
    document.getElementById('loginScreen').style.display = 'block';
    document.getElementById('adminPanel').style.display = 'none';
    document.getElementById('adminPassword').value = '';
    document.getElementById('rememberMe').checked = false;
}

// ============================================================================
// TAB SWITCHING
// ============================================================================

function switchAdminTab(tabName) {
    currentAdminTab = tabName;
    
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.style.display = 'none';
    });
    
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    
    document.getElementById('tab-' + tabName).style.display = 'block';
    event.target.classList.add('active');
    
    if (tabName === 'murid') {
        loadMuridStats();
    } else if (tabName === 'reset') {
        loadTahunRekodDropdown();
    } else if (tabName === 'guru') {
        kgMuat(); agMuat();
    } else if (tabName === 'subjek') {
        loadSubjekList();
    } else if (tabName === 'sistem') {
        loadSystemSettings(); ttMuat();
    }
}

// ============================================================================
// TAB 1: MURID STATISTICS
// ============================================================================

async function kiraKoleksi(nama) {
    const o = firebase.app().options, user = firebase.auth().currentUser;
    const kepala = { 'Content-Type': 'application/json' };
    if (user) kepala.Authorization = 'Bearer ' + await user.getIdToken();
    const res = await fetch('https://firestore.googleapis.com/v1/projects/' + o.projectId +
        '/databases/(default)/documents:runAggregationQuery?key=' + o.apiKey, {
        method: 'POST', headers: kepala,
        body: JSON.stringify({ structuredAggregationQuery: {
            structuredQuery: { from: [{ collectionId: nama }] },
            aggregations: [{ alias: 'n', count: {} }] } })
    });
    const j = await res.json();
    if (!res.ok) throw new Error((j[0] || j).error.message);
    return Number(j[0].result.aggregateFields.n.integerValue).toLocaleString('ms-MY');
}

async function loadMuridStats() {
    showLoading('Loading statistics...');
    
    try {
        // Kiraan di pelayan. Dahulu memuat turun semua 16,000+ rekod untuk satu angka.
        const [nMurid, nRekod, nSubjek] = await Promise.all(
            ['murid', 'rekod_pbd', 'subjek'].map(kiraKoleksi));
        
        const tbody = document.getElementById('muridStatsBody');
        tbody.innerHTML = '';
        
        const stats = [
            { label: 'Jumlah Murid', value: nMurid, icon: '👥' },
            { label: 'Jumlah Rekod PBD', value: nRekod, icon: '📝' },
            { label: 'Jumlah Subjek', value: nSubjek, icon: '📚' }
        ];
        
        stats.forEach(stat => {
            const row = tbody.insertRow();
            row.innerHTML = '<td><strong>' + stat.icon + ' ' + stat.label + '</strong></td>' +
                           '<td><span class="badge badge-success">' + stat.value + '</span></td>';
        });
        
        hideLoading();
    } catch (error) {
        console.error('Error loading stats:', error);
        hideLoading();
    }
}

// ============================================================================
// CSV IMPORT
// ============================================================================

/* Senarai kelas (setiap awal tahun, atau bila-bila murid bertukar kelas).
   No. KP ialah pengenal murid:
     sudah ada  → tahun + kelas dikemas kini; nama, agama dan jantina asal kekal
     belum ada  → didaftarkan sebagai murid baharu
   rekod_pbd TIDAK disentuh: rekod tahun lepas kekal di bawah kelas lamanya.
   Murid yang tiada dalam senarai tidak pernah dipadam. Jika admin menanda
   kotaknya, status mereka menjadi TAMAT (jantina masih diperlukan dashboard). */
let csvPelan = null;

function openImportCSVModal() {
    document.getElementById('csvFileInput').value = '';
    document.getElementById('csvPreview').style.display = 'none';
    document.getElementById('btnImportCSV').disabled = true;
    csvPelan = null;
    openModal('modalImportCSV');
}

function previewCSV() {
    const file = document.getElementById('csvFileInput').files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => parseCSV(e.target.result);
    reader.readAsText(file);
}

/* Excel menyimpan nama yang ada koma dalam tanda petikan, dan sesetengah
   tetapan bahasa menggunakan ; sebagai pemisah. */
function csvBaris(text) {
    text = text.replace(/^\uFEFF/, '');
    const kepala = text.split(/\r?\n/)[0];
    const p = (kepala.match(/;/g) || []).length > (kepala.match(/,/g) || []).length ? ';' : ',';
    const out = []; let baris = [], sel = '', petik = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (petik) {
            if (c === '"' && text[i + 1] === '"') { sel += '"'; i++; }
            else if (c === '"') petik = false;
            else sel += c;
        }
        else if (c === '"') petik = true;
        else if (c === p) { baris.push(sel); sel = ''; }
        else if (c === '\n') { baris.push(sel); out.push(baris); baris = []; sel = ''; }
        else if (c !== '\r') sel += c;
    }
    if (sel || baris.length) { baris.push(sel); out.push(baris); }
    return out.map(b => b.map(x => x.trim())).filter(b => b.some(Boolean));
}

const CSV_TAHUN = ['SATU', 'DUA', 'TIGA', 'EMPAT', 'LIMA', 'ENAM'];

/* Fungsi tulen: senarai fail + murid sedia ada → apa yang akan berlaku. */
function csvBinaPelan(baris, sedia) {
    const kepala = baris[0].map(h => h.toUpperCase());
    const cari = f => kepala.findIndex(f);
    const k = {
        noKp: cari(h => h.includes('NO') && (h.includes('KP') || h.includes('IC') || h.includes('KAD PENGENALAN'))),
        nama: cari(h => h.includes('NAMA') && !h.includes('KELAS')),
        tahun: cari(h => h.includes('TAHUN') || h.includes('DARJAH')),
        kelas: cari(h => h.includes('KELAS') || h.includes('CLASS')),
        jantina: cari(h => h.includes('JANTINA') || h.includes('GENDER'))
    };
    const tiada = Object.keys(k).filter(x => k[x] < 0);
    if (tiada.length) return { ralat: 'Lajur tidak dijumpai dalam fail: ' + tiada.join(', ') };

    const kunciKp = x => String(x || '').replace(/[\s-]/g, '').toUpperCase();
    const kunciNama = x => String(x || '').toUpperCase().replace(/[^A-Z]/g, '');
    const ikutKp = {}, ikutNama = {};
    sedia.forEach(m => { ikutKp[kunciKp(m.id)] = m; (ikutNama[kunciNama(m.namaMurid)] = ikutNama[kunciNama(m.namaMurid)] || []).push(m); });

    const P = { pindah: [], sama: [], baharu: [], serupa: [], masalah: [], tiada: [] };
    const nampak = new Set();
    baris.slice(1).forEach((b, i) => {
        const kp = kunciKp(b[k.noKp]), nama = (b[k.nama] || '').toUpperCase();
        let tahun = (b[k.tahun] || '').toUpperCase().replace(/^(TAHUN|DARJAH)\s+/, '');
        if (/^[1-6]$/.test(tahun)) tahun = CSV_TAHUN[tahun - 1];
        let kelas = (b[k.kelas] || '').toUpperCase().replace(/\s+/g, ' ');
        /* "1 INTEL" atau "SATU INTEL" dalam lajur kelas → "INTEL" */
        const ti = CSV_TAHUN.indexOf(tahun);
        if (ti >= 0) kelas = kelas.replace(new RegExp('^(' + (ti + 1) + '|' + tahun + ')\\s+'), '');
        let jantina = (b[k.jantina] || '').toUpperCase();
        jantina = { L: 'LELAKI', P: 'PEREMPUAN' }[jantina] || jantina;

        const salah = !kp ? 'No. KP kosong'
            : /E\+/.test(kp) ? 'No. KP rosak oleh Excel (' + b[k.noKp] + ')'
            : kp.includes('/') ? 'No. KP tidak sah'
            : nampak.has(kp) ? 'No. KP berulang dalam fail'
            : ti < 0 ? 'Tahun tidak dikenali (' + (b[k.tahun] || 'kosong') + ')'
            : !kelas ? 'Kelas kosong' : !nama ? 'Nama kosong' : '';
        if (salah) { P.masalah.push({ baris: i + 2, nama, sebab: salah }); return; }
        nampak.add(kp);

        const ada = ikutKp[kp];
        const m = { id: ada ? ada.id : kp, nama, tahun, kelas, jantina };
        if (ada) {
            m.dari = (ada.tahun + ' ' + ada.kelas).trim(); m.nama = ada.namaMurid || nama;
            (ada.tahun === tahun && ada.kelas === kelas && ada.status === 'AKTIF' ? P.sama : P.pindah).push(m);
        } else if (jantina !== 'LELAKI' && jantina !== 'PEREMPUAN') {
            P.masalah.push({ baris: i + 2, nama, sebab: 'Jantina tidak dikenali' });
        } else P.baharu.push(m);
    });
    P.tiada = sedia.filter(m => m.status === 'AKTIF' && !nampak.has(kunciKp(m.id)));
    /* Nama sama, No. KP lain: mungkin salah taip, dan sejarah murid akan terputus. */
    const tiadaId = new Set(P.tiada.map(m => m.id));
    P.serupa = P.baharu.map(m => ({ m, lama: (ikutNama[kunciNama(m.nama)] || []).find(x => tiadaId.has(x.id)) })).filter(x => x.lama);
    return P;
}

async function parseCSV(text) {
    const btn = document.getElementById('btnImportCSV');
    btn.disabled = true; csvPelan = null;
    const baris = csvBaris(text);
    if (baris.length < 2) { showToast('Fail kosong atau tidak sah', 'error'); return; }
    showLoading('Membandingkan dengan senarai murid...');
    try {
        const snap = await firestoreRetry(() => db.collection('murid').get());
        const sedia = []; snap.forEach(d => sedia.push({ ...d.data(), id: d.id }));
        const P = csvBinaPelan(baris, sedia);
        if (P.ralat) { showToast(P.ralat, 'error'); return; }
        P.sedia = sedia; csvPelan = P;
        csvPapar(P);
        btn.disabled = !(P.pindah.length + P.baharu.length + P.tiada.length);
    } catch (e) {
        console.error(e); showToast('Ralat: ' + e.message, 'error');
    } finally { hideLoading(); }
}

function csvPapar(P) {
    const senarai = (tajuk, a, f, nota) => a.length ? `<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:600">${tajuk}: ${a.length}</summary>${nota ? `<p style="margin:6px 0">${nota}</p>` : ''}<div style="max-height:180px;overflow:auto;font-size:14px">${a.map(x => `<div style="padding:3px 0;border-bottom:1px solid #eee">${f(x)}</div>`).join('')}</div></details>` : '';
    const kiraan = {};
    [...P.pindah, ...P.sama, ...P.baharu].forEach(m => { const x = m.tahun + ' ' + m.kelas; kiraan[x] = (kiraan[x] || 0) + 1; });
    const kelas = Object.keys(kiraan).sort((a, b) => CSV_TAHUN.indexOf(a.split(' ')[0]) - CSV_TAHUN.indexOf(b.split(' ')[0]) || a.localeCompare(b));
    document.getElementById('csvRingkasan').innerHTML =
        `<div class="alert alert-info"><strong>${P.pindah.length}</strong> murid bertukar kelas, <strong>${P.baharu.length}</strong> murid baharu, <strong>${P.sama.length}</strong> tiada perubahan.</div>`
        + (P.masalah.length ? `<div class="alert alert-danger"><strong>${P.masalah.length} baris tidak akan diimport.</strong> ${P.masalah.slice(0, 8).map(x => `Baris ${x.baris}${x.nama ? ' (' + esc(x.nama) + ')' : ''}: ${esc(x.sebab)}`).join('. ')}${P.masalah.length > 8 ? '. Dan lain-lain' : ''}.</div>` : '')
        + (P.serupa.length ? `<div class="alert alert-danger"><strong>Semak No. KP ${P.serupa.length} murid ini.</strong> Nama sama dengan murid sedia ada tetapi No. KP berbeza. Jika diteruskan, rekod lama mereka tidak akan bersambung.<br>${P.serupa.map(x => `${esc(x.m.nama)}: fail ${esc(x.m.id)}, sistem ${esc(x.lama.id)}`).join('<br>')}</div>` : '')
        + senarai('Bertukar kelas', P.pindah, m => `${esc(m.nama)}: ${esc(m.dari)} → <strong>${esc(m.tahun + ' ' + m.kelas)}</strong>`)
        + senarai('Murid baharu', P.baharu, m => `${esc(m.nama)}: ${esc(m.tahun + ' ' + m.kelas)}`)
        + senarai('Bilangan murid setiap kelas', kelas, x => `${esc(x)}: ${kiraan[x]} murid`)
        + senarai('Tiada dalam fail', P.tiada, m => `${esc(m.namaMurid)}: ${esc(m.tahun + ' ' + m.kelas)}`, 'Biasanya murid Tahun 6 yang tamat atau murid yang berpindah sekolah.')
        + (P.tiada.length ? `<label style="display:flex;gap:10px;margin-top:12px;align-items:flex-start"><input type="checkbox" id="csvTamat" style="width:20px;height:20px;flex:none"><span>Tandakan ${P.tiada.length} murid yang tiada dalam fail sebagai TAMAT. Mereka hilang daripada senarai kelas, tetapi rekod PBD mereka kekal. Jangan tanda jika fail ini hanya mengandungi sebahagian kelas.</span></label>` : '');
    document.getElementById('csvPreview').style.display = 'block';
}

/* Salinan senarai sebelum perubahan, dalam format yang boleh diimport semula. */
function csvSandaran(sedia) {
    const q = x => '"' + String(x || '').replace(/"/g, '""') + '"';
    const isi = 'NO_KP,NAMA_MURID,TAHUN,KELAS,JANTINA\n' + sedia.filter(m => m.status === 'AKTIF')
        .map(m => [m.id, m.namaMurid, m.tahun, m.kelas, m.jantina].map(q).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + isi], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'senarai-murid-sebelum-import-' + tarikhTempatan(new Date()) + '.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function importCSV() {
    const P = csvPelan;
    if (!P) return;
    csvPelan = null;                       // tekan dua kali = satu import
    const batal = () => { csvPelan = P; };
    const tanda = document.getElementById('csvTamat');
    const tamat = tanda && tanda.checked ? P.tiada : [];
    if (!(P.pindah.length + P.baharu.length + tamat.length)) { showToast('Tiada perubahan untuk disimpan', 'warning'); return batal(); }
    let sesi = '';
    try { sesi = await dapatkanTahunSemasa(); } catch (e) { showToast('Ralat: ' + e.message, 'error'); return batal(); }
    const amaran = P.pindah.length > 50
        ? `\n\nSesi semasa sistem ialah ${sesi}. Selepas ini guru tidak boleh membuat rekod ${sesi} BAHARU untuk kelas lama. Pastikan PBD ${sesi} sudah siap jika ini senarai tahun depan.` : '';
    if (!confirm(`${P.pindah.length} murid bertukar kelas\n${P.baharu.length} murid baharu\n${tamat.length} murid ditanda TAMAT${amaran}\n\nTeruskan?`)) return batal();

    closeModal('modalImportCSV');
    showLoading('Menyimpan senarai...');
    try {
        csvSandaran(P.sedia);
        const kini = () => firebase.firestore.FieldValue.serverTimestamp();
        const kerja = [
            ...P.pindah.map(m => [m.id, { tahun: m.tahun, kelas: m.kelas, tahun_kelas: m.tahun + '_' + m.kelas, status: 'AKTIF', updatedAt: kini() }, 1]),
            ...P.baharu.map(m => [m.id, { noKp: m.id, namaMurid: m.nama, tahun: m.tahun, kelas: m.kelas, jantina: m.jantina, agama: 'ISLAM', status: 'AKTIF',
                tahun_kelas: m.tahun + '_' + m.kelas, searchName: m.nama.toLowerCase(), tarikhDaftar: kini(), updatedAt: kini() }, 0]),
            ...tamat.map(m => [m.id, { status: 'TAMAT', updatedAt: kini() }, 1])
        ];
        for (let i = 0; i < kerja.length; i += 400) {
            const batch = db.batch();
            kerja.slice(i, i + 400).forEach(([id, data, ada]) => {
                const ref = db.collection('murid').doc(id);
                ada ? batch.update(ref, data) : batch.set(ref, data);
            });
            await batch.commit();
            showLoading('Menyimpan senarai... ' + Math.min(i + 400, kerja.length) + '/' + kerja.length);
        }
        const pecah = s => { const [t, ...k] = String(s || '').split(' '); return [t, k.join(' ')]; };
        await pbdKemasKelas([...P.pindah.flatMap(m => [[m.tahun, m.kelas], pecah(m.dari)]), ...P.baharu.map(m => [m.tahun, m.kelas]), ...tamat.map(m => [m.tahun, m.kelas])]);
        hideLoading();
        showToast(`Siap. ${P.pindah.length} bertukar kelas, ${P.baharu.length} baharu, ${tamat.length} tamat.`, 'success');
        loadMuridStats();
    } catch (error) {
        console.error('Error:', error); await pbdKemasKelas(); hideLoading();
        showToast('Import terhenti: ' + error.message + '. Import semula fail yang sama untuk menyambung.', 'error');
    }
}

function downloadTemplate() {
    const csv = 'NO_KP,NAMA_MURID,TAHUN,KELAS,JANTINA\n' +
                '130000110987,AHMAD BIN ALI,ENAM,INTEL,LELAKI\n' +
                '1,SITI BINTI OMAR,ENAM,INTEL,PEREMPUAN';
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_murid.csv';
    a.click();
    window.URL.revokeObjectURL(url);
    
    showToast('✅ Template dimuat turun', 'success');
}

// ============================================================================
// TAB 2: RESET DATABASE
// ============================================================================

// --- LOAD DROPDOWN TAHUN dari rekod_pbd.tahun_rekod ---
async function loadTahunRekodDropdown() {
    try {
        const years = new Set(senaraiSesi(await dapatkanTahunSemasa()));
        const tahuns = new Set(TAHUN_LIST);
        allRekodData = [];
        const peta = await pbdSenaraiKelas();
        TAHUN_LIST.forEach(t => (peta[t] || []).forEach(k => allRekodData.push({ tahun: t, kelas: t + ' ' + k })));

        // Dropdown Year
        const selYear = document.getElementById('resetTahunRekod');
        if (selYear) {
            selYear.innerHTML = '<option value="semua">🌍 Semua Year</option>';
            Array.from(years).sort().forEach(y => selYear.add(new Option(y, y)));
        }

        // Dropdown Tahun — sort ikut urutan SATU..ENAM
        const tahunOrder = { 'SATU':1, 'DUA':2, 'TIGA':3, 'EMPAT':4, 'LIMA':5, 'ENAM':6 };
        const selTahun = document.getElementById('resetTahun');
        if (selTahun) {
            selTahun.innerHTML = '<option value="semua">🌍 Semua Tahun</option>';
            Array.from(tahuns)
                .sort((a, b) => (tahunOrder[a] || 99) - (tahunOrder[b] || 99))
                .forEach(t => selTahun.add(new Option(t, t)));
        }

        // Initial load kelas dropdown
        updateKelasDd();
    } catch (e) {
        console.error('Error loading tahun dropdown:', e);
    }
}

// --- Update Kelas dropdown ikut Year + Tahun yang dipilih ---
function updateKelasDd() {
    const selYear = document.getElementById('resetTahunRekod');
    const selTahun = document.getElementById('resetTahun');
    const selKelas = document.getElementById('resetKelas');
    if (!selKelas) return;

    const year = selYear ? selYear.value : 'semua';
    const tahun = selTahun ? selTahun.value : 'semua';

    const kelasSet = new Set();
    allRekodData.forEach(d => {
        if (tahun !== 'semua' && d.tahun !== tahun) return;
        if (d.kelas) kelasSet.add(d.kelas);
    });

    selKelas.innerHTML = '<option value="semua">🌍 Semua Kelas</option>';
    Array.from(kelasSet).sort().forEach(k => selKelas.add(new Option(k, k)));
}

// --- CONFIRM RESET: tunjukkan tahun dalam mesej ---
function confirmReset(type) {
    resetType = type;
    
    const messages = {
        'murid': { title: 'RESET MURID', message: 'Padam SEMUA murid?' },
        'rekod': { title: 'RESET REKOD', message: '' },
        'subjek': { title: 'RESET SUBJEK', message: 'Padam SEMUA subjek/topik?' },
        'semua': { title: 'RESET SEMUA', message: 'BAHAYA! Padam SEMUA DATA?' }
    };
    
    const msg = messages[type];

    // Rekod: tunjukkan year + tahun yang dipilih dalam mesej
    if (type === 'rekod') {
        const selYear = document.getElementById('resetTahunRekod');
        const selTahun = document.getElementById('resetTahun');
        const year = selYear ? selYear.value : 'semua';
        const tahun = selTahun ? selTahun.value : 'semua';

        if (year === 'semua' && tahun === 'semua') {
            msg.message = 'Padam SEMUA rekod PBD (semua year, semua tahun)?';
        } else if (year !== 'semua' && tahun === 'semua') {
            msg.message = 'Padam rekod PBD year ' + year + ' (semua tahun)?';
        } else if (year === 'semua' && tahun !== 'semua') {
            msg.message = 'Padam rekod PBD tahun ' + tahun + ' (semua year)?';
        } else {
            msg.message = 'Padam rekod PBD year ' + year + ', tahun ' + tahun + '?';
        }
    }
    
    document.getElementById('resetWarningTitle').textContent = msg.title;
    document.getElementById('resetWarningMessage').textContent = msg.message;
    const medan = document.getElementById('resetConfirmPassword');
    medan.value = ''; medan.type = adminGoogle ? 'text' : 'password';
    document.getElementById('resetConfirmLabel').textContent = adminGoogle
        ? 'Taip PADAM untuk pengesahan. Google akan meminta anda memilih akaun sekali lagi.' : 'Taip password untuk pengesahan:';
    
    openModal('modalConfirmReset');
}

// --- EXECUTE RESET: filter rekod by tahun_rekod ---
async function executeReset() {
    const password = document.getElementById('resetConfirmPassword').value;
    
    /* Dahulu kata laluan ini tertulis dalam kod DAN dalam placeholder borang —
       sesiapa yang membuka modal nampak kunci untuk memadam semua data. */
    try {
        let sah;
        if (adminGoogle) {
            if (password.trim().toUpperCase() !== 'PADAM') { showToast('Taip PADAM untuk meneruskan', 'error'); return; }
            const user = firebase.auth().currentUser;
            await user.reauthenticateWithPopup(pbdPilihGoogle(user.email));
            sah = true;
        } else {
            const c = await db.collection('config').doc('system_settings').get();
            sah = !!password && password === (c.data() || {}).adminPassword;
        }
        if (!sah) throw new Error('salah');
    } catch (e) {
        showToast(adminGoogle ? pbdRalatGoogle(e) : 'Kata laluan salah atau tidak dapat disahkan', 'error');
        return;
    }
    
    closeModal('modalConfirmReset');
    showLoading('Resetting...');
    
    try {
        if (resetType === 'murid') {
            await resetCollection('murid');
        } else if (resetType === 'rekod') {
            const selYear = document.getElementById('resetTahunRekod');
            const selTahun = document.getElementById('resetTahun');
            const year = selYear ? selYear.value : 'semua';
            const tahun = selTahun ? selTahun.value : 'semua';
            await resetRekodByFilter(year, tahun);
        } else if (resetType === 'subjek') {
            await resetCollection('subjek');
            await resetCollection('topik_pembelajaran');
        } else if (resetType === 'semua') {
            await resetCollection('murid');
            await resetCollection('rekod_pbd');
            await resetCollection('ringkasan_pbd');
            await resetCollection('subjek');
            await resetCollection('topik_pembelajaran');
        }
        
        if (resetType === 'murid' || resetType === 'semua') await pbdKemasKelas();
        if (resetType === 'subjek' || resetType === 'semua') await pbdKemasVersi();
        showToast('✅ Reset berjaya', 'success');
        loadMuridStats();
        hideLoading();
    } catch (error) {
        console.error('Error:', error);
        showToast('Error: ' + error.message, 'error');
        hideLoading();
    }
}

// --- Padam semua doc dalam collection ---
async function resetCollection(collectionName) {
    const batchSize = 500;
    
    while (true) {
        const snapshot = await db.collection(collectionName).limit(batchSize).get();
        if (snapshot.empty) break;
        
        const batch = db.batch();
        snapshot.docs.forEach(doc => batch.delete(doc.ref));
        await batch.commit();
    }
}

// --- Padam rekod_pbd WHERE year + tahun (dynamic filter) ---
async function resetRekodByFilter(year, tahun) {
    const batchSize = 500;

    while (true) {
        let query = db.collection('rekod_pbd');
        if (year !== 'semua') query = query.where('tahun_rekod', '==', year);
        if (tahun !== 'semua') query = query.where('tahun', '==', tahun);
        query = query.limit(batchSize);

        const snapshot = await query.get();
        if (snapshot.empty) break;

        const batch = db.batch();
        snapshot.docs.forEach(doc => batch.delete(doc.ref));
        await batch.commit();
    }

    // Ringkasan dashboard bagi rekod yang dipadam
    let r = db.collection('ringkasan_pbd');
    if (year !== 'semua') r = r.where('sesi', '==', year);
    const ringkas = (await r.get()).docs.filter(d => tahun === 'semua' || d.data().tahun === tahun);
    for (let i = 0; i < ringkas.length; i += 100) {
        const batch = db.batch();
        ringkas.slice(i, i + 100).forEach(d => batch.delete(d.ref));
        await batch.commit();
    }
}

/* Kira semula semua ringkasan dashboard bagi sesi semasa. Biasanya tidak perlu:
   ringkasan dikemas kini sendiri setiap kali guru menyimpan rekod. */
async function kiraSemulaDashboard() {
    try {
        const sesi = await dapatkanTahunSemasa();
        if (!confirm('Kira semula dashboard sesi ' + sesi + '?\n\nSemua rekod sesi ini dibaca sekali (boleh melebihi 16,000 bacaan Firestore). Rekod guru tidak diubah.')) return;
        showLoading('Mengira semula...');
        const n = await rkSemua(sesi, (i, jum) => showLoading('Mengira kelas ' + i + '/' + jum));
        showToast('✅ Dashboard ' + sesi + ' dikemas kini: ' + n + ' kelas-subjek', 'success');
    } catch (e) { console.error(e); showToast('Ralat: ' + e.message, 'error'); }
    hideLoading();
}

// ============================================================================
// TAB 4: SUBJEK MANAGEMENT
// ============================================================================

async function loadSubjekList() {
    console.log('🔍 loadSubjekList START');
    
    try {
        showLoading('Loading...');
        console.log('🔍 db defined?', typeof db, 'showLoading?', typeof showLoading);
        console.log('🔍 calling db.collection(subjek).get()...');
        const snapshot = await db.collection('subjek').get();
        console.log('🔍 snapshot received, size:', snapshot.size);
        const tbody = document.getElementById('subjekTableBody');
        console.log('🔍 tbody found:', !!tbody);
        tbody.innerHTML = '';
        
        if (snapshot.empty) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 40px;">Tiada subjek</td></tr>';
            hideLoading();
            return;
        }
        
        const subjekList = [];
        snapshot.forEach(doc => {
            subjekList.push({ id: doc.id, ...doc.data() });
        });
        
        subjekList.sort((a, b) => (a.urutan || 0) - (b.urutan || 0));
        
        let counter = 1;
        subjekList.forEach(subjek => {
            const statusBadge = subjek.aktif ? 
                '<span class="badge badge-success">AKTIF</span>' : 
                '<span class="badge" style="background: #999;">TIDAK AKTIF</span>';
            
            let muridBadge = '';
            if (subjek.murid_terlibat === 'SEMUA') {
                muridBadge = '<span class="badge" style="background: #10b981; color: white;">🌍 SEMUA</span>';
            } else if (subjek.murid_terlibat === 'ISLAM') {
                muridBadge = '<span class="badge" style="background: #3b82f6; color: white;">☪️ ISLAM</span>';
            } else if (subjek.murid_terlibat === 'BUKAN_ISLAM') {
                muridBadge = '<span class="badge" style="background: #8b5cf6; color: white;">✝️ BUKAN ISLAM</span>';
            }
            
            const row = tbody.insertRow();
            row.innerHTML = '<td>' + counter + '</td>' +
                '<td><strong>' + subjek.subjek + '</strong></td>' +
                '<td>' + (subjek.urutan || '-') + '</td>' +
                '<td>' + statusBadge + '</td>' +
                '<td>' + muridBadge + '</td>' +
                '<td><div class="table-actions">' +
                '<button class="btn btn-sm btn-primary" onclick=\'editSubjek("' + subjek.id + '")\'>✏️</button>' +
                '<button class="btn btn-sm btn-danger" onclick=\'deleteSubjek("' + subjek.id + '", "' + subjek.subjek + '")\'>🗑️</button>' +
                '</div></td>';
            
            counter++;
        });
        
        hideLoading();
        console.log('🔍 loadSubjekList DONE');
    } catch (error) {
        console.error('🔴 loadSubjekList ERROR:', error);
        hideLoading();
    }
}

function openAddSubjekModal() {
    document.getElementById('modalSubjekTitle').textContent = '➕ Tambah Subjek';
    document.getElementById('editSubjekId').value = '';
    document.getElementById('inputSubjekNama').value = '';
    document.getElementById('inputSubjekUrutan').value = '';
    document.getElementById('inputMuridTerlibat').value = '';
    document.getElementById('inputSubjekAktif').checked = true;
    openModal('modalSubjek');
}

async function editSubjek(subjekId) {
    showLoading('Loading...');
    
    try {
        const doc = await db.collection('subjek').doc(subjekId).get();
        
        if (!doc.exists) {
            showToast('Subjek tidak dijumpai', 'error');
            hideLoading();
            return;
        }
        
        const data = doc.data();
        
        document.getElementById('modalSubjekTitle').textContent = '✏️ Edit Subjek';
        document.getElementById('editSubjekId').value = subjekId;
        document.getElementById('inputSubjekNama').value = data.subjek;
        document.getElementById('inputSubjekUrutan').value = data.urutan || '';
        document.getElementById('inputMuridTerlibat').value = data.murid_terlibat || '';
        document.getElementById('inputSubjekAktif').checked = data.aktif;
        
        openModal('modalSubjek');
        hideLoading();
    } catch (error) {
        console.error('Error:', error);
        hideLoading();
    }
}

async function saveSubjek() {
    const subjekId = document.getElementById('editSubjekId').value;
    const subjekNama = document.getElementById('inputSubjekNama').value.trim().toUpperCase();
    const urutan = parseInt(document.getElementById('inputSubjekUrutan').value);
    const muridTerlibat = document.getElementById('inputMuridTerlibat').value;
    const aktif = document.getElementById('inputSubjekAktif').checked;
    
    if (!subjekNama || !urutan || !muridTerlibat) {
        showToast('Sila lengkapkan borang', 'warning');
        return;
    }
    
    showLoading('Saving...');
    
    try {
        const subjekData = {
            subjek: subjekNama,
            urutan: urutan,
            murid_terlibat: muridTerlibat,
            aktif: aktif,
            updatedAt: getTimestamp()
        };
        
        if (subjekId) {
            await db.collection('subjek').doc(subjekId).update(subjekData);
            await pbdKemasVersi();
            showToast('✅ Subjek dikemaskini', 'success');
        } else {
            const allSubjek = await db.collection('subjek').get();
            let maxId = 0;
            allSubjek.forEach(doc => {
                const id = parseInt(doc.data().id_subjek);
                if (!isNaN(id) && id > maxId) maxId = id;
            });
            
            subjekData.id_subjek = (maxId + 1).toString();
            subjekData.createdAt = getTimestamp();
            
            await db.collection('subjek').add(subjekData);
            await pbdKemasVersi();
            showToast('✅ Subjek ditambah', 'success');
        }
        
        closeModal('modalSubjek');
        loadSubjekList();
        hideLoading();
    } catch (error) {
        console.error('Error:', error);
        showToast('Error: ' + error.message, 'error');
        hideLoading();
    }
}

async function deleteSubjek(subjekId, subjekNama) {
    showLoading('Checking...');
    
    try {
        const doc = await db.collection('subjek').doc(subjekId).get();
        const id_subjek = doc.data().id_subjek;
        
        const topikCheck = await db.collection('topik_pembelajaran')
            .where('id_subjek', '==', id_subjek)
            .limit(1)
            .get();
        
        hideLoading();
        
        if (!topikCheck.empty) {
            alert('❌ Tidak boleh padam!\n\nSubjek "' + subjekNama + '" mempunyai topik.');
            return;
        }
        
        if (confirm('Padam subjek "' + subjekNama + '"?')) {
            showLoading('Deleting...');
            await db.collection('subjek').doc(subjekId).delete();
            await pbdKemasVersi();
            showToast('✅ Subjek dipadam', 'success');
            loadSubjekList();
            hideLoading();
        }
    } catch (error) {
        console.error('Error:', error);
        hideLoading();
    }
}

// ============================================================================
// TAB 5: SYSTEM SETTINGS
// ============================================================================

let currentLogoBase64 = null;

function previewLogo(event) {
    var file = event.target.files[0];
    if (!file) return;
    if (file.size > 200000) { showToast('⚠️ Logo terlalu besar. Max 200KB', 'error'); return; }
    var reader = new FileReader();
    reader.onload = function(e) {
        currentLogoBase64 = e.target.result;
        document.getElementById('logoPreview').innerHTML = '<img src="' + e.target.result + '" style="width:100%;height:100%;object-fit:cover;">';
        document.getElementById('btnRemoveLogo').style.display = 'inline-block';
    };
    reader.readAsDataURL(file);
}

function removeLogo() {
    currentLogoBase64 = 'REMOVE';
    document.getElementById('logoPreview').innerHTML = '<span style="color:#aaa;font-size:12px;">Tiada Logo</span>';
    document.getElementById('btnRemoveLogo').style.display = 'none';
    document.getElementById('logoUpload').value = '';
}

async function loadSystemSettings() {
    showLoading('Loading...');
    
    try {
        const configDoc = await db.collection('config').doc('system_settings').get();
        
        if (configDoc.exists) {
            const config = configDoc.data();
            
            document.getElementById('namaSekolah').value = config.namaSekolah || '';
            document.getElementById('tahunSemasa').value = config.tahunSemasa || '';
            document.getElementById('headerTitle').value = config.headerTitle || '';
            if (config.logoBase64) {
                currentLogoBase64 = config.logoBase64;
                document.getElementById('logoPreview').innerHTML = '<img src="' + config.logoBase64 + '" style="width:100%;height:100%;object-fit:cover;">';
                document.getElementById('btnRemoveLogo').style.display = 'inline-block';
            }
            
            if (config.features) {
                document.getElementById('allowMasukRekod').checked = config.features.allowMasukRekod || false;
                document.getElementById('allowEditRekod').checked = config.features.allowEditRekod || false;
                document.getElementById('allowDeleteRekod').checked = config.features.allowDeleteRekod || false;
                document.getElementById('allowPengurusanMurid').checked = config.features.allowPengurusanMurid || false;
                document.getElementById('allowExportPDF').checked = config.features.allowExportPDF || false;
            }
        }
        
        hideLoading();
    } catch (error) {
        console.error('Error:', error);
        hideLoading();
    }
}

async function saveSystemSettings() {
    showLoading('Saving...');
    
    try {
        await db.collection('config').doc('system_settings').update({
            namaSekolah: document.getElementById('namaSekolah').value,
            tahunSemasa: document.getElementById('tahunSemasa').value,
            headerTitle: document.getElementById('headerTitle').value,
            logoBase64: currentLogoBase64 === 'REMOVE' ? null : currentLogoBase64,
            features: {
                allowMasukRekod: document.getElementById('allowMasukRekod').checked,
                allowEditRekod: document.getElementById('allowEditRekod').checked,
                allowDeleteRekod: document.getElementById('allowDeleteRekod').checked,
                allowPengurusanMurid: document.getElementById('allowPengurusanMurid').checked,
                allowExportPDF: document.getElementById('allowExportPDF').checked
            },
            updatedAt: getTimestamp()
        });
        
        if (currentLogoBase64 === 'REMOVE') currentLogoBase64 = null;
        showToast('✅ Tetapan disimpan', 'success');
        hideLoading();
    } catch (error) {
        console.error('Error:', error);
        hideLoading();
    }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function loadAdminData() {
    loadMuridStats();
}

function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

document.addEventListener('click', function(event) {
    if (event.target.classList.contains('modal')) {
        event.target.classList.remove('active');
    }
});