# Otomasi Instagram Roti Manis melalui Scramjet statis

## Alur

- Input username dari menu Instagram Roti dikirim ke iframe same-origin `/scramjet/`.
- Halaman Scramjet menyiapkan runtime statis dan mencoba Wisp publik dari daftar yang dikonfigurasi.
- Setiap relay diuji memakai request HTTPS melalui LibcurlClient sebelum dipilih.
- Plugin Scramjet mengamati halaman top-level viewer, mencari input username, mengisinya, menjalankan form, dan membaca hasil publik yang sesuai.
- Hasil per situs dikirim ke parent Roti lewat `postMessage`.

## Batasan

Ini adalah otomasi DOM deterministik, bukan AI yang menggerakkan pointer komputer. Situs yang meminta login, OTP, CAPTCHA/verifikasi, membatasi request (403/429), atau tidak punya form yang dikenal akan dilewati. Tidak ada upaya melewati pembatasan akses.

Roti mencoba sumber secara berurutan dan menampilkan hanya hasil yang lolos pencocokan username serta memiliki informasi/media/link yang terbaca. Tidak ada jaminan semua sumber akan berhasil.

## Hosting tanpa Render

Semua UI dan aset Scramjet dibangun ke folder `public/` saat Netlify menjalankan `npm run build`. Tidak ada server Node Scramjet terpisah, tidak ada `render.yaml`, dan tidak ada akun layanan hosting tambahan. Wisp berasal dari relay komunitas pihak ketiga; uptime dan privasinya tidak dijamin oleh Roti.
