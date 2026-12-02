# ClipDock — Product Requirements Document

> Implementation baseline — 21 November 2026. Development is authorized. Latest FigCraft supersedes earlier visual directions. English UI; QR removed (F08 retired); no welcome page, image logo, rounded bold type, yellow/cyan colors, black outlines, solid shadows. See DESIGN.md.
>
> Production storage: Supabase PostgreSQL. Local development/testing: explicitly selected CLIP_STORAGE=pglite uses embedded PostgreSQL with the same migration/RPCs. Never an automatic fallback, forbidden in production. No mocks/browser-local content persistence. Node 24 LTS target; workstation Node 26. Supabase project and trusted hosting IP contract remain required before public release.

Status: implementasi lokal tersedia; verifikasi produksi Supabase masih menunggu konfigurasi.  
Versi: 2.0 · Tanggal: 21 November 2026  
Lingkup pekerjaan saat ini: implementasi berdasarkan dokumentasi dan FigCraft terbaru, sesuai instruksi pengguna.

Penyempurnaan navigasi: header hanya menampilkan logo dan pemilih tema. Panduan lengkap How it works dan FAQ berada di bawah workspace Send maupun Receive dalam satu halaman yang dapat digulir. Halaman awal tetap terpisah; tautan panduannya menuju `/send#how-it-works`. Rute panduan lama mengalihkan ke bagian tersebut.

## 1. Ringkasan produk

### Penambahan yang disetujui: pembatalan dan countdown

- Receipt menampilkan countdown dari `expiresAt` server, dihitung ulang setiap detik dan saat tab kembali aktif. Ini perkiraan waktu browser, bukan bukti konten belum diambil. Saat habis, tampilkan Expired dan nonaktifkan copy/share/delete.
- Delete clipboard membutuhkan konfirmasi dan token penghapusan terpisah; access code penerima tidak memberi hak penghapusan. Salinan penerima dan backup tidak bisa ditarik kembali melalui fitur ini.
- Token acak diberikan hanya dalam respons create, disimpan hanya di memori halaman, tidak dalam link atau browser storage. Reload/keluar menghilangkan kontrol penghapusan tersebut. Database menyimpan hash token.
- Konfirmasi sukses hanya setelah server memastikan penghapusan. Jika konten tidak tersedia, tampilkan status netral (mungkin diambil, kedaluwarsa, atau sudah dihapus). Tidak ada retry otomatis.

ClipDock adalah aplikasi web untuk memindahkan teks, URL, dan code snippet antarperangkat menggunakan kode atau tautan tanpa akun. Pengguna membuka browser di perangkat A, mengirim konten, lalu mengambilnya dari perangkat B. Setiap kiriman memiliki waktu kedaluwarsa dan dapat dibatasi menjadi sekali ambil.

Produk berfokus pada satu pekerjaan: memindahkan isi clipboard secara cepat dengan status dan batas privasi yang mudah dipahami. Tidak ada dashboard akun, feed publik, atau riwayat konten permanen.

Dokumen terkait:

- [DESIGN.md](DESIGN.md): interaksi dan tampilan.
- [TECH_STACK.md](TECH_STACK.md): pemilihan teknologi dan dependency.
- [ARCHITECTURE.md](ARCHITECTURE.md): kontrak teknis, data, API, keamanan.
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md): urutan pekerjaan dan verifikasi.

## 2. Analisis referensi Clipboardify

Sumber: [Clipboardify](https://clipboardify.com/), ditinjau 20 November 2026 melalui halaman publik dan petunjuk pengguna. Analisis ini tidak mencakup source code, infrastruktur internal, audit keamanan, atau pengujian transaksi lintas perangkat referensi.

Alur yang dijelaskan referensi:

1. Buka halaman pada perangkat pertama.
2. Gunakan kode otomatis atau masukkan kode sendiri.
3. Isi teks, termasuk melalui tombol Paste.
4. Tekan Save dan bagikan kode.
5. Pada perangkat kedua, masukkan kode untuk mengambil teks.
6. Gunakan Copy; halaman juga menampilkan tindakan Pull dan QR Code.

Pelajaran produk: satu pengenal bersama cukup untuk membuat pemindahan lintas perangkat terasa ringan. Tidak perlu memaksa registrasi atau memasangkan perangkat.

Keputusan untuk ClipDock:

| Temuan pada referensi                                   | Keputusan ClipDock                                                   | Alasan                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------ |
| Satu area untuk menyimpan dan mengambil                 | Tab Kirim dan Terima dengan state terpisah                           | Mengurangi kesalahan arah transfer                     |
| Kode otomatis atau custom                               | Pertahankan keduanya; kode otomatis diprioritaskan                   | Menyeimbangkan kemudahan dan keamanan                  |
| Instruksi menyebut pengambilan otomatis saat kode diisi | Pengambilan hanya setelah tombol Terima ditekan                      | Menghindari konsumsi konten sekali pakai tanpa sengaja |
| Copy, Paste, dan QR tersedia sebagai tindakan           | Tindakan kontekstual dengan feedback dan fallback                    | Menangani keterbatasan API browser                     |
| Halaman mempromosikan keamanan secara umum              | Jelaskan enkripsi server, akses melalui kode, dan batas sekali ambil | Menghindari janji keamanan yang tidak terbukti         |

Desain, copywriting, ikon, dan struktur komponen dibuat sendiri. Tidak menyalin identitas visual atau source code referensi. Enkripsi, retensi internal, rate limit, dan mekanisme sekali ambil milik referensi tidak diasumsikan telah diverifikasi.

## 3. Pengguna dan kebutuhan

| Pengguna                   | Situasi                         | Hasil yang dibutuhkan                            |
| -------------------------- | ------------------------------- | ------------------------------------------------ |
| Pengguna mobile dan laptop | Memindahkan tautan atau catatan | Selesai tanpa login dan instalasi                |
| Developer                  | Memindahkan snippet singkat     | Indentasi utuh, bahasa dipilih, tampilan terbaca |
| Pengguna perangkat bersama | Mengirim teks sementara         | Kontrol masa berlaku dan sekali ambil            |

User stories utama:

- Sebagai pengirim, saya dapat menempel teks dan membuat kiriman tanpa akun.
- Sebagai pengirim, saya dapat memilih kode otomatis atau custom yang belum dipakai.
- Sebagai penerima, saya dapat memasukkan kode dan mengambil isi secara eksplisit.
- Sebagai pengirim, saya dapat membagikan kode atau link setelah penyimpanan berhasil.
- Sebagai pengguna, saya dapat mengetahui apakah kiriman tersedia, sudah tidak tersedia, gagal disimpan, atau dibatasi sementara.
- Sebagai pengguna keyboard atau pembaca layar, saya dapat menyelesaikan seluruh alur utama.

## 4. Ruang lingkup rilis

MVP mencakup F01–F06, F10–F12, dan F14. Rilis fitur lengkap menambahkan F07, F09, dan F13; F08 (QR) dibatalkan. Kontrol keamanan dasar termasuk dalam MVP; ini bukan pernyataan bahwa aplikasi telah lulus audit keamanan.

| ID   | Kebutuhan                   | Prioritas  | Acceptance criteria                                                                                                                                                     |
| ---- | --------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01  | Kirim teks tanpa login      | MVP        | Konten nonkosong tersimpan dan dapat diambil dari browser terpisah                                                                                                      |
| F02  | Kode otomatis               | MVP        | Server menghasilkan 12 karakter acak kriptografis; collision tidak menimpa data                                                                                         |
| F03  | Custom code                 | MVP        | Kode 8–32 karakter tervalidasi; konflik memberi 409 dan mempertahankan draft                                                                                            |
| F04  | Terima dengan kode          | MVP        | Tombol Terima mengambil isi; mengetik atau membuka halaman tidak mengambil isi                                                                                          |
| F05  | Copy dan Paste              | MVP        | Berhasil memberi feedback; izin ditolak menyediakan instruksi manual                                                                                                    |
| F06  | Waktu kedaluwarsa           | MVP        | Pilihan 5 menit, 1 jam, 24 jam; default 5 menit; akses setelah expiry selalu ditolak                                                                                    |
| F07  | Link dan native share       | Dihentikan | Tombol bagikan dan link share dihapus; hanya kode akses yang disalin (Copy code)                                                                                        |
| F08A | Beberapa clipboard per kode | Lengkap    | Default satu clipboard; tombol Add clipboard menambah hingga 5 dengan tipe masing-masing; kadaluarsa dan sekali ambil berlaku untuk seluruh kode; batas 64 KiB gabungan |
| F09  | Syntax highlighting         | Lengkap    | Bahasa yang didukung ditampilkan tanpa mengeksekusi HTML/kode; Copy meneruskan string asli, tetapi OS dapat menormalkan newline                                         |
| F10  | Sekali ambil                | MVP        | Default nonaktif di form Send; pengujian dua request serentak untuk kiriman aktif menunjukkan paling banyak satu pengambilan berhasil; salinan penerima tidak dibatasi  |
| F11  | Tema terang dan gelap       | MVP        | Mengikuti sistem pada kunjungan pertama; preferensi manual bertahan                                                                                                     |
| F12  | Responsif dan aksesibel     | MVP        | Alur utama berjalan pada lebar 360px hingga desktop dan keyboard saja                                                                                                   |
| F13  | Tipe URL dan code           | Lengkap    | URL hanya http/https; code menyimpan bahasa; teks biasa tetap tersedia                                                                                                  |
| F14  | Enkripsi dan rate limiting  | MVP        | Isi konten dienkripsi sebelum disimpan; metadata tetap terbaca; limit berbasis database; akses tabel anon ditolak dan harus diverifikasi pada Supabase sebelum rilis    |

Teks biasa sudah dapat berisi URL atau kode pada MVP. Mode URL dan Code menambah validasi serta presentasi pada rilis lengkap.

Di luar lingkup v1: file/gambar, akun, sinkronisasi clipboard otomatis, browser extension, kolaborasi realtime, pencarian publik, riwayat server, password tambahan, penghapusan jarak jauh oleh pengirim, E2EE, dan editor IDE penuh.

## 5. Aturan produk bersama

Nilai di bagian ini menjadi acuan semua dokumen dan nantinya dipusatkan dalam modul konfigurasi aplikasi.

| Parameter          | Ketetapan v1                                                                      |
| ------------------ | --------------------------------------------------------------------------------- |
| Bahasa UI          | English; programming language names remain standard                               |
| Tipe konten        | `text`, `url`, `code`; default `text`                                             |
| Batas isi          | 64 KiB / 65.536 byte UTF-8                                                        |
| Batas request JSON | 96 KiB / 98.304 byte sebelum parsing                                              |
| Kode otomatis      | 12 karakter, alfabet `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`                           |
| Kode custom        | 8–32 karakter; karakter pertama A–Z atau 0–9, sisanya A–Z, 0–9, atau tanda hubung |
| Normalisasi kode   | Trim awal/akhir dan uppercase; spasi internal ditolak                             |
| Expiry             | `600`, `1800`, atau `3600` detik; default `600`                                   |
| Sekali ambil       | Nonaktif secara default di form Send; dapat diaktifkan sebelum mengirim           |
| Rate kirim         | Maksimal 20 request per identitas IP per menit                                    |
| Rate terima        | Maksimal 60 request per identitas IP per menit                                    |
| Jendela rate limit | Fixed window 60 detik di database; percobaan gagal ikut dihitung                  |
| Cleanup            | Setiap 5 menit untuk kiriman kedaluwarsa dan bucket limiter lama                  |
| Link               | Dihentikan; kode tidak lagi dimasukkan ke URL                                     |
| Bahasa snippet     | Plain text, JavaScript, TypeScript, JSON, HTML, CSS, Python, SQL, Bash            |

Konten whitespace-only ditolak, tetapi teks valid tidak di-trim atau diubah newline-nya. Batas byte diperiksa pada server dan ditampilkan di editor. Kode adalah bearer credential: siapa pun yang mengetahuinya dapat mengambil isi. Custom code yang mudah ditebak memperlemah kerahasiaan; UI menyarankan kode otomatis.

Batas isi terdekode dan batas body JSON mentah berlaku bersamaan. Representasi JSON yang sangat banyak memakai escape dapat mencapai batas request sebelum batas isi; draft dipertahankan dan pengguna mendapat penjelasan payload terlalu besar.

Kiriman yang sudah dibuat tidak dapat diedit atau ditimpa. Kiriman sekali pakai dihapus dari tabel aktif dalam transaksi pengambilan, sebelum respons dikirim. Ini berarti **sekali ambil**, bukan jaminan bahwa hanya satu orang dapat membaca atau menyalin konten.

Jika respons hilang setelah pengambilan berhasil di database, isi sekali pakai dapat hilang bagi penerima. UI tidak melakukan retry otomatis dan menerangkan risiko sebelum konfirmasi. Tombol Copy setelah menerima tidak mengakses server lagi.

## 6. Alur utama

### Kirim

1. Buka tab Kirim; pilih Teks, URL, atau Code.
2. Ketik atau tempel isi; pilih bahasa bila mode Code.
3. Gunakan kode otomatis atau aktifkan custom code.
4. Pilih expiry dan sekali ambil.
5. Tekan Kirim clipboard; disable submit selama request berjalan.
6. Tampilkan kode definitif, waktu berakhir, link, serta tindakan Salin dan Bagikan hanya setelah server sukses.
7. Kirim lagi membuat draft baru. Tidak ada riwayat konten tersimpan di browser.

### Terima

1. Buka tab Terima atau tautan.
2. Isi kode; link hanya mengisi field setelah dibaca di client.
3. Baca peringatan bahwa pengambilan dapat menghapus konten.
4. Tekan Terima clipboard satu kali.
5. Tampilkan hasil, metadata, dan Salin isi; buka URL hanya setelah tindakan pengguna.
6. Untuk kode tidak ditemukan, kedaluwarsa, atau sudah diambil, tampilkan pesan umum yang sama.

### Gangguan

- Konflik kode: draft tetap ada; sarankan kode lain atau otomatis.
- Jaringan putus saat kirim: hasil belum pasti; jangan tampilkan sukses atau retry otomatis.
- Jaringan putus saat terima: jelaskan kiriman sekali pakai mungkin sudah terambil.
- Rate limit: tampilkan waktu tunggu dari `Retry-After`.
- Database tidak tersedia: tampilkan kegagalan sementara; jangan beralih ke penyimpanan in-memory.

## 7. Kualitas dan keamanan

- TLS wajib di produksi. Konten dienkripsi AES-256-GCM sebelum disimpan; kunci hanya di server.
- Ini bukan end-to-end encryption: server aplikasi dapat mendekripsi konten saat melayani penerimaan.
- Konten, kode, link berkode, dan IP mentah tidak masuk log aplikasi atau analytics.
- Tidak ada daftar kiriman publik atau akses browser langsung ke Supabase.
- GET, crawler, dan link preview tidak boleh mengonsumsi konten.
- URL dibuka dengan `noopener noreferrer`; tidak ada fetch preview server untuk URL pengguna.
- Aplikasi menyimpan draft dan hasil di state halaman, tanpa menulis konten ke localStorage, sessionStorage, atau IndexedDB. Preferensi tema disimpan. Perilaku pemulihan browser, ekstensi, salinan penerima, dan riwayat clipboard perangkat berada di luar kendali aplikasi.
- Kegagalan cleanup tidak mengaktifkan kembali kiriman expired; expiry diperiksa dalam transaksi pengambilan.
- Penghapusan tabel aktif tidak menjamin penghapusan seketika dari backup atau perangkat penerima; batas ini dijelaskan di halaman privasi.

Target kualitas, belum merupakan hasil pengukuran: WCAG 2.2 AA untuk alur utama; p95 API di bawah 1 detik pada 20 request/detik selama 5 menit dengan server dan database satu region; LCP mobile di bawah 2,5 detik dan CLS di bawah 0,1 pada profil uji yang dicatat.

## 8. Ukuran keberhasilan dan gerbang rilis

Keberhasilan fungsional ditentukan oleh matriks uji pada [rencana implementasi](IMPLEMENTATION_PLAN.md), terutama pengambilan lintas browser, concurrency sekali ambil, expiry, dan penolakan akses database anonim.

Metrik operasional: jumlah request dan hasil per endpoint/status, latency histogram, frekuensi 429/503, jumlah cleanup gagal. Tidak mengumpulkan isi, kode, IP mentah, atau user identifier. Target awal availability adalah sasaran operasional, bukan SLA yang dijanjikan sebelum data produksi tersedia.

Rilis publik diblokir jika belum ada Supabase terkonfigurasi, migrasi teruji, pengujian browser nyata, limiter terdistribusi, secret terpasang, cleanup terjadwal, dan verifikasi HTTPS. Semua fitur prioritas Lengkap harus selesai sebelum produk dinyatakan memenuhi seluruh permintaan awal.

## 9. Dependensi dan status saat ini

Implementasi lokal tersedia dengan Next.js, dependency terpasang, migrasi/RPC dijalankan pada PGlite PostgreSQL, serta pengujian lokal yang dicatat di IMPLEMENTATION_PLAN.md. Proyek Supabase dan deployment publik belum dikonfigurasi. Pengujian lokal bukan bukti bahwa gateway Supabase, konfigurasi proxy, retensi provider, kinerja produksi, atau seluruh perangkat/browser telah diverifikasi. Konfigurasi dan pengujian staging tetap diperlukan sebelum rilis publik.

Perubahan requirement harus memperbarui dokumen terkait dalam perubahan yang sama. Product scope mengacu ke dokumen ini; detail kontrak implementasi mengacu ke ARCHITECTURE; konflik lintas dokumen harus diselesaikan sebelum coding.
