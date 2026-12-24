// ============================================================================
// ISI PANTAS PBD — menjana rekod bagi topik yang masih kosong
// ----------------------------------------------------------------------------
// Guru menetapkan satu TP bagi setiap murid; sistem mencipta rekod untuk
// setiap topik/subtopik yang BELUM ada rekod dalam tempoh penilaian dipilih.
//
// Satu subjek satu darjah boleh mempunyai 40+ subtopik. Mengisi 33 topik yang
// tertinggal secara manual bermakna 33 × 34 murid = 1,122 kemasukan; di sini
// ia menjadi satu TP setiap murid.
//
// TULIS SEMULA (rewrite):
// Topik yang SUDAH ada rekod juga boleh dikemas kini TP-nya — tetapi hanya
// jika guru menandanya sendiri dalam pratonton. Default: TIDAK ditanda.
// Kemas kini hanya menyentuh tp + penguasaan + jumlah; tarikh, aktiviti kelas
// dan catatan murid dikekalkan. Nama guru sedia ada dikekalkan; hanya rekod
// yang TIADA nama guru diisi dengan nama yang dimasukkan.
//
// PRINSIP KESELAMATAN:
//   - Topik sedia ada TIDAK disentuh melainkan guru menandanya
//   - Pratonton memaparkan setiap topik — yang baharu dan yang akan ditimpa
//   - Dialog pengesahan menyatakan bilangan rekod yang akan ditulis semula
//   - Setiap rekod baharu ditanda `dijana_auto` supaya boleh dibuang semula
//   - Tarikh diagih merentasi tempoh, melangkau hujung minggu dan cuti
// ============================================================================

let ipTopikKosong  = [];   // [{pen, topik, main, sub, pilih}]
let ipTopikAda     = [];   // [{pen, docId, topik, main, sub, tarikh, dijanaAuto, pilih}]
let ipMuridSenarai = [];   // [{noKp, nama, tp, cadangan}]
let ipKonteks      = null; // {subjek, tahun, kelas, penilaian: ['P1'] | ['P2'] | ['P1','P2'], label}

const IP_PEN = { P1: 'Penilaian 1', P2: 'Penilaian 2' };
const ipKunci = (pen, topik, sub) => pen + '|' + (topik || '') + '|' + (sub || '');
/* "10 dalam Penilaian 1, 25 dalam Penilaian 2" — hanya jika dua penilaian dipilih. */
const ipPecahan = L => ipKonteks.penilaian.map(p => L.filter(t => t.pen === p).length + ' dalam ' + IP_PEN[p]).join(', ');

// Cuti umum + cuti sekolah Malaysia 2026 (Terengganu: hujung minggu Jumaat–Sabtu)
const IP_CUTI = [
    '2026-01-01','2026-01-14','2026-01-29','2026-02-01','2026-02-17',
    '2026-03-20','2026-03-21','2026-03-22','2026-03-23',
    '2026-05-01','2026-05-11','2026-05-27','2026-05-28',
    '2026-06-02','2026-06-07','2026-08-31','2026-09-16','2026-10-20'
];

// Terengganu: hari rehat Jumaat (5) & Sabtu (6)
function ipHariCuti(d) {
    const hari = d.getDay();
    if (hari === 5 || hari === 6) return true;
    const s = d.getFullYear() + '-' +
              String(d.getMonth() + 1).padStart(2, '0') + '-' +
              String(d.getDate()).padStart(2, '0');
    return IP_CUTI.indexOf(s) !== -1;
}

function ipTarikhStr(d) {
    return d.getFullYear() + '-' +
           String(d.getMonth() + 1).padStart(2, '0') + '-' +
           String(d.getDate()).padStart(2, '0');
}

/* Agih n tarikh merentasi tempoh penilaian, hari persekolahan sahaja.
   Rekod yang semuanya bertarikh sama kelihatan dijana; diagih sepanjang
   tempoh mencerminkan cara penilaian sebenar berlaku. */
function ipAgihTarikh(penilaian, n, sesi) {
    const thn = parseInt(sesi, 10);   // sesi persekolahan, bukan tahun kalendar
    let mula, akhir;
    if (penilaian === 'P1')      { mula = new Date(thn,0,5);  akhir = new Date(thn,4,31); }
    else                         { mula = new Date(thn,5,1);  akhir = new Date(thn,9,31); }

    // Jangan melepasi hari ini — rekod bertarikh masa depan tidak masuk akal
    const kini = new Date(); kini.setHours(0,0,0,0);
    if (akhir > kini) akhir = kini;

    const hariSekolah = [];
    for (let d = new Date(mula); d <= akhir; d.setDate(d.getDate() + 1)) {
        if (!ipHariCuti(d)) hariSekolah.push(new Date(d));
    }
    if (!hariSekolah.length) return [];

    const keluar = [];
    for (let i = 0; i < n; i++) {
        const idx = Math.floor((i + 0.5) * hariSekolah.length / n);
        keluar.push(ipTarikhStr(hariSekolah[Math.min(idx, hariSekolah.length - 1)]));
    }
    return keluar;
}

// ── Borang ───────────────────────────────────────────────────────────────────

function ipBuka() {
    const h = `
    <div id="ip-overlay" style="position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:9999;
         display:flex;align-items:center;justify-content:center;padding:20px;"
         onclick="if(event.target===this)ipTutup()">
      <div style="background:#fff;border-radius:14px;max-width:560px;width:100%;
           box-shadow:0 20px 50px rgba(0,0,0,.3);">
        <div style="padding:20px 24px;border-bottom:2px solid #e2e8f0;">
          <h3 style="margin:0;font-size:18px;color:#0f172a;">⚡ Isi Pantas PBD</h3>
          <div style="margin-top:8px;font-size:13px;color:#475569;line-height:1.6;">
            Menjana rekod bagi topik yang <strong>belum diisi</strong>.
            Anda tetapkan satu TP bagi setiap murid; sistem mencipta rekod untuk
            setiap topik yang masih kosong dalam penilaian dipilih.
          </div>
          <div style="margin-top:10px;background:#eff6ff;border-left:4px solid #2563eb;
               padding:9px 12px;border-radius:6px;font-size:12px;color:#1e40af;">
            Topik yang sudah ada rekod <strong>tidak akan disentuh</strong>.
            Sila ubah TP bagi topik yang prestasi murid berbeza selepas dijana.
          </div>
        </div>
        <div style="padding:20px 24px;">
          <div class="form-group" style="margin-bottom:14px;">
            <label for="ip-guru">Nama Guru: *</label>
            <input type="text" id="ip-guru" ${KESELAMATAN_AKTIF ? 'readonly' : ''} class="form-control" placeholder="Nama guru"
                   style="text-transform:uppercase;" value="${esc(namaGuruTersimpan())}">
          </div>
          <div class="form-group" style="margin-bottom:14px;">
            <label>Jenis Penilaian:</label>
            <select id="ip-penilaian" class="form-control">
              <option value="P1">Penilaian 1 (Jan–Mei)</option>
              <option value="P2">Penilaian 2 (Jun–Okt)</option>
              <option value="DUA">Kedua-dua penilaian (TP yang sama)</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:14px;">
            <label>Subjek:</label>
            <select id="ip-subjek" class="form-control" onchange="ipLoadTahun()">
              <option value="">Pilih Subjek</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:14px;">
            <label>Darjah:</label>
            <select id="ip-tahun" class="form-control" onchange="ipLoadKelas()">
              <option value="">Pilih Darjah</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:4px;">
            <label>Kelas:</label>
            <select id="ip-kelas" class="form-control">
              <option value="">Pilih Kelas</option>
            </select>
          </div>
        </div>
        <div style="padding:16px 24px;border-top:2px solid #e2e8f0;display:flex;gap:10px;
             justify-content:flex-end;">
          <button class="form-control" style="width:auto;padding:8px 18px;cursor:pointer;"
                  onclick="ipTutup()">Batal</button>
          <button class="export-btn" style="padding:8px 22px;" onclick="ipJana()">Seterusnya →</button>
        </div>
      </div>
    </div>`;
    document.body.insertAdjacentHTML('beforeend', h);
    loadSubjekInto('ip-subjek');
}

function ipTutup() {
    const el = document.getElementById('ip-overlay');
    if (el) el.remove();
}

async function ipLoadTahun() {
    const subjek = document.getElementById('ip-subjek').value;
    const sel = document.getElementById('ip-tahun');
    sel.innerHTML = '<option value="">Pilih Darjah</option>';
    document.getElementById('ip-kelas').innerHTML = '<option value="">Pilih Kelas</option>';
    if (!subjek) return;
    try {
        (await pbdTahunAda(subjek)).forEach(t => sel.add(new Option(t, t)));
    } catch(e) { console.error(e); showToast('Gagal memuat darjah', 'error'); }
}

async function ipLoadKelas() {
    const tahun = document.getElementById('ip-tahun').value;
    const sel = document.getElementById('ip-kelas');
    sel.innerHTML = '<option value="">Pilih Kelas</option>';
    if (!tahun) return;
    try {
        ((await pbdSenaraiKelas())[tahun] || []).forEach(k => sel.add(new Option(k, k)));
    } catch(e) { console.error(e); showToast('Gagal memuat kelas', 'error'); }
}

// ── Jana: cari topik kosong + murid ──────────────────────────────────────────

async function ipJana() {
    const jenis     = document.getElementById('ip-penilaian').value;
    let penilaian   = jenis === 'DUA' ? ['P1', 'P2'] : [jenis];
    const subjek    = document.getElementById('ip-subjek').value;
    const tahun     = document.getElementById('ip-tahun').value;
    const kelas     = document.getElementById('ip-kelas').value;
    const namaGuru  = document.getElementById('ip-guru').value.trim().toUpperCase();

    if (!namaGuru) {
        showToast('Sila masukkan nama guru', 'warning');
        document.getElementById('ip-guru').focus();
        return;
    }
    if (!subjek || !tahun || !kelas) {
        showToast('Sila lengkapkan semua pilihan', 'warning'); return;
    }

    const fullKelas = tahun + ' ' + kelas;
    showLoading('Menyemak topik dan murid...');
    try {
        const sesi = await dapatkanTahunSemasa();
        if (!namaGuruTersimpan()) simpanNamaGuru(namaGuru);   // nama peranti menentukan siapa boleh mengisi
        const sekat = await daftarSekat(sesi, fullKelas, subjek, namaGuru);
        if (sekat) { hideLoading(); showToast(sekat, 'error'); return; }

        // Serentak — elak menunggu berturutan
        const [semak, snapTopik, snapRekod, snapMurid] = await Promise.all([
            statusSemakan(fullKelas, subjek, sesi),
            pbdTopik(subjek, tahun, sesi),
            firestoreRetry(() => db.collection('rekod_pbd')
                .where('subjek','==',subjek).where('kelas','==',fullKelas)
                .where('tahun_rekod','==',sesi).get()),
            firestoreRetry(() => db.collection('murid')
                .where('tahun','==',tahun).where('kelas','==',kelas).where('status','==','AKTIF').get())
        ]);

        /* Penilaian yang belum bermula atau sudah disahkan ditinggalkan, supaya
           penilaian yang satu lagi masih boleh diisi. */
        const tolak = penilaian.map(p => !ipAgihTarikh(p, 1, sesi).length ? IP_PEN[p] + ' sesi ' + sesi + ' belum bermula'
            : semak[p] && semak[p].status_semak === 'DISEMAK' ? '🔒 ' + IP_PEN[p] + ' sudah disahkan penyemak' : '');
        const sebab = tolak.filter(Boolean).join('. ');
        penilaian = penilaian.filter((p, i) => !tolak[i]);
        if (!penilaian.length) { hideLoading(); showToast(sebab, 'warning'); return; }
        if (sebab) showToast(sebab + '. ' + IP_PEN[penilaian[0]] + ' sahaja diisi.', 'info');
        const label = penilaian.length > 1 ? 'Penilaian 1 dan Penilaian 2'
            : penilaian[0] === 'P1' ? 'Penilaian 1 (Jan–Mei)' : 'Penilaian 2 (Jun–Okt)';

        // Subtopik sahaja — itulah unit rekod PBD
        const topik = [], induk = {};
        snapTopik.forEach(t => {
            if (!t.is_subtopik) induk[t.id] = t;
            else if (t.aktif !== false) topik.push(t);
        });
        /* Topik utama datang daripada dokumen INDUK, sama seperti rekod.html.
           Dahulu nama subtopik disimpan sebagai topik utama, jadi laporan ikut
           topik memecahkan satu topik kepada berpuluh "topik". */
        const namaUtama = t => (induk[t.parent_topik_id] || {}).topik_pembelajaran
            || t.topik_pembelajaran_main || '';

        if (!topik.length) {
            hideLoading();
            showToast('Tiada subtopik didaftarkan untuk ' + subjek + ' ' + tahun, 'warning');
            return;
        }

        // Rekod sedia ada — kunci padanan ikut penilaian + topik + subtopik
        const sudahAda = new Set();
        const rekodAda = {};   // {kunci: {docId, tarikh, dijanaAuto}} untuk tulis semula
        const tpLepas  = {};   // {noKp: [tp,...]} untuk cadangan
        snapRekod.forEach(d => {
            const r = d.data();
            const pen = tempohTarikh(r.tarikh_string);
            if (penilaian.includes(pen)) {
                const kunci = ipKunci(pen, r.topik, r.sub_topik);
                sudahAda.add(kunci);
                /* Satu topik boleh ada beberapa rekod dalam tempoh yang sama
                   (cth dinilai dua kali). Ambil yang TERKINI sahaja untuk
                   ditulis semula — menimpa kesemuanya memadam sejarah. */
                const lama = rekodAda[kunci];
                if (!lama || (r.tarikh_string || '') > lama.tarikh) {
                    rekodAda[kunci] = {
                        docId: d.id,
                        tarikh: r.tarikh_string || '',
                        guru: r.nama_guru || '',
                        dijanaAuto: r.dijana_auto === true
                    };
                }
            }
            // Cadangan TP diambil dari SEMUA rekod, bukan tempoh ini sahaja
            (r.murid || []).forEach(m => {
                if (!m.noKp || !m.tp) return;
                (tpLepas[m.noKp] = tpLepas[m.noKp] || []).push(m.tp);
            });
        });

        const unit = penilaian.flatMap(pen => topik.map(t => ({ pen, t, kunci: ipKunci(pen, t.topik, t.topik_pembelajaran) })));
        ipTopikKosong = unit
            .filter(u => !sudahAda.has(u.kunci))
            .map(({ pen, t }) => ({
                pen,
                topik: t.topik || '',
                main: namaUtama(t),
                sub: t.topik_pembelajaran || '',
                idSubjek: t.id_subjek || '',
                pilih: true
            }));

        /* Topik yang SUDAH ada rekod — calon tulis semula.
           pilih:false — guru mesti menandanya sendiri. */
        ipTopikAda = unit
            .filter(u => sudahAda.has(u.kunci))
            .map(({ pen, t, kunci }) => {
                const r = rekodAda[kunci] || {};
                return {
                    pen,
                    docId: r.docId || '',
                    topik: t.topik || '',
                    main: namaUtama(t),
                    sub: t.topik_pembelajaran || '',
                    tarikh: r.tarikh || '',
                    guru: r.guru || '',
                    dijanaAuto: r.dijanaAuto === true,
                    pilih: false
                };
            })
            .filter(t => t.docId);

        if (!ipTopikKosong.length && !ipTopikAda.length) {
            hideLoading();
            showToast('Tiada topik untuk ' + label, 'warning');
            return;
        }

        const sk = skalaTP(sesi, tahun);
        ipMuridSenarai = [];
        snapMurid.forEach(d => {
            const m = d.data();
            const lepas = tpLepas[m.noKp] || [];
            const purata = lepas.length
                ? lepas.reduce((a,b) => a+b, 0) / lepas.length : null;
            const cadang = purata === null ? Math.min(4, sk.maks) : Math.min(sk.maks, Math.max(1, Math.round(purata)));
            ipMuridSenarai.push({
                noKp: m.noKp, nama: m.namaMurid,
                tp: cadang,
                cadangan: purata === null ? null : Number(purata.toFixed(2))
            });
        });
        ipMuridSenarai.sort((a,b) => (a.nama||'').localeCompare(b.nama||''));

        if (!ipMuridSenarai.length) {
            hideLoading();
            showToast('Tiada murid aktif dalam ' + fullKelas, 'warning');
            return;
        }

        ipKonteks = { subjek, tahun, kelas, fullKelas, penilaian, label, sesi, namaGuru, sk,
                      jumlahTopik: topik.length };
        hideLoading();
        ipPaparTP();

    } catch(e) {
        hideLoading();
        console.error(e);
        showToast('Ralat: ' + e.message, 'error');
    }
}

// ── Skrin 2: guru tetapkan TP setiap murid ───────────────────────────────────

function ipPaparTP() {
    ipTutup();
    const k = ipKonteks;
    const adaCadangan = ipMuridSenarai.some(m => m.cadangan !== null);

    let h = `
    <div id="ip-overlay" style="position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:9999;
         display:flex;align-items:center;justify-content:center;padding:20px;"
         onclick="if(event.target===this)ipTutup()">
      <div style="background:#fff;border-radius:14px;max-width:720px;width:100%;max-height:88vh;
           display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3);">
        <div style="padding:18px 22px;border-bottom:2px solid #e2e8f0;">
          <h3 style="margin:0;font-size:18px;color:#0f172a;">⚡ Tetapkan TP Murid</h3>
          <div style="margin-top:6px;font-size:13px;color:#475569;">
            <strong>${esc(k.subjek)}</strong> &middot; ${esc(k.fullKelas)} &middot; ${k.label}
            &middot; Guru: <strong>${esc(k.namaGuru)}</strong>
          </div>
          <div style="margin-top:8px;font-size:12px;color:#64748b;">
            <strong>${ipTopikKosong.length}</strong> topik masih kosong${k.penilaian.length > 1 ? ' (' + ipPecahan(ipTopikKosong) + ')' : ''} &middot;
            <strong>${ipTopikAda.length}</strong> sudah ada rekod (boleh tulis semula) &middot;
            <strong>${ipMuridSenarai.length}</strong> murid
          </div>
          ${adaCadangan ? `<div style="margin-top:8px;font-size:12px;color:#15803d;">
            TP dicadang daripada purata rekod sedia ada murid. Sila semak.</div>` : ''}
          <div style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span style="font-size:13px;color:#475569;">Set semua kepada:</span>
            <select id="ip-set-semua" class="form-control" style="width:auto;padding:4px 8px;">
              ${k.sk.nom.map(v => `<option value="${v}"${v===Math.min(5, k.sk.maks)?' selected':''}>TP${v}</option>`).join('')}
            </select>
            <button class="form-control" style="width:auto;padding:5px 14px;cursor:pointer;"
                    onclick="ipSetSemua()">Guna</button>
          </div>
        </div>
        <div style="overflow:auto;flex:1;padding:0 22px;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead><tr style="position:sticky;top:0;background:#f1f5f9;">
              <th style="padding:8px 4px;text-align:center;width:36px;">#</th>
              <th style="padding:8px 4px;text-align:left;">NAMA MURID</th>
              <th style="padding:8px 4px;text-align:center;width:90px;">REKOD LEPAS</th>
              <th style="padding:8px 4px;text-align:center;width:96px;">TP</th>
            </tr></thead><tbody>`;

    ipMuridSenarai.forEach((m, i) => {
        h += `<tr style="border-bottom:1px solid #f1f5f9;">
            <td style="padding:6px 4px;text-align:center;color:#94a3b8;">${i+1}</td>
            <td style="padding:6px 4px;font-weight:600;">${esc(m.nama)}</td>
            <td style="padding:6px 4px;text-align:center;color:#64748b;">
              ${m.cadangan === null ? '—' : m.cadangan.toFixed(2)}</td>
            <td style="padding:6px 4px;text-align:center;">
              <select class="form-control ip-tp" data-i="${i}"
                      style="padding:3px 6px;font-size:13px;font-weight:700;"
                      onchange="ipMuridSenarai[${i}].tp=parseInt(this.value)">
                ${k.sk.nom.map(v => `<option value="${v}"${v===m.tp?' selected':''}>TP${v}</option>`).join('')}
              </select></td>
          </tr>`;
    });

    h += `</tbody></table></div>
        <div style="padding:16px 22px;border-top:2px solid #e2e8f0;display:flex;gap:10px;
             justify-content:flex-end;align-items:center;">
          <span style="margin-right:auto;font-size:13px;color:#475569;">
            TP ini digunakan pada topik yang anda pilih di skrin seterusnya
          </span>
          <button class="form-control" style="width:auto;padding:8px 18px;cursor:pointer;"
                  onclick="ipTutup()">Batal</button>
          <button class="export-btn" style="padding:8px 20px;" onclick="ipPratonton()">Semak Topik →</button>
        </div>
      </div>
    </div>`;
    document.body.insertAdjacentHTML('beforeend', h);
}

function ipSetSemua() {
    const v = parseInt(document.getElementById('ip-set-semua').value, 10);
    ipMuridSenarai.forEach((m, i) => {
        m.tp = v;
        const s = document.querySelector('.ip-tp[data-i="' + i + '"]');
        if (s) s.value = v;
    });
}

// ── Skrin 3: pratonton topik sebelum menulis ─────────────────────────────────

function ipPratonton() {
    ipTutup();
    const k = ipKonteks;

    let h = `
    <div id="ip-overlay" style="position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:9999;
         display:flex;align-items:center;justify-content:center;padding:20px;"
         onclick="if(event.target===this)ipTutup()">
      <div style="background:#fff;border-radius:14px;max-width:720px;width:100%;max-height:88vh;
           display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3);">
        <div style="padding:18px 22px;border-bottom:2px solid #e2e8f0;">
          <h3 style="margin:0;font-size:18px;color:#0f172a;">⚡ Semak Sebelum Simpan</h3>
          <div style="margin-top:6px;font-size:13px;color:#475569;">
            <strong>${esc(k.subjek)}</strong> &middot; ${esc(k.fullKelas)} &middot; ${k.label}
            &middot; Guru: <strong>${esc(k.namaGuru)}</strong>
          </div>
          <div style="margin-top:10px;background:#fef3c7;border-left:4px solid #f59e0b;
               padding:9px 12px;border-radius:6px;font-size:12px;color:#854d0e;">
            Buang tanda pada topik yang anda <strong>tidak mahu</strong> disentuh.
            Tarikh diagih automatik dalam tempoh, melangkau hujung minggu dan cuti.
          </div>
        </div>
        <div style="overflow:auto;flex:1;padding:12px 22px;">`;

    if (ipTopikKosong.length) {
        h += `
          <div style="font-size:13px;font-weight:700;color:#0f766e;margin:4px 0 6px;">
            ➕ TOPIK BAHARU — rekod akan dicipta (${ipTopikKosong.length})
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
            <thead><tr style="background:#f1f5f9;">
              <th style="padding:8px 4px;text-align:center;width:40px;">
                <input type="checkbox" checked onchange="ipTandaSemua(this.checked)"></th>
              <th style="padding:8px 4px;text-align:left;width:70px;">KOD</th>
              <th style="padding:8px 4px;text-align:left;">TOPIK / SUBTOPIK</th>
            </tr></thead><tbody>`;

        ipTopikKosong.forEach((t, i) => {
            h += `<tr style="border-bottom:1px solid #f1f5f9;">
                <td style="padding:6px 4px;text-align:center;">
                  <input type="checkbox" class="ip-pilih" data-i="${i}" ${t.pilih?'checked':''}
                         onchange="ipTopikKosong[${i}].pilih=this.checked;ipKiraPilih()"></td>
                <td style="padding:6px 4px;color:#64748b;font-weight:600;">${esc(t.topik)}</td>
                <td style="padding:6px 4px;">${esc(t.sub || t.main)}${k.penilaian.length > 1 ? `<br><small style="color:#64748b;">${IP_PEN[t.pen]}</small>` : ''}</td>
              </tr>`;
        });
        h += `</tbody></table>`;
    }

    if (ipTopikAda.length) {
        h += `
          <div style="font-size:13px;font-weight:700;color:#b91c1c;margin:4px 0 6px;">
            ♻️ TULIS SEMULA — rekod sedia ada (${ipTopikAda.length})
          </div>
          <div style="background:#fee2e2;border-left:4px solid #dc2626;padding:9px 12px;
               border-radius:6px;font-size:12px;color:#7f1d1d;margin-bottom:8px;">
            Hanya <strong>TP</strong> ditukar. Tarikh, aktiviti kelas dan catatan murid
            dikekalkan. Nama guru diisi hanya jika rekod itu tiada nama. <strong>Tiada undo</strong> — TP lama hilang.
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead><tr style="background:#f1f5f9;">
              <th style="padding:8px 4px;text-align:center;width:40px;">
                <input type="checkbox" onchange="ipTandaSemuaAda(this.checked)"></th>
              <th style="padding:8px 4px;text-align:left;width:70px;">KOD</th>
              <th style="padding:8px 4px;text-align:left;">TOPIK / SUBTOPIK</th>
              <th style="padding:8px 4px;text-align:left;width:130px;">GURU</th>
              <th style="padding:8px 4px;text-align:center;width:92px;">TARIKH</th>
              <th style="padding:8px 4px;text-align:center;width:66px;">SUMBER</th>
            </tr></thead><tbody>`;

        ipTopikAda.forEach((t, i) => {
            h += `<tr style="border-bottom:1px solid #f1f5f9;">
                <td style="padding:6px 4px;text-align:center;">
                  <input type="checkbox" class="ip-pilih-ada" data-i="${i}" ${t.pilih?'checked':''}
                         onchange="ipTopikAda[${i}].pilih=this.checked;ipKiraPilih()"></td>
                <td style="padding:6px 4px;color:#64748b;font-weight:600;">${esc(t.topik)}</td>
                <td style="padding:6px 4px;">${esc(t.sub || t.main)}${k.penilaian.length > 1 ? `<br><small style="color:#64748b;">${IP_PEN[t.pen]}</small>` : ''}</td>
                <td style="padding:6px 4px;font-size:12px;color:#475569;">${esc(t.guru) || '<em>tiada nama</em>'}</td>
                <td style="padding:6px 4px;text-align:center;color:#64748b;">${esc(t.tarikh || '—')}</td>
                <td style="padding:6px 4px;text-align:center;font-size:11px;">
                  ${t.dijanaAuto
                    ? '<span style="color:#0f766e;">auto</span>'
                    : '<span style="color:#b91c1c;font-weight:700;">manual</span>'}</td>
              </tr>`;
        });
        h += `</tbody></table>`;
    }

    h += `</div>
        <div style="padding:16px 22px;border-top:2px solid #e2e8f0;display:flex;gap:10px;
             justify-content:flex-end;align-items:center;">
          <span id="ip-kira" style="margin-right:auto;font-size:13px;color:#475569;"></span>
          <button class="form-control" style="width:auto;padding:8px 18px;cursor:pointer;"
                  onclick="ipPaparTP()">← Kembali</button>
          <button class="export-btn" style="padding:8px 20px;background:#0f766e;"
                  onclick="ipSimpan()">✓ Simpan</button>
        </div>
      </div>
    </div>`;
    document.body.insertAdjacentHTML('beforeend', h);
    ipKiraPilih();
}

function ipTandaSemua(nilai) {
    ipTopikKosong.forEach((t, i) => {
        t.pilih = nilai;
        const c = document.querySelector('.ip-pilih[data-i="' + i + '"]');
        if (c) c.checked = nilai;
    });
    ipKiraPilih();
}

function ipTandaSemuaAda(nilai) {
    ipTopikAda.forEach((t, i) => {
        t.pilih = nilai;
        const c = document.querySelector('.ip-pilih-ada[data-i="' + i + '"]');
        if (c) c.checked = nilai;
    });
    ipKiraPilih();
}

function ipKiraPilih() {
    const baru  = ipTopikKosong.filter(t => t.pilih).length;
    const tulis = ipTopikAda.filter(t => t.pilih).length;
    const el = document.getElementById('ip-kira');
    if (!el) return;

    if (!baru && !tulis) {
        el.innerHTML = '<span style="color:#b45309;">Tiada topik dipilih</span>';
        return;
    }
    const bhg = [];
    if (baru)  bhg.push(`<strong>${baru}</strong> baharu`);
    if (tulis) bhg.push(`<strong style="color:#b91c1c;">${tulis}</strong> tulis semula`);
    el.innerHTML = bhg.join(' + ') +
        ` &middot; ${(baru + tulis) * ipMuridSenarai.length} isian`;
}

// ── Simpan ───────────────────────────────────────────────────────────────────

/* Pagar klik berganda. Menjana 70 rekod mengambil beberapa saat; sebelum ini
   butang "Simpan" kekal hidup sepanjang tempoh itu, jadi guru yang menekan
   dua kali menghasilkan DUA set rekod penuh dengan kumpulanId berbeza.
   Berlaku sebenar: PSV TIGA HIGEN (beza 9 saat) dan PJK SATU PIXEL (7 saat),
   masing-masing menggandakan purata TP murid. Jangan buang pagar ini. */
let ipSedangSimpan = false;

async function ipSimpan() {
    if (ipSedangSimpan) {
        showToast('Sedang menyimpan — sila tunggu', 'warning');
        return;
    }

    const pilih = ipTopikKosong.filter(t => t.pilih);
    const tulis = ipTopikAda.filter(t => t.pilih);
    if (!pilih.length && !tulis.length) {
        showToast('Pilih sekurang-kurangnya satu topik', 'warning'); return;
    }

    const k = ipKonteks;
    const manual = tulis.filter(t => !t.dijanaAuto).length;

    /* Dialog pengesahan ialah satu-satunya pagar sebelum menimpa TP rasmi.
       Jangan longgarkan — tulis semula TIADA undo. */
    let msg = 'SIMPAN REKOD PBD\n\n' +
        k.subjek + ' — ' + k.fullKelas + '\n' + k.label + '\nGuru: ' + k.namaGuru + '\n\n';
    if (pilih.length) msg += '➕ CIPTA BAHARU: ' + pilih.length + ' rekod' + (k.penilaian.length > 1 ? ' (' + ipPecahan(pilih) + ')' : '') + '\n';
    if (tulis.length) {
        msg += '♻️ TULIS SEMULA: ' + tulis.length + ' topik\n' +
               '   TP lama akan HILANG — tiada undo.\n';
        if (manual) msg += '   ⚠️ ' + manual + ' daripadanya dimasuk MANUAL, bukan dijana.\n';
    }
    msg += '\n' + ipMuridSenarai.length + ' murid setiap topik\n\nTeruskan?';
    if (!confirm(msg)) return;

    // Pengesahan kedua bagi rekod manual — risiko tertinggi
    if (manual && !confirm(
        'PENGESAHAN KEDUA\n\n' + manual + ' rekod yang anda tanda dimasukkan ' +
        'secara MANUAL oleh guru di skrin Rekod, bukan dijana automatik.\n\n' +
        'TP asal akan ditimpa dan tidak boleh dikembalikan.\n\nSahkan?')) return;

    ipSedangSimpan = true;
    const btnSimpan = document.querySelector('#ip-overlay button[onclick*="ipSimpan"]');
    if (btnSimpan) {
        btnSimpan.disabled = true;
        btnSimpan.style.opacity = '.5';
        btnSimpan.style.cursor = 'not-allowed';
        btnSimpan.textContent = 'Menyimpan…';
    }

    showLoading('Menyimpan...');
    try {
        /* Penilaian yang sudah disahkan penyemak tidak boleh ditulis lagi —
           pagar yang sama seperti rekod.html dan Buku Rekod. */
        const semak = await statusSemakan(k.fullKelas, k.subjek, k.sesi);
        const kena = k.penilaian.filter(p => [...pilih, ...tulis].some(t => t.pen === p))
            .filter(p => semak[p] && semak[p].status_semak === 'DISEMAK');
        const sekat = await daftarSekat(k.sesi, k.fullKelas, k.subjek, k.namaGuru);
        if (kena.length || sekat) {
            hideLoading();
            if (btnSimpan) {
                btnSimpan.disabled = false; btnSimpan.style.opacity = '';
                btnSimpan.style.cursor = 'pointer'; btnSimpan.textContent = '✓ Simpan';
            }
            showToast(sekat ? '🔒 ' + sekat : '🔒 ' + kena.join(' dan ') + ' sudah disahkan penyemak. Tiada rekod ditulis.', 'error');
            return;
        }

        /* Pagar kedua: semak semula terhadap Firestore sebelum menulis.
           `ipTopikKosong` ialah snapshot ketika "Jana" ditekan — jika rekod
           sudah dicipta sejak itu (klik berganda, tab lain, guru lain), menulis
           lagi menghasilkan duplikat. Semakan ini menangkapnya walaupun pagar
           klik berganda gagal. */
        let pilihSah = pilih;
        if (pilih.length) {
            const semakSnap = await firestoreRetry(() => db.collection('rekod_pbd')
                .where('subjek','==',k.subjek).where('kelas','==',k.fullKelas)
                .where('tahun_rekod','==',k.sesi).get());

            const adaSekarang = new Set();
            semakSnap.forEach(d => {
                const r = d.data();
                adaSekarang.add(ipKunci(tempohTarikh(r.tarikh_string), r.topik, r.sub_topik));
            });

            pilihSah = pilih.filter(t => !adaSekarang.has(ipKunci(t.pen, t.topik, t.sub)));
            const dilangkau = pilih.length - pilihSah.length;

            if (dilangkau) {
                console.warn('Isi Pantas: ' + dilangkau + ' topik sudah ada rekod — dilangkau');
                if (!pilihSah.length && !tulis.length) {
                    /* Semua topik sudah ada rekod dan guru tidak menanda apa-apa
                       untuk ditulis semula. Modal DIKEKALKAN terbuka — menutupnya
                       menyembunyikan bahagian ♻️ TULIS SEMULA, iaitu tepat apa
                       yang guru perlukan jika niatnya menukar TP. */
                    hideLoading();
                    ipSedangSimpan = false;
                    const btn = document.querySelector('#ip-overlay button[onclick*="ipSimpan"]');
                    if (btn) {
                        btn.disabled = false;
                        btn.style.opacity = '';
                        btn.style.cursor = 'pointer';
                        btn.textContent = '✓ Simpan';
                    }
                    showToast('Semua topik sudah ada rekod. Untuk menukar TP, ' +
                              'tanda di bahagian ♻️ TULIS SEMULA.', 'warning');
                    return;
                }
                showToast(dilangkau + ' topik sudah ada rekod — dilangkau', 'warning');
            }
        }

        // Nombor rekod + agihan tarikh hanya diperlukan untuk rekod BAHARU
        let idSenarai = [];
        const tarikhSenarai = [];
        if (pilihSah.length) {
            /* Tarikh diagih dalam penilaian masing-masing. pilihSah tersusun P1
               dahulu, jadi senarai tarikh sepadan dengan susunannya. */
            k.penilaian.forEach(p => {
                const n = pilihSah.filter(t => t.pen === p).length, T = n ? ipAgihTarikh(p, n, k.sesi) : [];
                if (T.length !== n) throw new Error(IP_PEN[p] + ' bagi sesi ' + k.sesi + ' belum bermula');
                tarikhSenarai.push(...T);
            });
            idSenarai = await tempahIdRekod(pilihSah.length);
        }
        /* Dahulu dibaca daripada #inputNamaGuru, medan yang hanya wujud di
           rekod.html — 6,395 rekod tersimpan tanpa nama guru. */
        const namaGuru = k.namaGuru;
        const kumpulanId = 'IP' + Date.now();   // penanda kumpulan untuk buang semula

        const muridArr = ipMuridSenarai.map((m, i) => ({
            bil: i + 1,
            noKp: m.noKp,
            namaMurid: m.nama,
            tp: m.tp,
            penguasaan: penguasaanTP(m.tp, k.sk.lulus),
            catatan: ''
        }));
        const totalM = muridArr.filter(m => m.penguasaan === 'Menguasai').length;

        // Peta No. KP → TP untuk tulis semula (padanan ikut KP, bukan susunan)
        const tpIkutKp = {};
        ipMuridSenarai.forEach(m => { if (m.noKp) tpIkutKp[m.noKp] = m.tp; });

        // Tulis berkelompok — 500 ialah had satu batch Firestore
        let siap = 0;
        for (let i = 0; i < pilihSah.length; i += 100) {
            const kepingan = pilihSah.slice(i, i + 100);
            const batch = db.batch();

            kepingan.forEach((t, j) => {
                const idRekod = idSenarai[i + j];
                const tarikh  = tarikhSenarai[i + j];
                const ref = db.collection('rekod_pbd').doc();

                batch.set(ref, {
                    id_rekod: idRekod,
                    tahun: k.tahun,
                    kelas: k.fullKelas,
                    subjek: k.subjek,
                    id_subjek: t.idSubjek || '',
                    topik: t.topik,
                    topik_pembelajaran_main: t.main,
                    sub_topik: t.sub,
                    nama_guru: namaGuru,
                    tarikh: firebase.firestore.Timestamp.fromDate(new Date(tarikh + 'T00:00:00')),
                    tarikh_string: tarikh,
                    aktiviti_kelas: '',
                    tp_maks: k.sk.maks, tp_lulus: k.sk.lulus,
                    murid: muridArr,
                    jumlah_murid: muridArr.length,
                    jumlah_menguasai: totalM,
                    jumlah_belum_menguasai: muridArr.length - totalM,
                    kelas_subjek: k.fullKelas + '_' + k.subjek,
                    kelas_subjek_topik: k.fullKelas + '_' + k.subjek + '_' + t.topik,
                    kelas_subjek_topik_subtopik: k.fullKelas + '_' + k.subjek + '_' + t.topik + '_' + t.sub,
                    tahun_rekod: k.sesi,
                    dijana_auto: true,          // penanda — membolehkan buang semula
                    dijana_kumpulan: kumpulanId,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            });

            await batch.commit();
            siap += kepingan.length;
            showLoading('Menjana... ' + siap + '/' + pilihSah.length);
        }

        // ── Tulis semula: TP sahaja, medan lain dikekalkan ───────────────────
        let ditulis = 0;
        for (let i = 0; i < tulis.length; i += 100) {
            const kepingan = tulis.slice(i, i + 100);

            /* Baca setiap rekod dahulu — array `murid` mungkin mengandungi
               catatan guru dan susunan yang berbeza daripada senarai semasa.
               Padan ikut No. KP, kekalkan catatan, tukar TP sahaja. */
            const docs = await Promise.all(kepingan.map(t =>
                firestoreRetry(() => db.collection('rekod_pbd').doc(t.docId).get())));

            const batch = db.batch();
            let dalamBatch = 0;

            docs.forEach((d, j) => {
                if (!d.exists) return;
                const r = d.data();
                const muridLama = r.murid || [], lulus = skalaRekod(r).lulus;

                const muridBaru = muridLama.map(m => {
                    const tpBaru = tpIkutKp[m.noKp];
                    if (tpBaru === undefined) return m;   // murid tiada dalam senarai — jangan sentuh
                    return Object.assign({}, m, {
                        tp: tpBaru,
                        penguasaan: penguasaanTP(tpBaru, lulus)
                    });
                });

                const nM = muridBaru.filter(m => m.penguasaan === 'Menguasai').length;
                batch.update(d.ref, {
                    ...(String(r.nama_guru || '').trim() ? {} : { nama_guru: namaGuru }),
                    murid: muridBaru,
                    jumlah_murid: muridBaru.length,
                    jumlah_menguasai: nM,
                    jumlah_belum_menguasai: muridBaru.length - nM,
                    ditulis_semula: true,
                    ditulis_semula_pada: firebase.firestore.FieldValue.serverTimestamp(),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                dalamBatch += 1;
            });

            if (dalamBatch) await batch.commit();
            ditulis += dalamBatch;
            showLoading('Menulis semula... ' + ditulis + '/' + tulis.length);
        }

        hideLoading();
        ipTutup();
        const lapor = [];
        if (pilihSah.length) lapor.push(pilihSah.length + ' dijana');
        if (ditulis)      lapor.push(ditulis + ' ditulis semula');
        showToast('✅ ' + lapor.join(' · ') + '. Semak di tab Keputusan Kelas.', 'success');
        anaLupa();
        rkKemas(k.fullKelas, k.subjek, k.sesi);   // dashboard

    } catch(e) {
        hideLoading();
        console.error(e);
        showToast('Ralat: ' + e.message, 'error');
    } finally {
        // Sentiasa buka kunci — jika tidak, ralat mengunci butang selamanya
        ipSedangSimpan = false;
    }
}

// ── Buang semula rekod yang dijana ───────────────────────────────────────────

let ipKumpulan = [];   // [{id, n, subjek, kelas, tahun, masa, tarikhAwal, tarikhAkhir}]

/* Rekod dikumpulkan ikut `dijana_kumpulan` (IP<timestamp>) — satu kumpulan
   ialah satu kali tekan "Jana". Guru memilih kumpulan tertentu, bukan menaip
   nama subjek: menaip membenarkan salah eja, dan medan kosong dahulu
   bermakna "padam janaan SEMUA subjek semua kelas" — terlalu mudah tersilap. */
async function ipBuangJanaan() {
    showLoading('Mencari rekod dijana...');
    try {
        const sesi = await dapatkanTahunSemasa();
        const snap = await firestoreRetry(() =>
            db.collection('rekod_pbd').where('dijana_auto','==',true)
                .where('tahun_rekod','==',sesi).get());

        if (snap.empty) {
            hideLoading();
            showToast('Tiada rekod dijana dijumpai', 'warning');
            return;
        }

        const kump = {};
        snap.forEach(d => {
            const r = d.data();
            const g = r.dijana_kumpulan || '(lama)';
            if (!kump[g]) {
                kump[g] = { id: g, n: 0, ids: [], unit: new Set(), guru: new Set(), idTanpaGuru: [],
                            subjek: r.subjek || '—', kelas: r.kelas || '—',
                            tahun: r.tahun || '', tarikhAwal: '', tarikhAkhir: '' };
            }
            const k = kump[g];
            k.n += 1;
            k.ids.push(d.id);
            k.unit.add((r.kelas || '') + '|' + (r.subjek || '') + '|' + ipKunci(tempohTarikh(r.tarikh_string), r.topik, r.sub_topik));
            if (String(r.nama_guru || '').trim()) k.guru.add(r.nama_guru);
            else k.idTanpaGuru.push(d.id);
            const ts = r.tarikh_string || '';
            if (ts) {
                if (!k.tarikhAwal  || ts < k.tarikhAwal)  k.tarikhAwal  = ts;
                if (!k.tarikhAkhir || ts > k.tarikhAkhir) k.tarikhAkhir = ts;
            }
        });

        // Masa janaan dibaca terus dari ID (IP<millis>) — tiada bacaan tambahan
        ipKumpulan = Object.values(kump).map(k => {
            const ms = parseInt(String(k.id).replace('IP',''), 10);
            k.masa = isNaN(ms) ? '—' : new Date(ms).toLocaleString('ms-MY',
                { day:'2-digit', month:'short', year:'numeric',
                  hour:'2-digit', minute:'2-digit' });
            k.ms = isNaN(ms) ? 0 : ms;
            k.pilih = false;
            return k;
        }).sort((a,b) => b.ms - a.ms);   // terbaharu di atas

        hideLoading();
        ipPaparKumpulan();

    } catch(e) {
        hideLoading();
        console.error(e);
        showToast('Ralat: ' + e.message, 'error');
    }
}

function ipPaparKumpulan() {
    ipTutup();

    /* Berganda = kemahiran yang SAMA dalam penilaian yang SAMA dijana oleh dua
       kumpulan (tersilap tekan dua kali). Dua kumpulan bagi satu kelas yang tidak
       bertindih ialah janaan sah, cth Penilaian 1 dahulu, kemudian Penilaian 2. */
    const kira = {};
    ipKumpulan.forEach(k => k.unit.forEach(u => { kira[u] = (kira[u] || 0) + 1; }));

    let h = `
    <div id="ip-overlay" style="position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:9999;
         display:flex;align-items:center;justify-content:center;padding:20px;"
         onclick="if(event.target===this)ipTutup()">
      <div style="background:#fff;border-radius:14px;max-width:760px;width:100%;max-height:88vh;
           display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3);">
        <div style="padding:18px 22px;border-bottom:2px solid #e2e8f0;">
          <h3 style="margin:0;font-size:18px;color:#0f172a;">🗑️ Urus Janaan</h3>
          <div style="margin-top:6px;font-size:13px;color:#475569;">
            Setiap baris ialah satu kali tekan &ldquo;Jana&rdquo;.
            Tanda, kemudian buang atau isi nama guru yang kosong.
          </div>
          <div style="margin-top:10px;background:#fee2e2;border-left:4px solid #dc2626;
               padding:9px 12px;border-radius:6px;font-size:12px;color:#7f1d1d;">
            Padam adalah <strong>kekal</strong> — tiada undo.
            Rekod yang guru isi sendiri tidak pernah disenaraikan di sini.
          </div>
        </div>
        <div style="overflow:auto;flex:1;padding:12px 22px;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead><tr style="position:sticky;top:0;background:#f1f5f9;">
              <th style="padding:8px 4px;text-align:center;width:40px;"></th>
              <th style="padding:8px 4px;text-align:left;">SUBJEK / KELAS</th>
              <th style="padding:8px 4px;text-align:left;width:150px;">GURU</th>
              <th style="padding:8px 4px;text-align:left;width:130px;">MASA JANA</th>
              <th style="padding:8px 4px;text-align:center;width:66px;">REKOD</th>
            </tr></thead><tbody>`;

    ipKumpulan.forEach((k, i) => {
        const berganda = [...k.unit].some(u => kira[u] > 1);
        h += `<tr style="border-bottom:1px solid #f1f5f9;">
            <td style="padding:7px 4px;text-align:center;">
              <input type="checkbox" class="ip-kump" data-i="${i}"
                     onchange="ipKumpulan[${i}].pilih=this.checked;ipKiraKumpulan()"></td>
            <td style="padding:7px 4px;">
              <div style="font-weight:600;color:#0f172a;">${esc(k.subjek)}</div>
              <div style="font-size:12px;color:#64748b;">${esc(k.kelas)}
                ${berganda ? '<span style="color:#b45309;font-weight:700;"> &middot; ⚠️ berganda</span>' : ''}
              </div>
            </td>
            <td style="padding:7px 4px;color:#475569;font-size:12px;">${esc([...k.guru].join(', '))}${
                k.idTanpaGuru.length ? `<div style="color:#b91c1c;">${k.idTanpaGuru.length} tiada nama</div>` : ''}</td>
            <td style="padding:7px 4px;color:#475569;font-size:12px;">${k.masa}</td>
            <td style="padding:7px 4px;text-align:center;font-weight:700;color:#0f172a;">${k.n}</td>
          </tr>`;
    });

    h += `</tbody></table></div>
        <div style="padding:16px 22px;border-top:2px solid #e2e8f0;display:flex;gap:10px;
             justify-content:flex-end;align-items:center;">
          <span id="ip-kira-kump" style="margin-right:auto;font-size:13px;color:#475569;"></span>
          <button class="form-control" style="width:auto;padding:8px 18px;cursor:pointer;"
                  onclick="ipTutup()">Batal</button>
          <button class="export-btn" style="padding:8px 20px;background:#0f766e;"
                  onclick="ipIsiNamaGuru()">Isi nama guru</button>
          <button class="export-btn" style="padding:8px 20px;background:#b91c1c;"
                  onclick="ipBuangPilihan()">🗑️ Buang</button>
        </div>
      </div>
    </div>`;
    document.body.insertAdjacentHTML('beforeend', h);
    ipKiraKumpulan();
}

function ipKiraKumpulan() {
    const dipilih = ipKumpulan.filter(k => k.pilih);
    const rekod = dipilih.reduce((a,k) => a + k.n, 0);
    const el = document.getElementById('ip-kira-kump');
    if (!el) return;
    el.innerHTML = dipilih.length
        ? `<strong>${dipilih.length}</strong> janaan &middot; ` +
          `<strong>${rekod}</strong> rekod`
        : '<span style="color:#94a3b8;">Tiada janaan ditanda</span>';
}

/* Baiki rekod lama yang tersimpan tanpa nama guru. Hanya medan nama_guru yang
   KOSONG diisi; TP, tarikh, dan nama yang sudah ada tidak disentuh. */
/* '' jika guru ini memegang setiap kelas dan subjek dalam janaan yang ditanda. */
async function ipSekatKumpulan(dipilih, nama) {
    const sesi = await dapatkanTahunSemasa(), unik = new Set();
    dipilih.forEach(k => k.unit.forEach(u => unik.add(u.split('|').slice(0, 2).join('|'))));
    for (const u of unik) { const [kelas, subjek] = u.split('|'), s = await daftarSekat(sesi, kelas, subjek, nama); if (s) return s; }
    return '';
}

async function ipIsiNamaGuru() {
    const dipilih = ipKumpulan.filter(k => k.pilih);
    const ids = [];
    dipilih.forEach(k => k.idTanpaGuru.forEach(id => ids.push(id)));
    if (!dipilih.length) { showToast('Tanda sekurang-kurangnya satu janaan', 'warning'); return; }
    if (!ids.length) { showToast('Semua rekod yang ditanda sudah ada nama guru', 'info'); return; }

    const nama = (prompt('Nama guru untuk ' + ids.length + ' rekod tanpa nama:\n\n' +
        dipilih.map(k => '• ' + k.subjek + ' — ' + k.kelas).join('\n'), namaGuruTersimpan()) || '')
        .trim().toUpperCase();
    if (!nama) return;

    showLoading('Mengisi nama guru...');
    try {
        const sekat = await ipSekatKumpulan(dipilih, nama);
        if (sekat) { hideLoading(); showToast(sekat, 'error'); return; }
        for (let i = 0; i < ids.length; i += 100) {
            const batch = db.batch();
            ids.slice(i, i + 100).forEach(id => batch.update(db.collection('rekod_pbd').doc(id),
                { nama_guru: nama, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }));
            await batch.commit();
            showLoading('Mengisi nama guru... ' + Math.min(i + 100, ids.length) + '/' + ids.length);
        }
        dipilih.forEach(k => { k.guru.add(nama); k.idTanpaGuru = []; k.pilih = false; });
        hideLoading();
        showToast('✅ ' + ids.length + ' rekod diisi nama ' + nama, 'success');
        ipPaparKumpulan();
    } catch (e) {
        hideLoading();
        console.error(e);
        showToast('Ralat: ' + e.message, 'error');
    }
}

async function ipBuangPilihan() {
    const dipilih = ipKumpulan.filter(k => k.pilih);
    if (!dipilih.length) { showToast('Tanda sekurang-kurangnya satu janaan', 'warning'); return; }

    const jumlah = dipilih.reduce((a,k) => a + k.n, 0);
    if (!confirm(
        'BUANG REKOD DIJANA\n\n' +
        dipilih.map(k => '• ' + k.subjek + ' — ' + k.kelas +
                         ' (' + k.masa + '): ' + k.n + ' rekod').join('\n') +
        '\n\nJumlah: ' + jumlah + ' rekod\n\n' +
        'Padam adalah KEKAL — tiada undo.\n' +
        'Rekod yang guru isi sendiri TIDAK disentuh.\n\nBuang?')) return;

    showLoading('Membuang ' + jumlah + ' rekod...');
    try {
        const sekat = await ipSekatKumpulan(dipilih, namaGuruTersimpan());
        if (sekat) { hideLoading(); showToast(sekat, 'error'); return; }
        const semua = [];
        dipilih.forEach(k => k.ids.forEach(id => semua.push(id)));

        let siap = 0;
        for (let i = 0; i < semua.length; i += 100) {
            const batch = db.batch();
            semua.slice(i, i + 100).forEach(id =>
                batch.delete(db.collection('rekod_pbd').doc(id)));
            await batch.commit();
            siap = Math.min(i + 100, semua.length);
            showLoading('Membuang... ' + siap + '/' + semua.length);
        }

        hideLoading();
        ipTutup();
        showToast('✅ ' + semua.length + ' rekod dibuang', 'success');
        anaLupa();
        const sesiBuang = await dapatkanTahunSemasa();
        rkKemasBanyak(dipilih.map(k => ({ kelas: k.kelas, subjek: k.subjek, tahun_rekod: sesiBuang })));

    } catch(e) {
        hideLoading();
        console.error(e);
        showToast('Ralat: ' + e.message, 'error');
    }
}
