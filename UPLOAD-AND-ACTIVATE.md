# Upload dan aktifkan Scramjet tanpa Render

Roti Manis memakai GitHub + Netlify saja untuk hosting. Scramjet disiapkan sebagai aset statis saat Netlify build; koneksi keluar menggunakan Wisp publik yang dipilih otomatis oleh browser.

## GitHub

1. Ekstrak ZIP.
2. Upload seluruh isi folder ke root repository GitHub yang sudah terhubung ke Netlify.
3. Timpa file proyek lama bila diminta, lalu commit perubahan.
4. Jangan upload folder `node_modules`; jangan hanya upload folder `public`.

## Netlify

Periksa Site configuration → Build & deploy → Build settings:

- Base directory: kosong (root repository)
- Build command: `npm run build`
- Publish directory: `public`
- Functions directory: `netlify/functions`
- Node.js: `22`

Lalu jalankan Deploys → Trigger deploy → Deploy site, atau tunggu deploy otomatis dari GitHub.

Pada proses build, `scripts/install-scramjet.mjs` memanggil `proxy-bootstrap` untuk mengunduh runtime browser, menyalin file Scramjet/Controller/Libcurl ke `public/`, dan membuat `public/sw.js`. Tidak perlu membuat server Scramjet terpisah.

## Tes

Setelah status deploy `Published`:

1. Buka domain Netlify Roti Manis.
2. Masuk menu Instagram → Profil.
3. Masukkan username publik tanpa `@` atau dengan `@`.
4. Tekan Cari.
5. Panel Scramjet akan menguji relay Wisp publik. Setelah relay lolos tes koneksi, Roti mencoba situs viewer satu per satu.

Jika semua Wisp gagal, pesan error akan menyebutkan bahwa tidak ada relay publik yang bisa dipakai. Ini berarti daftar relay publik sedang tidak tersedia dari jaringan/browser saat itu; bukan berarti perlu membuat akun hosting baru.

## Keamanan

Relay Wisp publik dikelola pihak ketiga dan dapat melihat metadata koneksi/domain tujuan. Jangan masukkan password Instagram, OTP, cookie, token, atau data rahasia. Gunakan hanya konten publik. CAPTCHA, login, 403/429, dan penolakan situs tidak ditembus.
