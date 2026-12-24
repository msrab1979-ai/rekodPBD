// ============================================================================
// SEMAKAN — penyemak menyemak rekod guru, satu persatu atau semua sekali
// ----------------------------------------------------------------------------
// Pengguna: penyemak 50+ yang baru menggunakan sistem. Satu "rekod kelas" ialah
// satu kelas + satu subjek + satu penilaian, dan satu dokumen semakan_penilaian:
//
//   BELUM_DISEMAK      belum ada keputusan (atau dibuka semula)
//   PERLU_BAIKI        dihantar balik kepada guru dengan catatan
//   MENUNGGU_SEMAKAN   guru sudah membaiki dan menghantar semula
//   DISEMAK            siap; rekod DIKUNCI, guru tidak boleh mengubahnya
//
// "Semak semua" (semakPukal) hanya menyentuh BELUM_DISEMAK. Rekod yang diminta
// dibaiki mesti dilihat satu persatu. Setiap tekanan ditanda `semak_kumpulan`,
// jadi ia boleh dibatalkan sekali gus. Nama penyemak datang daripada akaun Google.
// ============================================================================
const $ = id => document.getElementById(id);
const PEN = { P1: ['Penilaian 1', 'Januari hingga Mei'], P2: ['Penilaian 2', 'Jun hingga Oktober'] };
const AYAT_BAIKI = ['Rekod belum lengkap. Sila lengkapkan semua kemahiran.', 'Ada murid yang belum diberi TP.', 'Sila semak semula TP murid.'];
const S = { saya: '', sekolah: 'SK Sultan Ismail', sesi: '', sesiKini: '', pen: 'P1', tab: 'belum', tahun: '', ikut: 'kelas',
    buka: new Set(), semua: [], satu: null, giliran: [], skrol: 0 };

const kunci = x => x.penilaian + '|' + x.kelas + '|' + x.subjek;
const tahunX = x => x.tahun || String(x.kelas).split(' ')[0];
const kelasX = x => { const t = tahunX(x); return namaKelas(t, x.kelas.startsWith(t + ' ') ? x.kelas.slice(t.length + 1) : x.kelas); };
const namaX = x => namaSubjek(x.subjek) + ', ' + kelasX(x);
const tempohX = x => PEN[x.penilaian][0] + ' ' + x.tahunRekod;
const pukalKunci = k => S.semua.find(x => kunci(x) === k);
const idSemak = x => rkId(x.kelas, x.subjek, x.tahunRekod) + '_' + x.penilaian;   // ID tetap: dua penyemak serentak = satu dokumen
const rujSemak = x => db.collection('semakan_penilaian').doc(x.semakId || idSemak(x));

pbdSesiLog.then(mula);
async function mula(akaun) {
    S.saya = String((akaun && (akaun.nama || akaun.emel)) || 'PENTADBIR').toUpperCase();
    $('siapa').textContent = hurufBesarAwal(S.saya);
    showLoading('Memuatkan rekod...');
    try {
        S.sesi = S.sesiKini = await dapatkanTahunSemasa();
        S.pen = new Date().getMonth() < 5 && String(new Date().getFullYear()) === S.sesi ? 'P1' : 'P2';
        if (+S.sesi > new Date().getFullYear()) S.pen = 'P1';
    } catch (e) { return gagalMuat(e); }
    db.collection('config').doc('system_settings').get().then(d => { if (d.exists && d.data().namaSekolah) S.sekolah = d.data().namaSekolah; }).catch(() => {});
    if (history.state) history.replaceState(null, '');
    muat();
}

// ── Bacaan ──────────────────────────────────────────────────────────────────
/* Hanya jika ringkasan sesi itu belum lengkap: ~16,000 dokumen, disimpan 15 minit. */
let cacheRekod = { sesi: null, pada: 0, senarai: null };
async function rekodSesi(sesi) {
    if (cacheRekod.sesi === sesi && Date.now() - cacheRekod.pada < 900000) return cacheRekod.senarai;
    const senarai = [];
    (await firestoreRetry(() => db.collection('rekod_pbd').where('tahun_rekod', '==', sesi).get())).forEach(doc => {
        const d = doc.data();   // simpan medan yang perlu sahaja
        senarai.push({ kelas: d.kelas, subjek: d.subjek, tahun: d.tahun, nama_guru: d.nama_guru, tarikh_string: d.tarikh_string, kp: (d.murid || []).map(m => m.noKp) });
    });
    cacheRekod = { sesi, pada: Date.now(), senarai };
    return senarai;
}

/* Kiraan datang daripada ringkasan_pbd: ~500 dokumen, bukan 16,000. Rekod penuh satu
   kelas hanya dibaca apabila penyemak membukanya (muatSatu). */
let cacheRingkas = { sesi: null, pada: 0, docs: null };
async function comboSesi(sesi, pen) {
    const combo = {};
    if (await rkLengkap(sesi)) {
        if (cacheRingkas.sesi !== sesi || Date.now() - cacheRingkas.pada > 300000) {
            const docs = [];
            (await firestoreRetry(() => db.collection('ringkasan_pbd').where('sesi', '==', sesi).get()))
                .forEach(d => { const x = d.data(); docs.push({ kelas: x.kelas, subjek: x.subjek, tahun: x.tahun, tempoh: x.tempoh || {} }); });
            cacheRingkas = { sesi, pada: Date.now(), docs };
        }
        cacheRingkas.docs.forEach(d => { const t = d.tempoh[pen];
            if (t && t.n) combo[d.kelas + '|' + d.subjek] = { kelas: d.kelas, subjek: d.subjek, tahun: d.tahun || '', guru: t.guru || '', rekod: t.n, murid: t.m }; });
        return combo;
    }
    const [dari, hingga] = julatTempoh(pen, sesi);
    (await rekodSesi(sesi)).forEach(d => {
        if (!d.tarikh_string || d.tarikh_string < dari || d.tarikh_string > hingga) return;
        const k = d.kelas + '|' + d.subjek, c = combo[k] || (combo[k] = { kelas: d.kelas, subjek: d.subjek, tahun: d.tahun || '', guru: '', rekod: 0, set: new Set() });
        c.guru = c.guru || d.nama_guru || ''; c.rekod++; d.kp.forEach(kp => c.set.add(kp));
    });
    Object.values(combo).forEach(c => { c.murid = c.set.size; delete c.set; });
    return combo;
}

/* Keputusan semakan satu sesi (boleh mencecah ~1,000 dokumen), disimpan 5 minit.
   Selepas menyimpan, simpanan ini dikemas kini terus tanpa membaca semula. */
let cacheSemak = { sesi: null, pada: 0, ikutId: {} };
async function semakSesi(sesi, baharu) {
    if (baharu || cacheSemak.sesi !== sesi || Date.now() - cacheSemak.pada > 300000) {
        const ikutId = {};
        (await firestoreRetry(() => db.collection('semakan_penilaian').where('tahun_rekod', '==', sesi).get(baharu ? { source: 'server' } : undefined)))
            .forEach(d => { ikutId[d.id] = d.data(); });
        cacheSemak = { sesi, pada: Date.now(), ikutId };
    }
    return cacheSemak.ikutId;
}
function ingatSemak(id, data) {   // serverTimestamp belum ada nilai pada peranti: guna masa kini
    const d = { ...(cacheSemak.ikutId[id] || {}), ...data };
    ['tarikh_semak', 'updatedAt', 'createdAt'].forEach(f => { if (data[f]) d[f] = new Date(); });
    cacheSemak.ikutId[id] = d;
}

let noMuat = 0;
async function muat() {
    const no = ++noMuat, { sesi, pen } = S;
    showLoading('Memuatkan rekod...');
    try { const [combo, semak] = await Promise.all([comboSesi(sesi, pen), semakSesi(sesi)]); if (no !== noMuat) return; bina(combo, semak); lukis(); }
    catch (e) { if (no === noMuat) gagalMuat(e); }
    if (no === noMuat) hideLoading();
}
function gagalMuat(e) {
    console.error(e); hideLoading();
    $('utama').innerHTML = '<div class="nota baiki"><div><b>Rekod tidak dapat dibuka.</b> Semak sambungan internet, kemudian cuba lagi.</div><button class="btn" data-a="muat">Cuba lagi</button></div>';
    ['kawal', 'senarai'].forEach(i => { $(i).innerHTML = ''; });
}

function bina(combo, semak) {
    const ikutKunci = {}; Object.entries(semak).forEach(([id, d]) => { ikutKunci[d.penilaian + '|' + d.kelas + '|' + d.subjek] = { id, ...d }; });
    const jadi = (c, pen, s) => ({ ...c, penilaian: pen, tahunRekod: S.sesi, semakId: s ? s.id : null, status: (s && s.status_semak) || 'BELUM_DISEMAK', oleh: (s && s.disemak_oleh) || '',
        pada: (s && s.tarikh_semak) || null, catatan: (s && s.catatan_semak) || '', notaGuru: (s && s.nota_guru) || '', sejarah: (s && s.sejarah_semakan) || [], kumpulan: (s && s.semak_kumpulan) || '' });
    S.semua = Object.values(combo).map(c => jadi(c, S.pen, ikutKunci[S.pen + '|' + c.kelas + '|' + c.subjek]));
    // Yang masih tertunggak daripada penilaian lain turut ditunjukkan, supaya tidak terlepas
    const ada = new Set(S.semua.map(kunci));
    Object.entries(ikutKunci).forEach(([k, s]) => { if (!ada.has(k) && PEN[s.penilaian] && ['PERLU_BAIKI', 'MENUNGGU_SEMAKAN'].includes(s.status_semak))
        S.semua.push(jadi({ kelas: s.kelas, subjek: s.subjek, tahun: s.tahun || '', guru: s.nama_guru || '', rekod: 0, murid: s.jumlah_murid || 0 }, s.penilaian, s)); });
    /* Nampak belum siap: kurang separuh daripada kebiasaan kelas lain (subjek dan Tahun sama). */
    const kump = {}; S.semua.filter(x => x.penilaian === S.pen && x.rekod).forEach(x => { (kump[tahunX(x) + '|' + x.subjek] = kump[tahunX(x) + '|' + x.subjek] || []).push(x); });
    Object.values(kump).forEach(a => { if (a.length < 3) return; const n = a.map(x => x.rekod).sort((p, q) => p - q), biasa = n[n.length >> 1]; a.forEach(x => { if (x.rekod * 2 < biasa) x.biasa = biasa; }); });
    const urut = x => (DARJAH_NO[tahunX(x)] || 9) + kelasX(x);
    S.semua.sort((a, b) => urut(a).localeCompare(urut(b)) || a.subjek.localeCompare(b.subjek));
}

// ── Senarai ─────────────────────────────────────────────────────────────────
const TAB = { belum: ['BELUM_DISEMAK', 'MENUNGGU_SEMAKAN'], tunggu: ['PERLU_BAIKI'], sudah: ['DISEMAK'] };
const dalamTahun = x => !S.tahun || tahunX(x) === S.tahun;
const dalamTab = t => S.semua.filter(x => TAB[t].includes(x.status) && dalamTahun(x));
const belumSemua = () => S.semua.filter(x => x.status === 'BELUM_DISEMAK' && dalamTahun(x));
const tahunTeks = () => S.tahun ? ' Tahun ' + DARJAH_NO[S.tahun] : '';
const btn = (a, v, teks, tekan, kelas) => `<button class="btn ${kelas || ''}" data-a="${a}" data-v="${esc(v)}"${tekan === undefined ? '' : ` aria-pressed="${tekan}"`}>${teks}</button>`;

function lukis() {
    const sesi = senaraiSesi(S.sesiKini);
    $('tempoh').innerHTML = (sesi.length > 1 ? `<div class="pilih" style="margin-bottom:14px"><span>Tahun rekod</span>${sesi.map(y => btn('sesi', y, y, y === S.sesi)).join('')}</div>` : '')
        + `<div class="dua" role="group" aria-label="Penilaian">${Object.entries(PEN).map(([k, [a, b]]) => btn('pen', k, `${a} ${S.sesi}<small>${b}</small>`, k === S.pen)).join('')}</div>`;

    const kini = S.semua.filter(x => x.penilaian === S.pen && x.rekod && dalamTahun(x)), sudah = kini.filter(x => x.status === 'DISEMAK').length, b = belumSemua().length, semula = dalamTab('belum').length - b;
    $('utama').innerHTML = !kini.length ? `<div class="siap-semua">Tiada rekod${tahunTeks()} untuk ${PEN[S.pen][0]} ${S.sesi}.</div>`
        : `<div class="utama-semak"><div><h2>${b ? `${b} rekod kelas${tahunTeks()} belum disemak` : semula ? `${semula} rekod perlu disemak semula` : `Tiada rekod${tahunTeks()} yang perlu disemak`}</h2>
            <span class="bar"><i style="width:${sudah / kini.length * 100}%"></i></span><span class="kecil">${sudah} daripada ${kini.length} sudah disemak. Satu rekod kelas = satu subjek bagi satu kelas.</span></div>
            ${b ? btn('pukal', '', `Semak semua (${b})`, undefined, 'utama') : ''}</div>`;

    const tahunAda = TAHUN_LIST.filter(t => S.semua.some(x => tahunX(x) === t));
    $('kawal').innerHTML = !S.semua.length ? '' : `<div class="pilih" role="group" aria-label="Tunjuk Tahun"><span>Tunjuk</span>${btn('tahun', '', 'Semua', !S.tahun)}${tahunAda.map(t => btn('tahun', t, 'Tahun ' + DARJAH_NO[t], S.tahun === t)).join('')}</div>
        <div class="pilih" role="group" aria-label="Susun ikut" style="margin:12px 0 22px"><span>Susun ikut</span>${[['kelas', 'Kelas'], ['subjek', 'Subjek'], ['guru', 'Guru']].map(([k, t]) => btn('ikut', k, t, S.ikut === k)).join('')}</div>
        <div class="tiga" role="tablist">${[['belum', 'Perlu disemak'], ['tunggu', 'Tunggu guru baiki'], ['sudah', 'Sudah disemak']].map(([k, t]) => `<button role="tab" aria-selected="${S.tab === k}" data-a="tab" data-v="${k}">${t} (${dalamTab(k).length})</button>`).join('')}</div>`;
    $('senarai').innerHTML = S.semua.length ? senaraiHTML() : '';
}

function barisHTML(x) {
    const tajuk = S.ikut === 'kelas' ? namaSubjek(x.subjek) : S.ikut === 'subjek' ? kelasX(x) : namaX(x), guru = S.ikut === 'guru' ? '' : x.guru ? 'Guru: ' + hurufBesarAwal(x.guru) : 'Nama guru tiada dalam rekod';
    const kira = x.rekod ? `${x.rekod} rekod, ${x.murid} murid` : '', akhir = x.sejarah[x.sejarah.length - 1];
    return `<li><div><b>${esc(tajuk)}</b>${guru ? `<span>${esc(guru)}</span>` : ''}<span>${kira}${x.penilaian !== S.pen ? ' ' + PEN[x.penilaian][0] : ''}</span>
        ${x.status === 'BELUM_DISEMAK' && x.biasa ? `<span class="oren">Nampak belum siap. Kelas lain biasanya ${x.biasa} rekod.</span>` : ''}
        ${x.status === 'MENUNGGU_SEMAKAN' ? '<span class="hijau">Guru sudah baiki dan hantar semula.</span>' : ''}
        ${x.status === 'PERLU_BAIKI' && akhir ? `<span>Mesej anda: ${esc(akhir.catatan)}</span>` : ''}
        ${x.status === 'DISEMAK' ? `<span class="hijau">Disemak oleh ${esc(hurufBesarAwal(x.oleh || '-'))}, ${esc(formatDate(x.pada))}${x.kumpulan ? ' (Semak semua)' : ''}</span>` : ''}</div>${btn('lihat', kunci(x), 'Lihat')}</li>`;
}
function kumpulan(senarai) {
    const g = new Map(); senarai.forEach(x => { const k = S.ikut === 'kelas' ? x.kelas : S.ikut === 'subjek' ? x.subjek : x.guru; if (!g.has(k)) g.set(k, []); g.get(k).push(x); });
    const a = [...g]; if (S.ikut !== 'kelas') a.sort((p, q) => !p[0] - !q[0] || p[0].localeCompare(q[0]));
    return a;
}
function senaraiHTML() {
    const semua = dalamTab(S.tab), semula = semua.filter(x => x.status === 'MENUNGGU_SEMAKAN'), biasa = semua.filter(x => x.status !== 'MENUNGGU_SEMAKAN');
    if (!semua.length) return `<div class="siap-semua">${{ belum: 'Semua sudah disemak.', tunggu: 'Tiada rekod yang sedang dibaiki oleh guru.', sudah: 'Belum ada rekod yang disemak.' }[S.tab]}</div>`;
    let h = '';
    if (semula.length) h += `<div class="kump-s buka"><div class="kump-atas"><div><h3>Guru sudah baiki (${semula.length})</h3><p>Sila lihat semula satu persatu.</p></div></div><ul class="snrai">${(ikut => { S.ikut = 'subjek_kelas'; const o = semula.map(barisHTML).join(''); S.ikut = ikut; return o; })(S.ikut)}</ul></div>`;
    if (S.tab === 'sudah') {   // setiap tekanan "Semak semua" boleh dibatalkan sekali gus
        const g = {}; S.semua.filter(x => x.status === 'DISEMAK' && x.kumpulan).forEach(x => { (g[x.kumpulan] = g[x.kumpulan] || []).push(x); });
        h += Object.entries(g).sort((a, b) => b[0].localeCompare(a[0])).map(([k, a]) => `<div class="nota" style="margin-bottom:12px"><div><b>Semak semua: ${a.length} rekod</b><br>${esc(hurufBesarAwal(a[0].oleh))}, ${esc(formatDate(a[0].pada))}</div>${btn('batal', k, 'Batalkan')}</div>`).join('');
    }
    const satu = { kelas: 'subjek', subjek: 'kelas', guru: 'rekod kelas' }[S.ikut];
    return h + kumpulan(biasa).map(([k, a]) => {
        const buka = S.buka.has(S.ikut + '|' + k), nama = S.ikut === 'kelas' ? kelasX(a[0]) : S.ikut === 'subjek' ? namaSubjek(k) : k ? hurufBesarAwal(k) : 'Nama guru tiada dalam rekod';
        return `<section class="kump-s${buka ? ' buka' : ''}"><div class="kump-atas"><div><h3>${esc(nama)}</h3><p>${a.length} ${satu} ${{ belum: 'belum disemak', tunggu: 'sedang dibaiki', sudah: 'sudah disemak' }[S.tab]}</p></div>
            <div class="kump-btn"><button class="btn" data-a="buka" data-v="${esc(k)}" aria-expanded="${buka}">${buka ? 'Tutup senarai' : 'Buka senarai'}</button>${S.tab === 'belum' ? btn('pukal', k, `Semak semua (${a.length})`, undefined, 'utama').replace('data-a="pukal"', 'data-a="pukal" data-k="1"') : ''}</div></div>
            ${buka ? `<ul class="snrai">${a.map(barisHTML).join('')}</ul>` : ''}</section>`;
    }).join('');
}
const hasil = (teks, butang) => { $('hasil').innerHTML = teks ? `<div class="nota"><div><b>${teks}</b></div>${butang || ''}</div>` : ''; };

// ── Semak semua ─────────────────────────────────────────────────────────────
const tunggu = d => new Promise(ok => { d.returnValue = ''; d.onclose = () => ok(d.returnValue === 'ya'); d.showModal(); });
const adaInternet = () => navigator.onLine || (showToast('Tiada internet. Tiada apa disimpan.', 'error'), false);

async function tanyaPukal(k, adaKumpulan) {
    const semua = !adaKumpulan ? belumSemua() : (kumpulan(belumSemua()).find(([n]) => n === k) || [0, []])[1]; if (!semua.length) return;
    const kurang = semua.filter(x => x.biasa), belumTamat = tarikhTempatan(new Date()) <= julatTempoh(S.pen, S.sesi)[1];
    $('dp-tajuk').textContent = `Tanda ${semua.length} rekod kelas sudah disemak?`;
    $('dp-isi').innerHTML = `<p>${PEN[S.pen][0]} ${S.sesi}${adaKumpulan ? ', ' + esc(S.ikut === 'kelas' ? kelasX(semua[0]) : S.ikut === 'subjek' ? namaSubjek(k) : hurufBesarAwal(k) || 'tiada nama guru') : tahunTeks() && ',' + tahunTeks()}. Disemak oleh ${esc(hurufBesarAwal(S.saya))}.</p>
        <p>Selepas ini guru tidak boleh mengubah rekod itu. Jika tersilap, anda boleh batalkan.</p>
        ${belumTamat ? `<div class="nota baiki"><div><b>${PEN[S.pen][0]} belum tamat.</b> Guru yang belum siap tidak akan dapat menambah rekod.</div></div>` : ''}
        ${kurang.length ? `<label class="tanda"><input type="checkbox" id="dp-tinggal" checked><span><b>Tinggalkan ${kurang.length} rekod yang nampak belum siap.</b> Rekodnya kurang separuh daripada kelas lain.</span></label>
            <details><summary>Lihat ${kurang.length} rekod itu</summary><ul class="senarai-kecil">${kurang.map(x => `<li>${esc(namaX(x))}: ${x.rekod} rekod (biasanya ${x.biasa})</li>`).join('')}</ul></details>` : ''}`;
    const pilihan = () => $('dp-tinggal') && $('dp-tinggal').checked ? semua.filter(x => !x.biasa) : semua;
    const kemas = () => { const n = pilihan().length; $('dp-ya').textContent = n ? `Ya, semak ${n} rekod` : 'Tiada rekod dipilih'; $('dp-ya').disabled = !n; }; kemas();
    if ($('dp-tinggal')) $('dp-tinggal').onchange = kemas;
    if (await tunggu($('d-pukal'))) await semakPukal(pilihan());
}

const baharuSejarah = (lama, keputusan, catatan) => [...lama, { bil: lama.length + 1, tarikh: formatDate(new Date()), oleh: S.saya, keputusan, catatan }];
let sibuk = false;
async function semakPukal(senarai) {
    if (sibuk || !adaInternet()) return; sibuk = true;
    const kump = 'SP' + Date.now(); let siap = 0, ralat = null;
    showLoading('Menyemak status terkini...');
    try {
        /* Penyemak lain mungkin baru menyimpan. Sedikit kelas = baca kelas itu sahaja. */
        const kelas = [...new Set(senarai.map(x => x.kelas))];
        if (kelas.length > 5) await semakSesi(S.sesi, true);
        else (await Promise.all(kelas.map(k => db.collection('semakan_penilaian').where('kelas', '==', k).where('tahun_rekod', '==', S.sesi).get({ source: 'server' }))))
            .forEach(s => s.forEach(d => { cacheSemak.ikutId[d.id] = d.data(); }));
        const kiniK = {}; Object.entries(cacheSemak.ikutId).forEach(([id, d]) => { kiniK[d.penilaian + '|' + d.kelas + '|' + d.subjek] = { id, st: d.status_semak || 'BELUM_DISEMAK', sejarah: d.sejarah_semakan || [] }; });
        const tulis = senarai.map(x => ({ x, s: kiniK[kunci(x)] })).filter(({ s }) => !s || s.st === 'BELUM_DISEMAK');
        for (let i = 0; i < tulis.length; i += 100) {
            showLoading(`Menyimpan ${i} daripada ${tulis.length}. Jangan tutup halaman ini.`);
            const batch = db.batch(), isi = tulis.slice(i, i + 100).map(({ x, s }) => {
                const id = s ? s.id : idSemak(x), sejarah = baharuSejarah(s ? s.sejarah : [], 'LULUS', '');
                const d = { tahun_rekod: x.tahunRekod, kelas: x.kelas, tahun: x.tahun, subjek: x.subjek, nama_guru: x.guru, penilaian: x.penilaian, status_semak: 'DISEMAK', disemak_oleh: S.saya,
                    tarikh_semak: getTimestamp(), catatan_semak: '', sejarah_semakan: sejarah, jumlah_semakan: sejarah.length, jumlah_murid: x.murid, semak_kumpulan: kump, updatedAt: getTimestamp(), ...(s ? {} : { createdAt: getTimestamp() }) };
                const ruj = db.collection('semakan_penilaian').doc(id); if (s) batch.update(ruj, d); else batch.set(ruj, d);
                return [id, d];
            });
            await batch.commit(); isi.forEach(([id, d]) => ingatSemak(id, d)); siap += isi.length;
            await new Promise(r => setTimeout(r, 0));
        }
    } catch (e) { console.error(e); ralat = e; }
    sibuk = false; hideLoading(); await muat();
    const batal = siap ? btn('batal', kump, 'Batalkan') : '';
    hasil(ralat ? `Terhenti: ${siap} daripada ${senarai.length} rekod sempat disimpan. Semak internet, kemudian tekan Semak semua sekali lagi.`
        : siap ? `Siap. ${siap} rekod kelas sudah disemak.${siap < senarai.length ? ` ${senarai.length - siap} lagi sudah ada keputusan penyemak lain.` : ''}` : 'Rekod itu sudah ada keputusan penyemak lain. Tiada apa diubah.', batal);
    scrollTo(0, 0);
}

const medanBuka = () => ({ status_semak: 'BELUM_DISEMAK', disemak_oleh: null, tarikh_semak: null, catatan_semak: '', sejarah_semakan: [], jumlah_semakan: 0, semak_kumpulan: null, updatedAt: getTimestamp() });
async function tanyaSah(tajuk, isi, ya) { $('ds-tajuk').textContent = tajuk; $('ds-isi').textContent = isi; $('ds-ya').textContent = ya; return tunggu($('d-sah')); }
async function batalPukal(kump) {
    const n = Object.values(cacheSemak.ikutId).filter(d => d.semak_kumpulan === kump && d.status_semak === 'DISEMAK').length;
    if (sibuk || !await tanyaSah('Batalkan Semak semua?', `${n} rekod kelas akan kembali kepada belum disemak. Guru boleh mengubahnya semula. TP murid tidak terjejas.`, 'Ya, batalkan') || !adaInternet()) return;
    sibuk = true; showLoading('Membatalkan. Jangan tutup halaman ini.'); let siap = 0, ralat = null;
    try {
        const docs = (await db.collection('semakan_penilaian').where('semak_kumpulan', '==', kump).get({ source: 'server' })).docs.filter(d => d.data().status_semak === 'DISEMAK');
        for (let i = 0; i < docs.length; i += 100) {
            const batch = db.batch(), k = docs.slice(i, i + 100); k.forEach(d => batch.update(d.ref, medanBuka()));
            await batch.commit(); k.forEach(d => ingatSemak(d.id, medanBuka())); siap += k.length;
        }
    } catch (e) { console.error(e); ralat = e; }
    sibuk = false; hideLoading(); await muat();
    hasil(ralat ? `Terhenti: ${siap} rekod sempat dibatalkan. Cuba sekali lagi.` : `${siap} rekod kelas kembali kepada belum disemak.`, ralat ? btn('batal', kump, 'Batalkan bakinya') : ''); scrollTo(0, 0);
}

// ── Satu rekod kelas ────────────────────────────────────────────────────────
function bukaSatu(k, ganti, mesej) {
    const x = pukalKunci(k); if (!x) return;
    if (!ganti) { S.skrol = scrollY; S.giliran = (S.tab === 'belum' && x.status === 'MENUNGGU_SEMAKAN' ? dalamTab(S.tab).filter(y => y.status === x.status)
        : (kumpulan(dalamTab(S.tab).filter(y => y.status === x.status)).find(([, a]) => a.includes(x)) || [0, [x]])[1]).map(kunci); hasil(''); }
    history[ganti ? 'replaceState' : 'pushState']({ satu: k }, '');
    S.satu = { x, murid: null, topik: [], sk: null, urut: 'tp', mesej: mesej || '' };
    $('v-senarai').hidden = true; $('v-satu').hidden = false; lukisSatu(); scrollTo(0, 0);
    muatSatu(S.satu);
}
function tutupSatu() { S.satu = null; $('v-satu').hidden = true; $('v-senarai').hidden = false; lukis(); scrollTo(0, S.skrol); }
addEventListener('popstate', () => { if (S.satu) { document.querySelectorAll('dialog[open]').forEach(d => d.close('')); tutupSatu(); } });

async function muatSatu(P) {
    const x = P.x, [dari, hingga] = julatTempoh(x.penilaian, x.tahunRekod); P.ralat = null;
    try {
        const snap = await firestoreRetry(() => db.collection('rekod_pbd').where('kelas', '==', x.kelas).where('subjek', '==', x.subjek).where('tahun_rekod', '==', x.tahunRekod).get());
        const rekod = snap.docs.map(d => d.data()).filter(d => d.tarikh_string && d.tarikh_string >= dari && d.tarikh_string <= hingga), murid = {}, topik = {};
        P.sk = rekod.length ? skalaRekod(rekod[0]) : skalaTP(x.tahunRekod, tahunX(x));
        rekod.forEach(d => {
            const n = d.topik_pembelajaran_main || d.topik || '(Tiada topik)', t = topik[n] || (topik[n] = { nama: n, n: 0, s: 0, b: 0 }); t.n++;
            (d.murid || []).forEach(m => { const o = murid[m.noKp] || (murid[m.noKp] = { noKp: m.noKp, namaMurid: m.namaMurid, s: 0, n: 0 });
                if (m.tp > 0) { o.s += m.tp; o.n++; t.s += m.tp; t.b++; } });   // TP 0 = belum dinilai, bukan markah sifar
        });
        const semua = Object.values(murid).map(m => { const tp = m.n ? tpPurata(m.s / m.n, P.sk) : 0; return { noKp: m.noKp, namaMurid: m.namaMurid, bilRekod: m.n, avgTP: m.n ? +(m.s / m.n).toFixed(2) : 0, tp, penguasaan: tp ? penguasaanTP(tp, P.sk.lulus) : '' }; });
        P.belumNilai = semua.filter(m => !m.tp); P.murid = semua.filter(m => m.tp); P.topik = Object.values(topik).filter(t => t.b); P.bil = rekod.length;
        P.purata = P.murid.length ? +(P.murid.reduce((a, m) => a + m.avgTP, 0) / P.murid.length).toFixed(2) : 0;
    } catch (e) { console.error(e); P.ralat = e; }
    if (S.satu === P) lukisSatu();
}

const lencana = (purata, sk, teks) => { const tp = tpPurata(purata, sk); return `<span class="lencana tp${warnaStatus(tp, sk)}">${teks || 'TP' + tp}</span>`; };
const statusHTML = ya => `<span class="kuasa ${ya ? 'ya' : 'belum'}">${ya ? 'Menguasai' : 'Belum menguasai'}</span>`;
function lukisSatu() {
    const P = S.satu, { x, murid, sk } = P, siap = x.status === 'DISEMAK', i = S.giliran.indexOf(kunci(x));
    let isi;
    if (P.ralat) isi = '<div class="nota baiki"><div><b>Rekod ini tidak dapat dibuka.</b> Semak sambungan internet.</div><button class="btn" data-a="cuba">Cuba lagi</button></div>';
    else if (!murid) isi = '<div class="siap-semua" role="status">Membuka rekod...</div>';
    else if (!murid.length) isi = '<div class="nota baiki"><div><b>Tiada TP dalam rekod ini.</b> Guru belum menilai murid bagi penilaian ini.</div></div>';
    else {
        const lulus = murid.filter(m => m.tp >= sk.lulus).length, st = statusTP(P.purata, sk);
        const susun = murid.slice().sort((a, b) => (P.urut === 'tp' ? a.avgTP - b.avgTP : 0) || a.namaMurid.localeCompare(b.namaMurid));
        isi = `<section><h2>${lulus} daripada ${murid.length} murid menguasai</h2><p>Purata kelas ${P.purata.toFixed(2)} (TP${st.tp}). TP${sk.lulus}${sk.lulus < sk.maks ? ' ke atas' : ''} dikira menguasai.</p>
            <div class="angka">${sk.nom.map(v => `<div class="tp${warnaStatus(v, sk)}"><span>TP${v}</span><b>${murid.filter(m => m.tp === v).length}</b><span>murid</span></div>`).join('')}</div></section>
        ${P.belumNilai.length ? `<div class="nota baiki"><div><b>${P.belumNilai.length} murid belum diberi TP:</b> ${esc(P.belumNilai.map(m => hurufBesarAwal(m.namaMurid)).join(', '))}</div></div>` : ''}
        <section><div class="rek-tajuk"><h2>Senarai murid</h2><div class="pilih">${btn('urut', 'tp', 'TP rendah dahulu', P.urut === 'tp')}${btn('urut', 'nama', 'Ikut nama', P.urut === 'nama')}</div></div>
            <table class="rek-jad"><thead><tr><th>Bil</th><th>Nama</th><th>TP</th><th class="sorok-tel">Penguasaan</th></tr></thead><tbody>${susun.map((m, n) => `<tr><td>${n + 1}</td><td>${esc(hurufBesarAwal(m.namaMurid))}</td><td>${lencana(m.avgTP, sk, 'TP' + m.tp)}</td><td class="sorok-tel">${statusHTML(m.tp >= sk.lulus)}</td></tr>`).join('')}</tbody></table></section>
        <details><summary>Lihat TP ikut topik (${P.topik.length})</summary><table class="rek-jad"><thead><tr><th>Bil</th><th>Topik</th><th>Purata kelas</th><th class="sorok-tel">Penguasaan</th></tr></thead><tbody>${P.topik.slice().sort((a, b) => a.s / a.b - b.s / b.b).map((t, n) => `<tr><td>${n + 1}</td><td>${esc(t.nama)}</td><td>${lencana(t.s / t.b, sk)}</td><td class="sorok-tel">${statusHTML(tpPurata(t.s / t.b, sk) >= sk.lulus)}</td></tr>`).join('')}</tbody></table></details>`;
    }
    const sejarah = x.sejarah.length && !(siap && x.sejarah.length === 1) ? `<details${x.status === 'DISEMAK' ? '' : ' open'}><summary>Semakan sebelum ini (${x.sejarah.length})</summary><ul class="senarai-kecil">${x.sejarah.map(s => `<li>${esc(s.tarikh || '')}, ${esc(hurufBesarAwal(s.oleh || '-'))}: ${s.keputusan === 'LULUS' ? 'sudah disemak' : 'minta guru baiki'}${s.catatan ? '. ' + esc(s.catatan) : ''}</li>`).join('')}</ul></details>` : '';
    const kaki = siap ? (murid && murid.length ? btn('pdf', '', 'Simpan PDF', undefined, 'utama') : '') + btn('bukasemula', '', 'Buka semula')
        : murid ? (murid.length ? btn('lulus', '', 'Tanda sudah disemak', undefined, 'utama') : '') + btn('baiki', '', 'Minta guru baiki') : '';
    $('v-satu').innerHTML = `${P.mesej ? `<div class="nota" role="status"><div><b>${esc(P.mesej)}</b></div></div>` : ''}
        <div class="rek-tajuk">${btn('balik', '', '← Kembali ke senarai')}${S.giliran.length > 1 && i >= 0 ? `<div class="pilih"><button class="btn" data-a="arah" data-v="-1"${i ? '' : ' disabled'}>‹ Sebelum</button><b>${i + 1} daripada ${S.giliran.length}</b><button class="btn" data-a="arah" data-v="1"${i < S.giliran.length - 1 ? '' : ' disabled'}>Seterusnya ›</button></div>` : ''}</div>
        <div><h2 style="font-size:32px" tabindex="-1">${esc(namaX(x))}</h2><p>${tempohX(x)}, ${PEN[x.penilaian][1]}</p><p>${x.guru ? 'Guru: ' + esc(hurufBesarAwal(x.guru)) : 'Nama guru tiada dalam rekod'}${P.bil ? '. ' + P.bil + ' rekod' : ''}</p></div>
        ${siap ? `<div class="nota"><div><b>Sudah disemak</b> oleh ${esc(hurufBesarAwal(x.oleh || '-'))}, ${esc(formatDate(x.pada))}.${x.catatan ? ' ' + esc(x.catatan) : ''}</div></div>` : ''}
        ${x.status === 'MENUNGGU_SEMAKAN' ? `<div class="nota"><div><b>Guru sudah baiki dan hantar semula.</b>${x.notaGuru ? ' Mesej guru: ' + esc(x.notaGuru) : ''}</div></div>` : ''}
        ${x.status === 'PERLU_BAIKI' ? '<div class="nota baiki"><div><b>Guru sedang membaiki rekod ini.</b></div></div>' : ''}
        ${x.status === 'BELUM_DISEMAK' && x.biasa ? `<div class="nota baiki"><div><b>Nampak belum siap.</b> ${x.rekod} rekod sahaja. Kelas lain biasanya ${x.biasa}.</div></div>` : ''}
        ${sejarah}${isi}${kaki ? `<div class="kaki-semak">${kaki}</div>` : ''}`;
}

/* Status dibaca semula dalam transaksi: keputusan penyemak lain tidak ditimpa. */
async function simpanSatu(keputusan, catatan) {
    const P = S.satu; if (sibuk || !P || !P.murid || !adaInternet()) return; sibuk = true;
    const x = P.x, ruj = rujSemak(x), lulus = keputusan === 'LULUS'; let tulis;
    showLoading('Menyimpan...');
    try {
        await db.runTransaction(async tx => {
            const d = await tx.get(ruj), lama = d.exists ? d.data() : null;
            if (((lama && lama.status_semak) || 'BELUM_DISEMAK') !== x.status) throw Object.assign(new Error('Status berubah'), { berubah: true });
            const sejarah = baharuSejarah((lama && lama.sejarah_semakan) || [], keputusan, catatan);
            tulis = { tahun_rekod: x.tahunRekod, kelas: x.kelas, tahun: x.tahun, subjek: x.subjek, nama_guru: x.guru, penilaian: x.penilaian, status_semak: lulus ? 'DISEMAK' : 'PERLU_BAIKI', disemak_oleh: S.saya,
                tarikh_semak: getTimestamp(), catatan_semak: catatan, sejarah_semakan: sejarah, jumlah_semakan: sejarah.length, jumlah_murid: P.murid.length, avg_tp_kelas: P.purata, semak_kumpulan: null,
                murid_rumusan: P.murid.slice().sort((a, b) => a.namaMurid.localeCompare(b.namaMurid)).map((m, i) => ({ bil: i + 1, noKp: m.noKp, namaMurid: m.namaMurid, bilRekod: m.bilRekod, avgTP: m.avgTP, penguasaan: m.penguasaan })), updatedAt: getTimestamp() };
            if (lama) tx.update(ruj, tulis); else tx.set(ruj, { ...tulis, createdAt: getTimestamp() });
        });
        ingatSemak(ruj.id, tulis);
    } catch (e) {
        console.error(e); sibuk = false; hideLoading();
        if (!e.berubah) return showToast('Tidak dapat disimpan. Semak internet, kemudian cuba lagi.', 'error');
        cacheSemak.sesi = null; await muat(); balikSenarai('Penyemak lain atau guru baru mengubah status rekod ini. Senarai sudah dikemas kini.'); return;
    }
    const asal = x.status, i = S.giliran.indexOf(kunci(x)), mesej = lulus ? `${namaX(x)} sudah disemak.` : `${namaX(x)} dihantar kepada guru untuk dibaiki.`;
    await muat(); sibuk = false;
    const lagi = [...S.giliran.slice(i + 1), ...S.giliran.slice(0, Math.max(i, 0))].find(k => { const y = pukalKunci(k); return y && y.status === asal; });
    if (lagi && asal !== 'PERLU_BAIKI') bukaSatu(lagi, true, mesej + ' Ini rekod seterusnya.'); else balikSenarai(mesej);
}
function balikSenarai(mesej) { S.skrol = 0; hasil(esc(mesej)); history.back(); }

async function bukaSemula() {
    const { x } = S.satu;
    if (sibuk || !await tanyaSah('Buka semula rekod ini?', `${namaX(x)}, ${tempohX(x)}. Guru boleh mengubah rekod ini semula, dan anda perlu menyemaknya sekali lagi.`, 'Ya, buka semula') || !adaInternet()) return;
    sibuk = true; showLoading('Membuka semula...');
    try { const ruj = rujSemak(x); await ruj.update(medanBuka()); ingatSemak(ruj.id, medanBuka()); await muat(); sibuk = false; balikSenarai(`${namaX(x)} dibuka semula.`); }
    catch (e) { console.error(e); sibuk = false; hideLoading(); showToast('Tidak dapat dibuka semula. Cuba lagi.', 'error'); }
}

// ── PDF ─────────────────────────────────────────────────────────────────────
async function simpanPDF() {
    const { x, murid, sk, purata } = S.satu, kotak = (a, b) => `<div style="padding:6px;background:#f8f9fa;border-radius:4px;"><strong style="color:#667eea;">${a}:</strong> ${esc(b)}</div>`;
    if (!window.html2pdf) return showToast('PDF belum sedia. Cuba lagi sebentar.', 'error');
    showLoading('Menyediakan PDF...'); const t = $('pdfSemakTemplate'), tempoh = PEN[x.penilaian].join(', ') + ' ' + x.tahunRekod;
    try {
        $('pdfNamaSekolah').textContent = S.sekolah; $('pdfSubtitle').textContent = [x.subjek, x.kelas, tempoh].join(' | ');
        $('pdfInfoGrid').innerHTML = kotak('Subjek', x.subjek) + kotak('Kelas', x.kelas) + kotak('Guru', x.guru || '-') + kotak('Tempoh', tempoh) + kotak('Jumlah Murid', murid.length + ' orang') + kotak('Pusingan Semakan', x.sejarah.length);
        $('pdfMuridTbody').innerHTML = murid.slice().sort((a, b) => a.namaMurid.localeCompare(b.namaMurid)).map((m, i) => { const ya = m.tp >= sk.lulus, td = (v, g) => `<td style="padding:7px;border:1px solid #ddd;text-align:center;${g || ''}">${v}</td>`;
            return `<tr>${td(i + 1)}${td(esc(m.namaMurid), 'text-align:left;')}${td(m.bilRekod)}${td(m.avgTP.toFixed(2), `font-weight:700;background:${ya ? '#dcfce7;color:#15803d' : '#fee2e2;color:#991b1b'};`)}${td(m.penguasaan)}</tr>`; }).join('');
        $('pdfFooterBox').innerHTML = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:15px;font-size:11px;margin-bottom:15px;"><div style="background:#f0fdf4;padding:12px;border-radius:6px;border:1px solid #86efac;"><strong style="color:#15803d;">STATUS SEMAKAN</strong><br>Disemak oleh: ${esc(x.oleh || '-')}<br>Tarikh: ${esc(formatDate(x.pada) || '-')}<br>Catatan: ${esc(x.catatan || '-')}</div>
            <div style="background:#f1f5f9;padding:12px;border-radius:6px;text-align:center;"><strong style="color:#667eea;">PURATA KELAS</strong><br><span style="font-size:26px;font-weight:800;color:#667eea;">${purata.toFixed(2)}</span><br>${statusTP(purata, sk).teks}</div></div>
            <div style="text-align:center;color:#999;font-size:9px;border-top:1px solid #eee;padding-top:10px;">${esc(S.sekolah)}, Sistem Rekod PBD. Dicetak: ${formatDate(new Date())}</div>`;
        // Fon mesti sampai dahulu: jika tidak, tinggi diukur dengan fon lain dan hujung senarai terpotong
        await Promise.all(['14px Amiri', 'bold 14px Amiri'].map(f => document.fonts.load(f))).catch(() => {});
        t.classList.add('active');
        await html2pdf().set({ margin: 10, filename: `Semakan_${x.penilaian}_${x.kelas}_${x.subjek}_${x.tahunRekod}.pdf`.replace(/\s+/g, '_'), image: { type: 'jpeg', quality: 0.98 }, pagebreak: { mode: 'css', avoid: ['tr', '#pdfFooterBox'] },
            html2canvas: { scale: 2, useCORS: true, letterRendering: true }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } }).from(t).save();
        showToast('PDF sudah disimpan dalam Muat turun.', 'success');
    } catch (e) { console.error(e); showToast('PDF tidak dapat dibuat. Cuba lagi.', 'error'); }
    t.classList.remove('active'); hideLoading();
}

// ── Butang ──────────────────────────────────────────────────────────────────
const AKSI = {
    keluar: pbdLogKeluar, muat: () => S.sesi ? muat() : location.reload(),
    sesi: v => { S.sesi = v; hasil(''); muat(); }, pen: v => { S.pen = v; hasil(''); muat(); },
    tahun: v => { S.tahun = v; lukis(); }, ikut: v => { S.ikut = v; lukis(); }, tab: v => { S.tab = v; lukis(); },
    buka: v => { const k = S.ikut + '|' + v; if (!S.buka.delete(k)) S.buka.add(k); lukis(); },
    pukal: (v, b) => tanyaPukal(v, !!b.dataset.k), batal: batalPukal, lihat: v => bukaSatu(v),
    balik: () => history.back(), cuba: () => { S.satu.ralat = null; lukisSatu(); muatSatu(S.satu); }, urut: v => { S.satu.urut = v; lukisSatu(); },
    arah: v => { const k = S.giliran[S.giliran.indexOf(kunci(S.satu.x)) + +v]; if (k) bukaSatu(k, true); },
    lulus: () => simpanSatu('LULUS', ''), bukasemula: bukaSemula, pdf: simpanPDF,
    baiki: async () => { const t = $('db-catatan'), kemas = () => { $('db-ya').disabled = !t.value.trim(); }; t.value = ''; t.oninput = kemas; kemas(); if (await tunggu($('d-baiki'))) simpanSatu('PERLU_BAIKI', t.value.trim()); },
    ayat: v => { const t = $('db-catatan'); if (!t.value.includes(v)) t.value = (t.value.trim() + ' ' + v).trim(); t.oninput(); }
};
$('db-ayat').innerHTML = AYAT_BAIKI.map(a => btn('ayat', a, a).replace('<button', '<button type="button"')).join('');
document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    const { a, v } = b.dataset, dahulu = b.closest('#v-senarai,#v-satu');
    AKSI[a](v, b);
    // Senarai dilukis semula: kembalikan fokus papan kekunci kepada butang yang sama
    if (dahulu && !b.isConnected && !document.querySelector('dialog[open]')) { const c = [...dahulu.querySelectorAll(`[data-a="${a}"]`)].find(y => y.dataset.v === v); if (c) c.focus({ preventScroll: true }); }
});
