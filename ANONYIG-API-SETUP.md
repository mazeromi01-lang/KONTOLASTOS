# Mengaktifkan Mesin Instagram Roti Cerdas

Roti Manis sekarang memakai AnonyIG REST API sebagai sumber data terstruktur untuk Profil, postingan, Story, dan Sorotan. Respons JSON diproses di backend Netlify lalu dirender langsung di halaman Roti. Scramjet hanya proxy browser; ia tidak mengubah halaman viewer menjadi JSON sehingga bukan mesin data native.

## 1. Ambil token API

1. Buka halaman API AnonyIG: https://anonyig.com/en/api/.
2. Tekan **Get API key** dan buat akun API pada console yang dibuka.
3. Ambil token pada bagian Integrations.
4. Paket gratis yang dipublikasikan AnonyIG mencantumkan 1.000 permintaan per bulan dan 2 permintaan per detik. Cek kuota dan harga di console sebelum pemakaian rutin.

## 2. Simpan token di Netlify

1. Buka Netlify → situs Roti Manis → Site configuration → Environment variables.
2. Tambahkan variable:
   - Key: `ANONYIG_API_TOKEN`
   - Value: token API dari console AnonyIG.
3. Jangan menaruh token di `public/index.html`, GitHub, atau file ZIP.
4. Simpan lalu jalankan **Deploy site** agar Function memuat variable baru.

Token API AnonyIG bukan password Instagram. Jangan pernah memasukkan password Instagram, cookie, atau kode OTP ke situs viewer pihak ketiga.

## 3. Uji integrasi

Setelah deploy, buka:

`https://ALAMAT-SITUS-ROTI/.netlify/functions/api?a=ping`

Di JSON respons, cari `env.ANONYIG_API_TOKEN`; nilainya harus `true`.

Lalu buka:

`https://ALAMAT-SITUS-ROTI/.netlify/functions/api?a=igproviders`

`providers.anonyig_api` harus `true`.

Setelah itu buka Roti Manis → Instagram → Profil / Story / Sorotan dan cari username akun publik. Sumber yang berhasil akan tercantum sebagai `AnonyIG REST API` pada hasil profil/media.

## 4. Batas penggunaan

- Hanya konten publik yang dapat ditampilkan.
- Story hanya tersedia ketika akun sedang memiliki Story aktif dan API berhasil mengembalikannya.
- Sorotan memerlukan request tambahan untuk mengambil isi setiap koleksi.
- Token dan kuota dikelola oleh akun API milik pemilik Roti.
- Bila API mengembalikan 401/403, periksa token. Bila 429, periksa kuota dan rate limit. Jangan melakukan percobaan berulang secara agresif.
- Situs lain pada daftar pengguna sebagian besar hanya menyediakan form web. Tanpa API JSON dan izin integrasi, halaman itu tidak dapat dijadikan backend native yang hasilnya dibaca Roti.
