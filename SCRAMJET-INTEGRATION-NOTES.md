# Catatan integrasi Scramjet statis

Scramjet runtime, Controller, Utils, dan Libcurl Transport diambil saat Netlify build menggunakan `@mercuryworkshop/proxy-bootstrap`. Skrip `scripts/install-scramjet.mjs` menyalin bundle ke folder static `public/` dan membuat service worker root di `/sw.js`.

`public/scramjet/bootstrap-init.js` menginisialisasi Controller dan menguji daftar relay Wisp publik satu per satu dengan request `https://example.com/`. Relay yang gagal dilewati. Jika seluruh relay gagal, halaman melaporkan kesalahan dan tidak menganggap browser siap.

Roti tetap di Netlify. Tidak ada endpoint server Render/Cloudflare yang dikonfigurasi. Relay publik adalah layanan eksternal yang dapat berubah, overload, atau tidak tersedia; jangan masukkan data login ke situs viewer.
