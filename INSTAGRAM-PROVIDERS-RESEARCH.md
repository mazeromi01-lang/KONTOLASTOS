# Riset integrasi mesin Instagram — Roti Manis

Tanggal pemeriksaan: 21 Desember 2026

## Kesimpulan teknis

Roti membutuhkan sumber yang mengembalikan JSON atau media langsung agar bisa menampilkan hasil native. Website viewer yang hanya menyediakan formulir pencarian tidak otomatis menjadi API untuk backend. Scramjet dapat memuat halaman sebagai browser proxy, tetapi tidak memberi Roti akses JavaScript ke DOM lintas-domain dan bukan mesin data.

**AnonyIG menyediakan REST API JSON** yang paling mudah diintegrasikan ke kode server Roti saat ini. Dokumentasi resminya mencantumkan method `userInfo`, `posts`, `stories`, `highlights`, dan `highlightStories`, endpoint `https://scraperapi.to/scrape/instagram-scraper/{method}`, metode POST JSON, serta header `Authorization: Bearer YOUR_API_TOKEN`. Paket gratis yang dipublikasikan adalah 1.000 request per bulan, 2 request per detik. Cek kuota dan ketentuan terkini di console penyedia.

StoriesIG.info juga mendokumentasikan MCP untuk profil, post, Story, dan Highlights, tetapi koneksi MCP menggunakan OAuth dan REST API mengarahkan integrator untuk menghubungi penyedia. MCP bukan endpoint REST biasa yang dapat dipanggil dari Netlify tanpa implementasi OAuth/session client.

## Penilaian sumber pengguna

| Sumber | Yang tersedia | Status untuk backend Roti |
|---|---|---|
| AnonyIG API (`anonyig.com/en/api`) | REST API JSON untuk profil, post, Story, Highlights | Terintegrasi; perlu `ANONYIG_API_TOKEN` server-side |
| AnonyIG MCP | MCP untuk profil, post, Reel, Story, Highlights | Tidak dipakai; memerlukan OAuth client/session |
| StoriesIG.info MCP | MCP tools untuk profil, post, Story, Highlights, media | Tidak dipakai langsung; OAuth |
| StoriesIG.info REST API | Halaman API minta integrator menghubungi penyedia | Belum terintegrasi; belum ada kredensial/kontrak akses khusus |
| FastDL / Apify actor | Endpoint actor terpisah dengan bearer token | Opsional; membutuhkan token dan berpotensi berbayar |
| Instagram Graph API Meta | Akun profesional dengan otorisasi/permission yang sesuai | Bukan API umum untuk semua akun konsumen |
| insta-stories-viewer.com | Viewer berbasis halaman/form | Tidak ada kontrak JSON publik yang dipakai proyek |
| storiesig.com | Viewer berbasis halaman/form | Tidak disamakan dengan StoriesIG.info; belum ada API resmi yang terhubung |
| snapgram.io | Viewer/download berbasis halaman | Iframe/proxy tidak membuat hasilnya dapat dibaca sebagai JSON |
| igexport.com | Viewer/download | Terms melarang scraping otomatis/bulk; tidak dijadikan scraper |
| IQSaved, Path Social, AnonyViewer, Dolphin Radar, AnonyStory, AnonyIG.io, Insnoop, Inviziogram, AnonStories, Imginn | Halaman viewer/form | Tidak ada API publik yang dihubungkan oleh proyek ini |

## Implementasi Roti

- Backend `netlify/functions/instagram-providers.js` memanggil AnonyIG REST API dan menormalkan profil, postingan, Story, dan kelompok Sorotan.
- Token disimpan di Environment Variables Netlify, tidak dikirim ke browser.
- Profil memanggil `userInfo` dan mencoba mengambil postingan lewat `posts`.
- Story memanggil `stories`.
- Sorotan memanggil `highlights`, lalu mengambil isi tiap koleksi lewat `highlightStories` secara terbatas.
- Jika provider gagal, sumber fallback yang sudah ada tetap dijalankan sesuai aturan backend; tidak membuat data palsu.
- Menu Browser Scramjet dihapus dari jalur pencarian utama. Service Scramjet tidak diperlukan untuk native profile/story/highlight.

## Batasan

- Hanya konten publik yang tersedia bagi provider.
- Token AnonyIG dan kuota penyedia harus dikonfigurasi sendiri oleh operator.
- Status lokal/test tidak menjamin provider selalu berhasil untuk setiap akun. Keberhasilan live bergantung pada API penyedia, kuota, rate limit, serta ketersediaan konten publik.
- Jangan pernah memasukkan password Instagram, OTP, atau cookie login ke website viewer pihak ketiga.

## Sumber resmi

- AnonyIG REST API: https://anonyig.com/en/api/
- AnonyIG MCP: https://anonyig.com/en/mcp/
- StoriesIG MCP: https://storiesig.info/en/mcp/
- StoriesIG API FAQ: https://storiesig.info/en/api-faq/
- Meta Instagram API: https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api
