# Mesin Instagram native — Roti Manis

## Cara kerja

Pilih Instagram → Profil, Story, atau Sorotan. Masukkan username, lalu Roti memanggil backend Netlify dan menampilkan data JSON/media yang benar-benar diterima.

Urutan Profil:
1. AnonyIG REST API jika `ANONYIG_API_TOKEN` tersedia.
2. Instagram web profile.
3. Bibliogram.
4. yt-dlp sebagai best-effort.

Urutan Story/Sorotan:
1. AnonyIG REST API jika `ANONYIG_API_TOKEN` tersedia.
2. Fallback Story lama yang memang aktif/terkonfigurasi.

AnonyIG REST API dipanggil melalui `POST https://scraperapi.to/scrape/instagram-scraper/{method}` dengan header `Authorization: Bearer ...`. Token hanya dibaca server-side dari Environment Variables Netlify. Method yang dipakai adalah `userInfo`, `posts`, `stories`, `highlights`, dan `highlightStories`.

## Scramjet dan situs viewer

Scramjet adalah proxy browser untuk membuka halaman web. Ia bukan layanan data JSON; halaman lintas-domain tidak dapat dibaca oleh JavaScript Roti tanpa dukungan API atau pesan khusus dari situs tersebut. Karena itu menu browser Scramjet tidak lagi menjadi jalur pencarian utama dan service Scramjet tidak diperlukan untuk Profil/Story/Sorotan native.

Sebagian besar URL viewer yang dikirim pengguna adalah formulir web. Roti tidak mengirim username ke semua situs secara tersembunyi atau mengikis HTML mereka. Integrasi dilakukan lewat API yang mendokumentasikan endpoint JSON.

## Batasan

- API AnonyIG memerlukan token. Paket gratis yang dipublikasikan mencantumkan 1.000 request/bulan dan rate limit 2 request/detik; cek status dan harga terbaru di console penyedia.
- Akun privat, Close Friends, dan konten yang tidak tersedia secara publik tidak dapat diakses.
- Story yang sudah kedaluwarsa tidak dijanjikan bisa diambil.
- Jika semua sumber gagal, Roti menampilkan status gagal; tidak membuat statistik, profil, maupun media palsu.

## Aktivasi

Ikuti `ANONYIG-API-SETUP.md`. Setelah token tersimpan di Environment Variables Netlify dan situs di-deploy ulang, `/.netlify/functions/api?a=ping` harus menunjukkan `env.ANONYIG_API_TOKEN: true`.
