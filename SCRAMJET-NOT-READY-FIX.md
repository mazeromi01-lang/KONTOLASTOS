# Perbaikan Browser Scramjet tidak mengirim sinyal siap

## Penyebab yang diperiksa

- Konfigurasi relay utama sebelumnya memakai `wss://anura.pro` tanpa path `/wisp/`. Static Scramjet build yang terdokumentasi oleh proyek komunitas menggunakan `wss://anura.pro/wisp/`.
- Beberapa alamat relay lain sebelumnya tidak mempunyai trailing slash, yang ditolak oleh validasi URL Libcurl transport.
- Halaman Roti sebelumnya menunggu pesan `ready` tanpa memeriksa apakah aset Scramjet benar-benar ada di hasil deploy Netlify. Jika build tidak membuat berkas-berkas itu, pengguna hanya melihat timeout umum.

## Perubahan

- Menggunakan `wss://anura.pro/wisp/` sebagai kandidat pertama, menormalisasi path kandidat lain, dan tetap menguji setiap relay sebelum dipakai.
- Status tahap bootstrap dikirim ke halaman Roti.
- Build Scramjet sekarang memeriksa seluruh aset penting dan menghasilkan `/scramjet/asset-manifest.json`. Build harus gagal jika aset inti hilang atau ukurannya tidak masuk akal.
- Roti memeriksa semua aset dan manifest sebelum membuka iframe, lalu menampilkan file/HTTP status yang gagal, bukan pesan timeout umum.
- Menambahkan header MIME untuk WASM dan JavaScript.

## Aktivasi

1. Upload semua isi ZIP ini ke root repository GitHub Roti Manis dan commit.
2. Tunggu deploy Netlify berstatus Published.
3. Buka `https://DOMAIN-ROTI/scramjet/asset-manifest.json`. Harus muncul JSON `"ok": true` dan daftar aset.
4. Hard refresh website Roti. Jika browser menyimpan service worker lama, buka DevTools > Application > Service Workers > Unregister, lalu reload.
5. Cari username Instagram lagi.

Jika manifest tidak bisa dibuka, lihat Netlify Deploy log dan cari kegagalan pada `npm run build`, terutama `Preparing Scramjet browser packages` atau `Failed to prepare Scramjet static assets`.

Public Wisp relays are third-party shared services. Availability is not guaranteed; no credentials, cookies, OTPs, or private data should be sent through them.
