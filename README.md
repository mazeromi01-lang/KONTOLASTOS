# Roti Manis — Scramjet statis + Wisp publik

Roti Manis tetap menggunakan GitHub untuk source code dan Netlify untuk hosting website serta Netlify Functions. **Tidak ada service Render, Cloudflare Worker, VPS, atau server hosting tambahan yang harus dibuat oleh pemilik proyek.**

## Alur Instagram

1. Pengguna memasukkan username satu kali pada kolom pencarian Instagram di Roti.
2. Netlify menyajikan panel browser Scramjet yang sudah dibangun sebagai file statis pada `/scramjet/`.
3. Scramjet mencoba daftar endpoint Wisp publik secara otomatis. Setiap endpoint diuji dengan permintaan HTTPS melalui transport libcurl; endpoint yang gagal dilewati.
4. Setelah transport berhasil, browser Scramjet membuka situs viewer, mengisi form username yang dikenali, dan menjalankan pencarian satu per satu.
5. Hasil yang berhasil dibaca dan cocok dengan username dikirim kembali ke halaman Roti lewat `postMessage`.

Otomasi ini memakai DOM browser, bukan AI model bahasa dan bukan kursor mouse sistem operasi. CAPTCHA, login, pembatasan 403/429, halaman yang berubah, dan situs yang tidak menyediakan form yang dikenali akan dilewati. Hasil dari 20 situs tidak dijamin.

## Deploy

1. Upload seluruh isi proyek ke root repository GitHub yang terhubung ke Netlify.
2. Pastikan Netlify memakai Base directory kosong, Build command `npm run build`, Publish directory `public`, Functions directory `netlify/functions`, dan Node.js 22.
3. Commit perubahan. Netlify akan menjalankan build secara otomatis.
4. Build mengunduh binary yt-dlp dan paket browser Scramjet, lalu menyalin file runtime ke folder `public/` sebelum deploy.
5. Setelah status Netlify `Published`, buka website Roti Manis dan coba menu Instagram.

Tidak ada langkah membuat Blueprint Render atau mengisi kartu kredit pada platform hosting lain. Paket Scramjet dibangun saat Netlify menjalankan build, sehingga tidak perlu menambahkan folder `node_modules` ke GitHub.

## Wisp publik

Daftar endpoint yang dicoba di browser (urutan bisa berubah mengikuti file `scramjet-proxy/public/bootstrap-init.js`):

- `wss://anura.pro`
- `wss://webmc.xyz/api/wisp`
- `wss://holyunblocker.org/wisp/`
- `wss://fern.best/wisp/`
- `wss://eu-central.wisp.q13x.com/`
- `wss://se-asia.wisp.q13x.com/`
- `wss://us-east.wisp.q13x.com`
- `wss://wisp.webmc.xyz/`

Alamat ini merupakan relay komunitas pihak ketiga, bukan layanan yang dikelola Roti. Daftarnya berasal dari diskusi komunitas Scramjet/Wisp dan bukan jaminan uptime. Browser menguji relay dengan request HTTPS sederhana sebelum memilihnya. Jika semua gagal, Scramjet menampilkan error dan pencarian tidak dilanjutkan.

Relay publik tidak memiliki SLA dan dapat berubah, penuh, tidak kompatibel, atau berhenti beroperasi. Operator relay dapat melihat metadata koneksi dan domain tujuan. Jangan masukkan password Instagram, OTP, cookie, token, atau informasi rahasia. Gunakan hanya akun dan konten publik.

## Struktur penting

```text
roti-manis/
├── public/
│   ├── index.html
│   └── sw.js                       # dibuat/ditimpa saat build
├── scramjet-proxy/public/
│   ├── index.html                  # template UI browser
│   ├── app.js                      # otomasi form & pengumpulan hasil
│   └── bootstrap-init.js           # pemilih relay Wisp publik
├── netlify/functions/
├── scripts/
│   ├── install-ytdlp.mjs
│   └── install-scramjet.mjs        # unduh runtime Scramjet saat build
├── netlify.toml
└── package.json
```

## Build dan tes lokal

```bash
npm install
npm run check
npm test
npm run build
```

`npm run build` membutuhkan akses internet saat build untuk mengunduh paket npm Scramjet dan binary yt-dlp. Aset hasil build akan muncul di `public/controller/`, `public/scramjet/`, `public/utils/`, `public/libcurl/`, dan `public/sw.js`.

## Batasan

- Wisp publik adalah relay bersama yang dikelola pihak lain; Roti tidak bisa menjamin ketersediaannya.
- Semua endpoint dicoba otomatis, tetapi daftar endpoint di komunitas bisa kedaluwarsa.
- Situs viewer bisa mengganti desain, menambahkan CAPTCHA, memblokir trafik proxy, atau menerapkan batas gratis.
- Roti hanya menampilkan data yang benar-benar terbaca dan cocok; tidak membuat statistik/profil palsu.
- Akun privat dan Close Friends tidak dapat diakses.
- AnonyIG REST API (bila dipakai oleh adapter opsional) bukan API resmi Meta/Instagram dan membutuhkan token terpisah. Jalur Scramjet publik tidak membutuhkan token itu.

## Lisensi

Scramjet dan `proxy-bootstrap` didistribusikan di bawah AGPL-3.0-only. Pertahankan atribusi dan ketentuan lisensi saat memodifikasi/menyediakan runtime. Wisp JS merupakan dependency dari `proxy-bootstrap`; periksa lisensi upstream pada saat redistribusi.
