# CLAUDE.md

Panduan untuk Claude Code apabila bekerja dengan repositori ini.

## Gambaran Projek

**Sistem Rekod PBD** — aplikasi web Pentaksiran Bilik Darjah untuk SK Sultan Ismail.
Vanilla HTML/CSS/JS, Firebase Firestore (compat SDK v9), Firebase Hosting.
Semua teks UI dalam Bahasa Malaysia.

**Firebase:** `hipersispbd` · **Hos:** https://hipersispbd.web.app

```bash
firebase deploy --only hosting
```

## Sambung di sini (status 2026-12-24)

Semua kod sudah commit, deploy dan push. Sesi semasa dalam Firestore masih `2026`.

**Menunggu pengguna:**
1. PDF KPM Tahun 1 KP2027: Bahasa Inggeris SK, Pendidikan Islam, Pendidikan Moral, dimuat turun ke Downloads dari
   https://bpk.moe.gov.my/kurikulum/kp2027/dokumen-kurikulum/sekolah-rendah/tahun-1 (portal menolak muat turun automatik;
   jangan pintas, jangan reka isinya). Kemudian: tambah ke `kurikulum/kp2027-tahun1.json`, padankan setiap ayat dengan PDF,
   jalankan `masuk.mjs`. Jangkaan bilangan (semakan silang SmartRPH, bukan sumber): BI 24, PI 24 (tulisan Jawi), Moral 57.
2. Senarai murid 2027 (CSV), kemudian naik tahun dan tukar `tahunSemasa`. PBD 2026 + SPPB dianggap selesai (pengguna, 2026-12-24).
3. Log masuk (sudah wajib): seorang guru menguji dahulu, kemudian hantar mesej daftar kelas 2027 kepada semua. Tukar staf bukan guru kepada
   "Tiada akses" (kini tiada seorang pun), dan tambah super admin kedua. Daftar kelas 2027 masih kosong.
4. Sahkan dengan KPM/PPD: ambang menguasai Tahun 1 (kini TP3 daripada 3).
5. Skrin borang SPPB Tahun 1 yang baharu, sebelum PBD Helper Tahun 1 dibuka.

Jangan rekod Tahun 1 2027 sebelum sesi ditukar. "Kira semula sesi semasa" bagi 2026 SUDAH siap (`config/ringkasan_2026.versi` = 2).

## Struktur

| Fail | Fungsi |
|---|---|
| `public/index.html` + `js/utama.js` | **Kelas saya** — halaman utama guru |
| `public/buku.html` + `js/buku.js` | **Buku rekod** — murid × semua kemahiran satu topik (laluan utama merekod) |
| `public/rekod.html` + `js/rekod.js` | Rekod terperinci satu kemahiran, PDF, padam (`?id=<docId>`) |
| `public/log-masuk.html` + `js/log-masuk.js` + `js/keselamatan.js` | Log masuk Google (`KESELAMATAN_AKTIF = true`) |
| `public/js/akaun-guru.js` + `css/akaun-guru.css` | Tab GURU admin: salin staf Thumbin, pilih peranan |
| `public/js/tetapan-tp.js` | Admin → Kawalan Sistem: bilangan TP setiap Tahun ikut sesi |
| `public/js/paparan.js` · `css/pbd.css` | Nama paparan, storan peranti · gaya halaman guru |
| `firestore.rules` | Peraturan Firestore (terkunci, lihat § Keselamatan) |
| `public/analisa.html` + `js/analisa.js` | 6 tab analisis + Isi Pantas PBD |
| `public/semakan.html` + `js/semakan.js` + `css/semakan.css` | Semak rekod guru: satu persatu atau Semak semua |
| `public/pengurusan-murid.html` + `js/murid.js` | Urus murid |
| `public/js/isipantas.js` | Jana rekod pukal + tulis semula TP sedia ada |
| `public/js/sync-murid.js` | Selaras murid ↔ rekod PBD |
| `public/helper-pbd.html` | Panduan pasang bookmarklet (DIJANA) |
| `helper-pbd/tampal-pbd.js` | Sumber bookmarklet SPPB |
| `helper-pbd/bina-panduan.js` | Pembina: `node helper-pbd/bina-panduan.js` |
| `public/dashboard.html` | Dashboard LAMA (2026, statik). Sejak 2026-12-24 alamatnya dialihkan ke `dashboard-baru.html` (`firebase.json` → redirects) |
| `public/js/dashboard-data.js` | Agregat untuk dashboard (DIJANA) |
| `dashboard/jana-data.mjs` | Penjana: `node dashboard/jana-data.mjs 2026` |
| `public/dashboard-baru.html` + `js/dashboard-pentas.js` | Dashboard pembentangan baharu (`/dashboard-baru.html`; satu-satunya dashboard, keputusan pengguna 2026-12-24) |
| `public/daftar-topik.html` + `js/daftar-topik.js` | Topik dan kemahiran: guru membetulkan, menyorok, menambah |
| `kurikulum/kp2027-tahun1.json` + `kurikulum/masuk.mjs` | Sukatan rasmi KPM dan skrip pemasukannya |
| `public/js/ringkasan.js` | Analisis automatik: rekod → `ringkasan_pbd` → dashboard |
| `mockup/bina-mockup.mjs` | Bina mockup satu fail (2027 = murid rekaan) |

## Koleksi Firestore

`murid` · `subjek` · `topik_pembelajaran` · `rekod_pbd` · `config` · `semakan_penilaian` · `kelas_guru`

**`rekod_pbd` menyimpan SALINAN senarai murid** dalam array `murid`. Memadam atau
menambah murid dalam koleksi `murid` TIDAK mengemas kini salinan itu — gunakan
`sync-murid.js`, yang dipanggil secara automatik oleh fungsi padam/tambah.

### Bersih Murid Hantu — dua fasa, mesti melepaskan kawalan

Butang 🧹 di `pengurusan-murid.html`. Tahun+Kelas dipilih → satu kelas;
dibiarkan kosong → SEMUA kelas (38 kelas, ~9,200 rekod, ~80 saat imbasan).

Mod semua-kelas wujud kerana hantu tersebar: membersih satu demi satu bermakna
guru mesti meneka kelas mana terjejas. Kes sebenar 2026-10-16: **15 murid
hantu dalam 1,459 rekod merentasi 13 kelas** — warisan padaman sebelum
`sync-murid.js` wujud. Dibersihkan, disahkan sifar.

**Dua perkara yang MESTI dikekalkan:**
1. `await new Promise(r => setTimeout(r, 0))` antara setiap kelas dan setiap
   kepingan tulis. Tanpanya gelung tidak pernah melepaskan kawalan dan Chrome
   membekukan tab (disahkan: renderer tergantung, CDP timeout 45s).
2. Fasa 1 mengumpul **id rekod sahaja**, bukan dokumen penuh; fasa 2 membaca
   semula 100 pada satu masa. Menyimpan 1,459 dokumen (array 33 murid setiap
   satu) dalam memori sekali gus ialah punca yang sama.

## Halaman utama — untuk guru yang tidak biasa

Tiga langkah: Log masuk (nama guru) → pilih kelas → isi TP. Jangan kembalikan menu di atas, kotak TP
kosong tanpa penjelasan, atau "Sambung" bagi kelas yang belum ada isian. "Kerja lain" = kad bergambar
yang sentiasa kelihatan (pengguna menolak menu lipat). "Untuk pentadbir" disorok daripada peranan `guru`.

**Header bergambar** (permintaan pengguna 2026-12-24): foto guru mengajar, kertas pentaksiran, graf TP (`.hiasan` dalam `index.html`,
gaya `.utama-atas` dalam `pbd.css`). **Rasmi, BUKAN kartun:** versi ilustrasi sekolah dan pokok ditolak pengguna ("bukan pra sekolah").
Foto `img/guru-mengajar.webp` = CC BY 2.0 (Preply.com Images), tulisan papan ditukar kepada "PBD" atas permintaan pengguna; kredit di bawah halaman WAJIB kekal selagi foto itu digunakan.
Graf = taburan sebenar sesi 2026, statik. Header sahaja; bahagian lain halaman tidak diubah.

**Pemilih kelas:** satu subjek → tanda SEMUA kelasnya → Simpan sekali. Tahun tanpa topik tidak ditawarkan
(`tahunAda`, satu dokumen setiap tahun; membaca topik satu tahun penuh ialah ~1,100 dokumen).
**Buang kelas** (pada kad) hanya mengubah `pbd_kelas_saya` pada peranti; `rekod_pbd` tidak disentuh.
**Senarai kelas milik satu sesi** (`mulaSesiKelas`): bila `tahunSemasa` bertukar, senarai lama masuk arkib
peranti dan guru ditanya kelas baharu.

**Daftar kelas pusat, mulai sesi 2027** (`js/daftar-kelas.js`, koleksi `kelas_guru/{sesi}`, satu dokumen):
satu kelas+subjek = SEORANG guru (keputusan pengguna 2026-12-24), melainkan admin menambah peraturan bagi subjek + Tahun + kelas itu.
Tetapan: `admin.html` → GURU → "Pendaftaran kelas" → `config/system_settings.daftar = {awal, had}`,
`had = {"ALAM DAN MANUSIA|SATU|*": 2}` (`*` = semua; peraturan paling khusus menang).
**Daftar awal:** guru mendaftar kelas 2027 semasa sesi masih 2026 (`daftarSesiAwal`, bahagian `#s-depan`); senarai 2026 tidak disentuh.
PBD 2026 dianggap selesai (keputusan pengguna 2026-12-24): semasa daftar awal dibuka, kad 2026 disorok di sebalik pautan "Buka kelas 2026" (`#s-lama`, `bukaLama`),
tiada "Tambah kelas" 2026, dan `#tambah` membuka pendaftaran 2027. Amaran "perlu dibaiki" 2026 tetap keluar.
**Hanya guru yang mendaftar boleh MENGISI, yang lain lihat sahaja** (mulai sesi 2027; 2026 tidak disekat). Setiap laluan yang menulis
`rekod_pbd` atas arahan guru MESTI memanggil `daftarHak`/`daftarSekat` sebelum menulis: `buku.js`, `rekod.js`, `rekod-pbd.js`, `isipantas.js`.
Identiti = e-mel akaun Google yang log masuk, bukan `nama_guru` dalam rekod yang dibuka.
Halaman utama: satu butang Sains dan satu Matematik; kelas "(DLP)" terus mendapat SCEINCE/MATHEMATICS jika topiknya ada. Topik dan rekod TIDAK digabungkan.
Sains/SCEINCE dan Matematik/MATHEMATICS kelas yang sama dikira satu subjek (`DAFTAR_SETARA`).
Simpan ialah transaksi. Kelas yang penuh dimatikan dan menunjukkan nama pemegangnya. Daftar ini punca sebenar:
`pbd_kelas_saya` disamakan dengannya setiap kali halaman utama dibuka. Sesi 2026 TIDAK didaftarkan (senarai
lama pada peranti mungkin salah dan akan menghalang guru sebenar). Pentadbir: `admin.html` → GURU → "Kelas
setiap guru" (`js/kelas-guru.js`) → Lepaskan.
Melepaskan kelas tidak menyentuh `rekod_pbd`; halaman yang sudah terbuka disekat semasa Simpan (hak disemak semula).
Melepaskan kelas guru lain: pentadbir sahaja (rules). Sekatan "hanya guru kelas boleh mengisi TP" dikuatkuasakan oleh skrin, BUKAN rules.

**JANGAN kaitkan PBD dengan MyClass** (projek itu dihentikan; keputusan pengguna 2026-12-24). `agihan.js` dan cadangan kelas dibuang.
Guru memilih sendiri kelas bagi semua subjek. Senarai staf Thumbin (`akaun-guru.js`) ialah perkara lain dan kekal.
**Alam dan Manusia** (Tahun 1 2027) dimasukkan 2026-12-24 daripada Dokumen Kurikulum KP2027: 8 tajuk, 83 SP, ID `AM1-1-1-1`,
subjek `subjek/AM2027`.

## Paparan LALAI `buku.html` = satu topik, SEMUA kemahiran (jadual)

Keputusan pengguna 2026-12-23 selepas mencuba kedua-duanya: jadual semua subtopik lebih mudah daripada satu
kemahiran satu skrin. Suis "Semua kemahiran | Satu kemahiran" di atas; pilihan diingat (`pbd_paparan`; kunci lama
`pbd_papar` diabaikan). Telefon: lalai ialah senarai topik dengan semua kemahirannya (`S.senarai`), tekan satu untuk isi.

## "Satu kemahiran" (`mudahHTML`) — borang berlajur

Bukan paparan lalai (lihat di atas). Lajur sama seperti Cetak rekod, permintaan pengguna 2026-12-24:
**Bil | Nama | TP | Penguasaan | Catatan**. Penguasaan dikira, guru tidak memilihnya.
- Tiada TP dipilih awal. "Kebanyakan murid dapat TP berapa?" dan "Sama seperti <kod>" hanya mengisi murid KOSONG.
- Papan kekunci: nombor TP terus ke murid seterusnya, anak panah naik/turun.
- Catatan = `<textarea>` yang membesar; disimpan ke draf SEMASA menaip (`input`), bukan selepas keluar dari kotak.
- "Guna TP yang sama untuk N kemahiran lain" lalai TIDAK ditanda; hanya kemahiran KOSONG sepenuhnya
  dalam kumpulan yang sama; butang Simpan menunjukkan bilangan sebenar. Catatan tidak disalin.
- `simpanTerus` hanya bergerak ke kemahiran seterusnya jika tiada draf tertinggal.

## Semakan (`semakan.html`) — penyemak 50+ yang baru menggunakan sistem

Permintaan pengguna 2026-12-24; LIVE dan disahkan pengguna pada hari yang sama. Huruf 20px, butang besar, tiada emoji, nama penyemak daripada akaun Google (tidak ditaip).
Tapis Tahun, susun ikut Kelas / Subjek / Guru; setiap kumpulan ada "Semak semua (n)", dan satu lagi di atas ikut penapis Tahun.
- **Semak semua** menanda `DISEMAK` = guru TERKUNCI. Hanya `BELUM_DISEMAK` disentuh; `MENUNGGU_SEMAKAN` dan `PERLU_BAIKI` mesti dibuka satu persatu.
- Rekod "nampak belum siap" (kurang separuh median kelas lain, subjek + Tahun sama) DITINGGALKAN secara lalai; penyemak boleh nyahtanda. Jangan buang pagar ini.
- Setiap tekanan ditanda `semak_kumpulan` (`SP<millis>`) → butang Batalkan (terus selepas siap, dan dalam "Sudah disemak").
- Status dibaca semula dari pelayan sebelum menulis; keputusan penyemak lain tidak ditimpa. Simpanan satu rekod = transaksi.
- ID dokumen baharu tetap (`idSemak`), jadi dua penyemak serentak = satu dokumen. Dokumen lama kekal dengan ID rawaknya.
- Semak semua TIDAK membaca `rekod_pbd` dan tidak menulis `murid_rumusan` / `avg_tp_kelas` (tiada halaman yang membacanya).
- PDF: `document.fonts.load` Amiri MESTI selesai sebelum html2pdf, jika tidak hujung senarai murid terpotong pada kali pertama.

## Skala TP — ikut sesi dan Tahun (`skalaTP`, `skalaRekod` dalam `firebase-config.js`)

Tahun 1 mulai 2027 (KP2027) ada TIGA TP: Tahu, Faham, Buat; menguasai mulai TP3 (keputusan pengguna 2026-12-24,
belum disahkan dengan dokumen KPM). Tahun lain 1–6. **Jangan tulis `[1..6]` atau `tp >= 3` terus dalam halaman.**
- Disimpan dalam `config/system_settings.skalaTP[sesi][TAHUN] = {maks, lulus}`; dibaca bersama `dapatkanTahunSemasa()`,
  jadi tiada bacaan tambahan. Tiada tetapan = lalai di atas. 2028: admin menukar Tahun 2 kepada 3.
- Rekod baharu menyimpan `tp_maks` dan `tp_lulus`; rekod sedia ada dibaca dengan `skalaRekod(r)`.
- Tahun yang sudah ada rekod dalam sesi itu DIKUNCI di skrin admin, dan disemak semula semasa simpan.
- Semua halaman kini membaca skala, termasuk `analisa.js` (`anaSk`, `kptSk`), `semakan.js` (`semSk`), `ringkasan.js` dan `dashboard-pentas.js`.
- **PBD Helper DISEKAT bagi skala selain 6** (`kptSekatSPPB`): amaran "masih dalam pembinaan", tiada pratonton, tiada salinan. Jangan
  buka sehingga borang SPPB baharu Tahun 1 dilihat; SPPB menyimpan terus tanpa undo. Tahun 1 sesi 2026 (6 TP) tidak terjejas.

### Label TP mesti ikut KPM (permintaan pengguna 2026-12-24)

- Sumber: Panduan Pelaksanaan PBD Edisi ke-2 (2019), Jadual 3.1 dan "tahap minimum ialah TP3"; Dokumen Kurikulum Matematik Tahun 1 KP2027,
  Jadual 8 dan 9. Ayat rasmi disimpan dalam `TP_TAFSIR`; `ertiTP(sk)` memaparkannya. Jangan ubah perkataannya.
- KPM menamakan TP hanya dalam KP2027 (Tahu, Faham, Buat, Amal). Nama pendek skala 6 (Sistematik, Tekal, Kreatif) ialah kata kunci
  daripada Jadual 3.1, bukan nama rasmi. "Beradab/Terpuji/Mithali" dan "Cemerlang/Baik/Sederhana/Lemah/Kritikal" sudah dibuang; jangan kembalikan.
  Pengecualian: pilihan Ulasan Guru dan Usaha Murid dalam SPPB memang dieja begitu.
- Status = purata dibundarkan → TP → `lulus` (`statusTP`). Satu peraturan sahaja; dahulu Keputusan Kelas mengira menguasai mulai 4.00.
- Panduan 3.4: TP Keseluruhan ditentukan pertimbangan profesional guru. Purata sistem ialah cadangan.
- Belum disahkan KPM: ambang menguasai bagi skala 3 TP (kini TP3).

## Buku Rekod — pagar yang mesti dikekalkan

- Dokumen SAMA bentuk dengan `rekod.js`; TP 0 = belum dinilai. Tiada TP dipilih awal.
- Jadual penuh, komputer: lajur kemahiran yang dipilih dibuka lebar dengan butang 1–6 di sebelah setiap murid.
  Jangan pindahkan butang TP ke bawah skrin semula (guru mengadu tetikus ulang-alik). Lajur yang
  dibuka MESTI kekal di tempat yang sama bila kemahiran bertukar (`lukisDiSini`).
- Seret tetikus ke bawah = murid kosong yang dilalui mendapat TP sama. Sentuhan jari tidak dikira.
- Isi seluruh kelas / seluruh murid hanya mengisi sel yang KOSONG.
- Simpan = transaksi yang menggabungkan perubahan ikut No. KP. Catatan, aktiviti dan
  nama guru sedia ada kekal. Jangan tukar kepada `set` seluruh dokumen.
- Rekod baharu guna ID tetap `B<sesi><P1|P2><cincang>`, jadi tekan dua kali = satu rekod.
- Status DISEMAK dibaca semula sebelum setiap simpan (juga dalam `rekod.js` dan `isipantas.js`).
- Draf dalam `localStorage` (`pbd_draf_*`) sehingga berjaya disimpan.
- `penguasaan` DIKIRA daripada TP dan skala — `penguasaanTP(tp, lulus)`.
- Halaman utama TIDAK membaca `rekod_pbd` setiap kali dibuka; kemajuan ditulis oleh
  `buku.js` ke `pbd_maju`.

`firebase-config.js` menyimpan fungsi kongsi: `dapatkanTahunSemasa`, `tempohTarikh`,
`tarikhLalai`, `pbdSenaraiKelas`, `tempahIdRekod` (transaksi), `statusSemakan`, `esc`.
Nov–Dis bukan P1 atau P2: rekod bertarikh itu tidak dikira di mana-mana.

---

## Sukatan ikut sesi — KP2027 (`SUKATAN_BAHARU`, `sukatanSesi` dalam `firebase-config.js`)

Tahun 1 mulai sesi 2027 memakai Kurikulum Persekolahan 2027. Topiknya ada `sesi_mula: 2027`; topik tanpa medan itu ialah
sukatan lama dan TIDAK dipadam. Sesi 2026 melihat yang lama sahaja, 2027 yang baharu sahaja.
- **Baca topik melalui `pbdTopik(subjek, tahun, sesi)`**, bukan terus daripada koleksi; jika tidak, dua sukatan bercampur.
- Subjek yang belum ada topik KP2027 tidak ditawarkan bagi Tahun 1 sesi 2027 (sengaja, supaya topik lama tidak tersalah guna).
  Kecuali `TUNGGU_TOPIK` (BI, Pendidikan Islam, Moral): kelasnya boleh didaftarkan, Buku Rekod memberitahu topiknya belum ada.
- Sumber: Dokumen Kurikulum KPM sahaja, jangan reka atau terjemah. Siap: Matematik 30, Bahasa Melayu 26, Pendidikan Jasmani 167,
  Alam dan Manusia 83 kemahiran. **Belum ada: Bahasa Inggeris, Pendidikan Islam, Moral** (perlu PDF daripada pengguna).
- Pendidikan Jasmani ialah subjek berasingan daripada PJK. Kod P/K/A = psikomotor, kognitif, afektif.
- Masukkan: `node kurikulum/masuk.mjs <fail.json>` (semak), kemudian `--tulis`. Deploy kod DAHULU, baru masukkan. Selamat diulang;
  ayat yang sudah diubah guru tidak ditimpa. 2028: fail Tahun 2, kemudian `DUA: 2028`.
- Medan: `kumpulan` (tajuk kecil dalam Buku Rekod), `teks_asal` (ayat KPM), `diubah_oleh`, `nama_dahulu`.

**Guru boleh mengedit topik.** Rekod dipadankan ikut NAMA kemahiran (`sub_topik`), jadi `daftar-topik.js` menukar nama dalam rekod
sedia ada bersama-sama topik (sesi dalam sukatan itu sahaja). TP tidak disentuh. `nama_dahulu` membolehkan Buku Rekod memadankan draf
dan rekod yang masih memakai nama lama; jangan buang. Kemahiran rasmi hanya boleh disorok, bukan dibuang. Kemahiran yang ada rekod juga.

---

# KESELAMATAN — log masuk Google WAJIB (aktif sejak 2026-12-24)

`KESELAMATAN_AKTIF = true` dan `firestore.rules` terkunci: hanya akaun Google yang `aktif` dalam `pengguna/{e-mel}` (`nama`, `peranan`, `status`,
`dikemas`) dengan peranan `guru` | `penyemak` | `admin` boleh membaca atau menulis. `tiada` = ditolak. **Jangan buka semula rules** (No. KP murid, PDPA).

**Thumbin (`thumbin-9a08d`, kod `~/Desktop/SKGS-PWA`) ialah punca tunggal senarai staf.**
Rules tidak boleh membaca projek lain, jadi admin menyalinnya: `admin.html` → GURU →
"Semak senarai Thumbin" (`js/akaun-guru.js`). Untuk senarai staf, baca koleksi `profil` sahaja, BUKAN `users`
(IC, PIN, peranti). Jangan tulis apa-apa ke Thumbin. Kedua-dua projek Spark: tiada Cloud Functions.

Status 2026-12-24: 85 akaun aktif (82 guru, 2 penyemak, 1 super admin); log masuk super admin berfungsi selepas dikunci. Log masuk sebagai GURU
sebenar belum disahkan. Staf baharu: tekan "Semak senarai Thumbin" semula, pilih peranan, Simpan.

**Super admin = peranan `admin`.** `admin.html` dibuka dengan akaun Google super admin, tanpa kata laluan
(`mulaAdmin`). Kata laluan lama sudah dipadam daripada `config/system_settings`. Tambah/buang super admin: GURU → Super admin (`agTambahSuper`,
`agBuangSuper`), disimpan terus. Tiada siapa boleh membuang diri sendiri, jadi sentiasa tinggal sekurang-kurangnya seorang.
E-mel super admin tidak perlu ada dalam Thumbin; "Semak senarai Thumbin" tidak menutupnya. Reset data meminta
perkataan PADAM + pengesahan Google. Jangan tulis e-mel sebenar dalam repo (PUBLIC).

**Pustaka cdnjs ada `integrity` (SRI)** dalam `analisa.html`, `rekod-pbd.html`, `rekod.html`, `semakan.html`. Tukar versi pustaka = MESTI tukar
nilai `integrity` sekali (`api.cdnjs.com/libraries/<nama>/<versi>?fields=sri`), jika tidak pelayar menolaknya dan PDF/carta berhenti berfungsi.

Sebelum mengubah `firestore.rules`: uji dalam emulator tempatan (`firebase emulators:exec --project demo-pbd`, Java di
`/opt/homebrew/opt/openjdk@21`), kemudian `firebase deploy --only firestore:rules`. Selepas deploy, bacaan tanpa log masuk mesti 403.
Nama guru datang daripada akaun dan dikunci dalam `rekod.js` dan Isi Pantas.
Selepas aktif, `jana-data.mjs` dengan `PBD_EMEL`/`PBD_KOD` TIDAK lagi berfungsi (Google sahaja);
guna "Kira semula sesi semasa".
Mockup: `node mockup/bina-login.mjs` (kod sebenar + Google/Thumbin tiruan).

## Jimat bacaan Firestore (had percuma 50,000 sehari)

- `config/pilihan` = `{kelas: {SATU: [...]}, versi, dikemas}`. Dropdown kelas = `pbdSenaraiKelas()` (1 bacaan, dahulu ~1,100).
  **Yang menulis `murid` MESTI memanggil `pbdKemasKelas([[tahun, kelas], ...])`; yang menulis topik atau subjek
  MESTI memanggil `pbdKemasVersi()`.** Kini: `murid.js`, `admin.js`, `daftar-topik.js`. Mengubah murid terus
  dalam Console tidak dikesan: padam medan `kelas` dalam `config/pilihan` dan ia dibina semula sendiri.
- `pbdTopik`, `pbdSubjek`, `pbdTahunAda` disimpan pada peranti (`pbd_simpan_*`) sehingga `versi` bertukar.
- `rkTunda` (simpanan guru) mengira ringkasan 90 saat selepas simpanan terakhir atau bila beralih tab; giliran
  dalam `pbd_rk_tunggu` disambung oleh halaman seterusnya. `rkKemas` = terus (tulisan pukal).
- `semakan.js` membaca `ringkasan_pbd` (medan `tempoh`), bukan 16,000 rekod. Sesi 2026 hanya selepas "Kira semula
  sesi semasa" ditekan (`config/ringkasan_2026.versi` ≥ 2); 2027 sentiasa. Sebelum itu ia masih membaca semua rekod.
- `ringkasan_pbd.tempoh.*.guru` mengandungi nama guru untuk Semakan. Jangan paparkannya pada dashboard.
- `analisa.js`: rekod kelas disimpan 5 minit dalam halaman (`anaAmbil`); tulis pukal mesti memanggil `anaLupa()`.
  **Keputusan Kelas (SPPB) sentiasa membaca baharu. Jangan simpan.**
- Halaman utama membaca semakan ikut kelas guru sahaja; jangan baca satu sesi (~1,000 dokumen kelak).

## Pantang Firestore

- Jangan compound query tanpa index
- `.select()` TIDAK disokong oleh compat SDK v9
- Guna `Promise.all` untuk query serentak
- Jangan baca keseluruhan koleksi `rekod_pbd` (5,000+ dokumen dengan array 33 murid
  setiap satu — pelayar tergantung). Sentiasa tapis ikut kelas.

---

# PBD HELPER — bookmarklet ke SPPB

Memindahkan Tahap Penguasaan, Usaha Murid dan Ulasan Guru dari Sistem PBD ke
borang KPM di `moeissppb.moe.gov.my/keputusan/pbd/pbd`.

**Status: berfungsi 32/32 pada ketiga-tiga medan.**

Dua bahagian, berasingan kerana halaman di `hipersispbd.web.app` tidak boleh
menskrip halaman di `moe.gov.my`:

| Bahagian | Lokasi |
|---|---|
| Salin | `analisa.js` → `kptBukaPratontonSPPB`, `kptSalinSPPB` |
| Tampal | `helper-pbd/tampal-pbd.js` → bookmarklet |

Selepas mengedit sumber: `node helper-pbd/bina-panduan.js` (membina bookmarklet
DAN menjana semula halaman panduan).

## AMARAN — TIADA UNDO

SPPB menyimpan setiap nilai ke pangkalan data sebaik ia diisi, TANPA menunggu
butang Simpan. Disahkan: 32 TP kekal selepas muat semula dalam tab baharu,
sedangkan Simpan tidak pernah ditekan.

Dialog pengesahan SEBELUM mengisi ialah satu-satunya pagar keselamatan.
Jangan buang atau lemahkannya.

## Pagar keselamatan (jangan longgarkan)

- Padanan ikut **No. KP** — bukan nama, bukan susunan baris
- Satu No. KP tidak padan → BERHENTI, tiada apa diisi
- Subjek atau kelas tidak sepadan → BERHENTI (murid yang sama muncul dalam
  setiap subjek, jadi padanan No. KP sahaja membenarkan TP SAINS ditulis ke
  skrin PJK)
- Modal Ulasan disahkan terhadap No. KP sebelum ditulis
- Tidak pernah menyentuh Simpan/Hantar borang utama, Intervensi, atau Status

## Pelajaran Wave UI (SPPB guna Vue 3 + Wave UI)

Setiap satu di bawah menyebabkan kegagalan senyap dan mengambil masa untuk
dikesan. Jangan ulang.

**1. `offsetParent` tidak boleh dipercayai untuk overlay**
Modal ialah `position: fixed`, jadi `offsetParent` SENTIASA `null`. Menguji
`offsetParent !== null` menolak modal yang terbuka sepenuhnya.

**2. `opacity` tidak boleh dipercayai apabila tab di latar belakang**
Animasi masuk Vue (`fade-enter-from`) bergantung kepada `requestAnimationFrame`,
yang DIJEDA bila tab tidak aktif — modal kekal `opacity: 0` selama-lamanya
walaupun berfungsi penuh. Uji `display` + `visibility` sahaja.

**3. Ikon Ulasan ialah suis TOGOL**
Satu klik buka, klik lagi tutup. Menghantar klik kepada ikon + induk + `<td>` +
PointerEvent = bilangan genap = modal tertutup semula. **Satu klik sahaja.**
Pastikan modal sebelumnya tertutup sebelum membuka yang baharu, jika tidak
klik seterusnya menutupnya dan menghasilkan corak gagal berselang.

**4. Radio tersembunyi — klik `<label>`, bukan input**
Menetapkan `.checked = true` tidak dikesan Vue. ID radio (`w-radio--413`)
dijana semula setiap muat semula — padan ikut TEKS label, bukan ID.

**5. Item dropdown perlukan urutan event penuh**
`li.click()` tidak mendaftar. Klik `.w-list__item-label` (anak dalam) dengan
`mousedown` → `mouseup` → `click`.

**6. Menu dropdown melayang di luar baris**
Dipindahkan ke `div.w-app`; hanya SATU wujud pada satu masa. Sahkan pemilikan
melalui kelas `w-select--open` pada komponen, jika tidak nilai mendarat pada
murid yang salah. Tutup dengan mengklik semula dropdown itu — `body.click()`
membuang menu tetapi mengekalkan `--open`, merosakkan setiap dropdown selepasnya.

**7. Penanda "ulasan tersimpan" ialah `backgroundColor`, bukan `color`**
Ikon bertukar `rgb(60,179,113)` pada latar; warna teks kekal hitam.

**8. Ikon folder dirender LEWAT**
Hanya muncul selepas kategori dipilih. Tunggu kemunculannya.

**9. Rujukan DOM menjadi basi**
Menyimpan modal Ulasan menyebabkan Vue merender semula baris itu. Cari semula
baris ikut No. KP sebelum setiap tindakan (`cariBaris`).

## Flow Ulasan Guru (8 langkah)

```
ikon ✏️ → modal
radio kategori (CEMERLANG / SEDERHANA / LEMAH)
ikon folder-open → kotak "Sila Pilih"
butang "Pilih" → satu daripada 10 ayat (dipilih rawak)
Simpan (dalam modal)
sahkan latar ikon bertukar hijau
```

## Pemetaan TP (keputusan pengguna)

| TP | Ulasan Guru | Usaha Murid |
|---|---|---|
| 3–6 | CEMERLANG | SANGAT TINGGI |
| 1–2 | SEDERHANA | TINGGI |

Boleh diubah guru dalam pratonton. Nilai yang diubah guru tidak ditimpa apabila
TP ditukar.

## Membina bookmarklet — jangan gabungkan baris

Komen dalam-baris (`return true;  // nota`) akan menelan kod pada baris
berikutnya, dan regex yang mengandungi `//` tersalah anggap sebagai komen.
Buang komen blok sahaja, kekalkan `\n`. `bina-panduan.js` menjalankan
`new Function(src)` sebagai semakan sebelum membungkus.

---

# ISI PANTAS PBD

`public/js/isipantas.js` — **ikon ⚡ sahaja** di bawah kiri `analisa.html`.

Butang sengaja TANPA teks dan TANPA tooltip (opacity .28, terang bila hover).
Alat ini menulis dan boleh menimpa TP secara pukal, jadi ia tidak diiklankan
kepada guru biasa. Jangan tambah label kembali. Ini pagar "elak tersalah
tekan", BUKAN keselamatan — Firestore rules terbuka, sesiapa yang tahu boleh
panggil `ipBuka()` dari Console. "Buang janaan" kekal berlabel.

Menjana rekod bagi topik yang BELUM ada rekod, dan boleh juga **menulis semula
TP** rekod yang sudah ada. Guru menetapkan satu TP setiap murid; sistem
mencipta rekod untuk setiap topik kosong dalam tempoh dipilih.

Satu subjek satu darjah boleh ada 40+ subtopik: 40 topik × 33 murid = 1,320
kemasukan manual, menjadi 33 klik.

- Jenis: Penilaian 1, Penilaian 2, atau **Kedua-dua penilaian** (`ipKonteks.penilaian` = array). Setiap unit
  ialah penilaian × kemahiran (`ipKunci(pen, topik, sub)`), jadi kedua-dua = dua rekod bagi setiap kemahiran, TP sama.
  Menggantikan "Semua Tempoh" (2026-12-23), yang mencipta SATU rekod setahun lalu kelihatan tidak lengkap dalam Buku
  Rekod. Penilaian yang belum bermula atau DISEMAK ditinggalkan dengan mesej; yang satu lagi tetap diisi.
- Pratonton memaparkan setiap topik; guru boleh buang mana-mana
- Setiap rekod ditanda `dijana_auto` + `dijana_kumpulan` → ikon 🗑️ "Buang janaan"

## Nama guru

Medan **Nama Guru wajib** dalam borang Jana (diingat pada peranti). Sebelum 2026-12-23
kod membaca `#inputNamaGuru` yang tidak wujud di `analisa.html`: 6,395 rekod tersimpan
tanpa nama. 🗑️ Urus Janaan → "Isi nama guru" membaiki rekod lama; hanya nama KOSONG
diisi, TP tidak disentuh. Tulis semula juga hanya mengisi nama yang kosong.

## Duplikat — dua pagar dalam `ipSimpan`

Berlaku sebenar DUA kali: PSV TIGA HIGEN (beza 9 saat) dan PJK SATU PIXEL
(7 saat) — guru menekan "Simpan" dua kali semasa janaan berjalan, menghasilkan
dua set rekod penuh dengan `dijana_kumpulan` berbeza. Purata TP murid dikira
dua kali, dan angka itu masuk ke SPPB.

**Pagar 1 — kunci klik berganda.** `ipSedangSimpan` menolak panggilan kedua;
butang dimatikan (`disabled`, opacity .5, teks "Menyimpan…"). Dibuka semula
dalam `finally`, jika tidak satu ralat mengunci butang selamanya.

**Pagar 2 — semak semula sebelum menulis.** `ipTopikKosong` ialah snapshot
ketika "Jana" ditekan. Sebelum menulis, `ipSimpan` membaca semula Firestore
dan menapis topik yang sudah ada rekod dalam tempoh itu (`pilihSah`). Ini
menangkap duplikat walaupun pagar 1 gagal — termasuk dari tab lain atau guru
lain. Semua penulisan mesti guna `pilihSah`, BUKAN `pilih`.

Diuji pada data sebenar: 3 topik P2 yang sudah ada rekod → sifar dicipta.

## Buang janaan — senarai kumpulan

Ikon 🗑️ sebelah ⚡ (juga tanpa teks). Rekod dikumpulkan ikut `dijana_kumpulan`
(`IP<millis>`) — satu kumpulan = satu kali tekan "Jana". Masa dibaca terus dari
ID, tiada bacaan tambahan. Guru menanda kumpulan; terbaharu di atas.

Kumpulan ditanda **⚠️ berganda** hanya jika kemahiran yang SAMA dalam penilaian yang SAMA dijana dua kali.
Dua janaan yang tidak bertindih (P1, kemudian P2) adalah sah dan tidak ditanda.

Dahulu ia `prompt()` meminta nama subjek, dan medan kosong bermakna "padam
janaan SEMUA subjek semua kelas". Jangan kembali ke corak itu: salah eja
senyap, dan satu Enter memusnahkan janaan yang sah.
- Tarikh diagih merentasi tempoh, melangkau hujung minggu (Terengganu: Jumaat–
  Sabtu) dan cuti; tidak pernah melepasi hari ini
- Cadangan TP diambil daripada purata rekod sedia ada murid

## Tulis semula TP (rewrite)

Pratonton ada DUA bahagian: **➕ TOPIK BAHARU** (ditanda default) dan
**♻️ TULIS SEMULA** (TIDAK ditanda — guru mesti menandanya sendiri).

Setiap baris "tulis semula" menunjukkan tarikh rekod dan label sumber:
`auto` (`dijana_auto === true`) atau **`manual`** (guru isi di `rekod.html`).
Menanda rekod manual mencetuskan **dialog pengesahan kedua**.

Tulis semula menukar `tp` + `penguasaan` + ketiga-tiga `jumlah_*` SAHAJA.
Dikekalkan: tarikh, nama guru sedia ada, aktiviti kelas, **catatan setiap murid**.
Ditanda `ditulis_semula: true` + `ditulis_semula_pada` sebagai jejak audit.

### Pagar keselamatan (jangan longgarkan)

- **TIADA UNDO** — TP lama hilang terus. Default tidak ditanda ialah pagar utama.
- Padanan ikut **No. KP**, bukan susunan baris — array `murid` rekod lama boleh
  tersusun lain. Murid dalam rekod lama tetapi TIADA dalam senarai aktif (cth
  murid pindah) **tidak disentuh**; TP asal mereka kekal.
- Satu topik boleh ada beberapa rekod dalam tempoh sama (dinilai dua kali).
  Hanya rekod bertarikh **TERKINI** ditulis semula — menimpa kesemuanya
  memadam sejarah penilaian.
- Rekod dibaca dahulu (`Promise.all`) sebelum `batch.update`, bukan ditimpa
  dengan `set` — itulah yang mengekalkan catatan guru.
- Tulis semula TIDAK menetapkan `dijana_auto`, jadi butang "Buang janaan"
  (tapis `dijana_auto == true`) tidak akan membuang rekod manual yang ditulis
  semula.

---

# Purata TP — tafsiran yang betul

`kptPurataMurid` dalam `analisa.js`: **hanya topik yang murid BENAR-BENAR
dinilai dikira.** `tpArr[i] === 0` bermaksud tiada rekod, bukan TP 0.

Mengira 0 dalam pembahagi menurunkan purata sehingga satu tahap penuh
(cth 4,5,4 daripada 5 topik: 13/5 = 2.60 → TP3, sepatutnya 13/3 = 4.33 → TP4).
Angka ini ditampal ke rekod rasmi KPM — mesti tepat.

Pembundaran: `Math.round` standard (4.50 → TP5), dihadkan 1–6.

## Dua taburan berbeza dalam Prestasi Kelas — jangan campur

Tab 🏫 Prestasi Kelas (`klsLoadData`) memaparkan DUA carta yang kelihatan
serupa tetapi mengira perkara berbeza. Jangan gabungkan atau buang salah satu.

| Bahagian | Dikira | Jumlah tipikal |
|---|---|---|
| 👥 **BILANGAN MURID MENGIKUT TP** | satu murid = satu kiraan, ikut purata TP merentasi semua topik | 33 (= bilangan murid) |
| 📊 **TABURAN TP IKUT KEMASUKAN TOPIK** (`totalTP`) | satu murid dikira sekali bagi SETIAP topik | 1,320 (33 × 40 topik) |

`totalTP` dahulu berlabel "TABURAN TP KELAS" sahaja — guru membaca 1,320 itu
sebagai bilangan orang. Label dan nota penjelasan di bawah setiap carta ialah
pagar terhadap salah tafsir itu; jangan buang.

Taburan murid dikumpul dalam `muridTP` (kunci **No. KP**, bukan nama — nama
boleh berulang) dan hanya `tp > 0` ditolak masuk, jadi ia menggunakan logik
`kptPurataMurid` yang sama seperti angka yang ditampal ke SPPB. Kedua-dua
angka mesti sepadan; jika tidak, guru melihat TP berbeza di Prestasi Kelas
dan di Keputusan Kelas.

Taburan murid juga masuk ke `klsExportPDF`.

---

# Cache Firebase Hosting

`firebase.json` menetapkan `no-cache` untuk `**/*.html` dan `**/*.@(js|css)`.
Lalai Firebase ialah `max-age=3600` — setiap deploy mengambil masa sejam untuk
sampai kepada guru, dan pembaikan kelihatan tidak berkesan sedangkan ia sudah
live. Sahkan dengan `curl -sI` sebelum menganggap kod yang salah.

---

# DASHBOARD PELAPORAN PBD

**LAMA, tidak lagi dipaparkan:** alamatnya dialihkan ke `dashboard-baru.html`. Bahagian ini kekal sebagai rujukan metrik dan penjana data 2026.

`public/dashboard.html` — https://hipersispbd.web.app/dashboard.html. Untuk dibentang
kepada pihak atasan (GB/PK, PPD/JPN). Tidak dipautkan dari `index.html`.

**Data STATIK, bukan langsung.** Halaman membaca `js/dashboard-data.js` sahaja —
tiada panggilan Firestore. Angka hanya berubah selepas dijana semula:

```bash
node dashboard/jana-data.mjs 2026      # ~2 minit, BACA SAHAJA (REST)
firebase deploy --only hosting
```

Sebab statik: membaca 15,000+ rekod di pelayar membekukan tab (lihat Pantang
Firestore). Penjana menapis `tahun_rekod`, jadi tahun lain tidak bercampur.

**Fail data mesti AGREGAT SAHAJA** — tiada `noKp`, `namaMurid`, `nama_guru`.
Repo GitHub ialah PUBLIC dan halaman tiada log masuk. Semak sebelum commit:
`grep -iE '"(noKp|namaMurid|nama_guru)"' public/js/dashboard-data.js` mesti kosong.

## Struktur (keputusan pengguna)

Hero → Dapatan Utama → 01 Kad Skor Subjek (tapis Tahap 1/2, Tahun 1–6) → 02 Peta
Subjek×Tahun → 03 Analisis Subjek (pilih subjek) → 04 Keseragaman Penarafan (%TP6)
→ 05 Murid Berisiko → Cadangan Tindakan. Penapis **Sesi** di bar atas (lalai 2026).

**DIBUANG atas permintaan pengguna — jangan tambah semula:** Jurang Antara Kelas,
Pergerakan TP Pertengahan→Akhir, Trend Penguasaan bulanan, dan keseluruhan bahagian
Kualiti Data (liputan, rekod seragam, semakan pentadbir, **Janaan Isi Pantas** —
Isi Pantas sengaja disorok, lihat di atas).

## Metrik — kenapa "% cemerlang", bukan "% menguasai"

Data sebenar 2026: 99.6% murid menguasai (TP3+) dan hampir setiap subjek 96–100%.
"% menguasai" tidak membezakan apa-apa, jadi ukuran utama ialah **% cemerlang
(TP5–6)** dan **purata TP**. TP murid dalam satu subjek = logik `kptPurataMurid`.

- **Taburan murid** (`muridHist`, `tahunMurid`): satu murid satu kiraan — Kad Skor.
- **Taburan penilaian** (`hist`, `tahun`): murid × topik — Peta, %TP6, purata.
  Sama seperti dua taburan di Prestasi Kelas; jangan campur.
- Murid berisiko = purata TP1–2 dalam ≥2 subjek teras (BM, BI, MT/MATH, SN/SCI).
- Ayat "terendah" dalam Kad Skor mengabaikan subjek < 20 murid (PM Tahun 1 = 2 murid).
- `SCEINCE` ialah ejaan SEBENAR nama subjek dalam DB; dipaparkan sebagai SCI.

---

# Dashboard pembentangan + analisis automatik

`dashboard-baru.html`: setiap murid satu titik; babak skrin penuh; penapis sesi 2026/2027+.
Semua tajuk DIKIRA daripada data — jangan tulis angka terus.

**Satu dashboard, dua skala TP** (Tahun 1 mulai 2027 = 3 TP). Semua murid dipaparkan, tetapi TP dua skala TIDAK PERNAH
dijumlahkan, dipuratakan atau ditukar ganti (TP3 daripada 3 bukan TP6):
- **% menguasai** = semua murid, setiap Tahun ikut ambangnya (`kuasaT`). Ini angka utama bagi SETIAP sesi, supaya 2026 dan 2027 boleh dibandingkan.
- **TP5–6 dan purata TP** = Tahun berskala 6 sahaja (`enam`), dan dilabel begitu. Tahun 1 berwarna kuning dengan kunci sendiri.
- Banding tahun lepas (TP5–6) hanya bagi Tahun yang berskala 6 dalam KEDUA-DUA sesi (`SAMA`).
- `rkGabung` memulangkan `skala[tahun]`; jangan guna `keseluruhan`, `muridHist` atau `hist` terus bagi sesi bercampur.

- **2026** dibaca daripada `dashboard-data.js` (statik) sehingga `config/ringkasan_2026` wujud.
- **2027 dan seterusnya** dibaca daripada koleksi `ringkasan_pbd`: satu dokumen bagi setiap
  sesi+kelas+subjek (~500), dikira semula oleh `rkKemas()` selepas setiap simpan/padam.
- **Setiap tempat yang menulis `rekod_pbd` MESTI memanggil `rkKemas` atau `rkTunda`.** Kini: `buku.js`,
  `rekod.js`, `rekod-pbd.js`, `isipantas.js`, `sync-murid.js`, `admin.js` (reset).
- Dashboard menyimpan agregat pada peranti (`pbd_dash_*`): 15 minit sesi semasa, 7 hari sesi lepas.
- Tetapan sistem → "Kira semula sesi semasa" membina semula semuanya (~16,000 bacaan).
- `ringkasan_pbd` perlukan peraturan Firestore (sudah ada);
  tanpa deploy rules, ringkasan gagal senyap dan dashboard 2027 kekal kosong.
- Perbandingan tahun lepas hanya muncul bila ≥80% bilangan murid tahun lepas sudah dinilai;
  jika tidak, minggu pertama menunjukkan "turun 72 mata".
- Kunci murid dalam ringkasan ialah cincangan No. KP, bukan penyulitan. Dashboard tidak
  memaparkan nama, No. KP atau nama guru.

---

# Berbilang tahun — seni bina (DRAF, belum disahkan pengguna)

Prinsip: **rekod tidak dipadam; setiap rekod ditanda `tahun_rekod`;
`config.tahunSemasa` ialah suis.** Tahun baharu = admin tukar `tahunSemasa`,
skrin guru kosong, rekod lama kekal dan boleh dilihat di Dashboard.

Status 2026-11-25: semua 15,785 `rekod_pbd` dan 4 `semakan_penilaian` sudah
`tahun_rekod: "2026"` (string). Rekod, Rekod PBD, Semakan sudah menapis ikut tahun.

**Dibaiki 2026-12-23:** `analisa.js` (penapis Sesi; semua query melalui `anaRekod()`),
`sync-murid.js`, `isipantas.js` dan Bersih Murid Hantu kini menapis `tahun_rekod`;
Isi Pantas guna `config.tahunSemasa`.

**Masih belum dibuat:**
- `IP_CUTI` dalam `isipantas.js` hanya ada cuti 2026.
- `admin.js` "Reset" (`resetRekodByFilter`) **MEMADAM** rekod ikut tahun —
  bukan cara memulakan tahun baharu.
- Menambah `tahun_rekod` pada query sedia ada yang ada `orderBy` perlukan index
  komposit baharu (`firestore.indexes.json`).

**Jawapan pengguna 2026-11-25: nama kelas BERUBAH semasa naik Tahun** (cth Ali
2026 4 INTEL → 2027 5 PENTIUM). Jadi naik tahun mesti ikut senarai kelas baharu
(import), bukan auto Tahun+1 dengan kelas sama.

- Dokumen `murid` ber-ID No. KP — murid sama = kemas kini `tahun`+`kelas`, bukan doc baharu.
- **Naik tahun = Import senarai kelas (CSV)** di `admin.html` (`csvBinaPelan` → pratonton → `importCSV`).
  No. KP sedia ada → tahun/kelas dikemas kini; nama, agama, jantina asal kekal. `rekod_pbd` TIDAK disentuh.
  Nama sama tetapi No. KP lain → amaran merah (sejarah murid akan terputus). Murid tiada dalam fail tidak
  dipadam; hanya jadi `status: TAMAT` jika admin menanda kotaknya (lalai TIDAK ditanda). Senarai lama
  dimuat turun automatik sebelum menulis dan boleh diimport semula untuk memulihkan.

**Guru isi rekod 2026 selepas `tahunSemasa` = 2027:**
- Edit TP rekod 2026 sedia ada → BOLEH (`rekod-pbd.js` ada dropdown tahun; guna
  salinan `murid` dalam rekod, tidak terjejas murid pindah kelas).
- Rekod 2026 BAHARU → TIDAK (`rekod.js` tulis `tahunSemasa`, senarai murid dari
  koleksi `murid` semasa). Isi Pantas juga tidak.
- Analisa / salin SPPB → pilih Sesi di atas halaman; sesi tidak lagi bercampur.
- Urutan selamat: siapkan PBD 2026 + SPPB DAHULU, baru naik tahun.

Dijawab 2026-12-23: senarai 2027 akan DIBERI pengguna. **Tiada sasaran % cemerlang — jangan buat.**
Dijawab 2026-12-24: anggap PBD dan SPPB 2026 semua sudah selesai.
