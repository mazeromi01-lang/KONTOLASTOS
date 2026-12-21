# Ringkasan Mesin Cerdas Instagram Roti

- Scramjet tidak lagi dipakai sebagai mesin pencarian data Instagram. Scramjet hanya memuat situs web lewat browser dan tidak mengubah konten lintas-domain menjadi data JSON untuk kartu Roti.
- Mesin utama data terstruktur adalah adapter AnonyIG REST API di `netlify/functions/instagram-providers.js`.
- Profil memanggil `userInfo` dan mencoba `posts`; hasil profil, statistik yang benar-benar tersedia, avatar, bio, dan media dikirim sebagai JSON untuk dirender di halaman Roti.
- Story memanggil `stories`; hanya media yang benar-benar dikembalikan API yang ditampilkan.
- Sorotan memanggil `highlights`, kemudian `highlightStories` untuk koleksi yang belum berisi item.
- Token dibaca di server dari environment variable `ANONYIG_API_TOKEN`. Token tidak ditanam ke HTML, tidak dikirim ke browser, dan bukan password Instagram.
- Tanpa token, API belum aktif. Roti memberi pesan penyiapan dan tidak membuat profil/statistik palsu. Fallback yang lama tetap boleh mencoba sumber yang telah tersedia, tetapi kegagalan Instagram 429 tidak dipaksa berulang.
- Konten privat, Close Friends, Story yang sudah kedaluwarsa, atau media yang tidak diberikan penyedia tetap tidak dapat ditampilkan.

## Pengaktifan

Ikuti `ANONYIG-API-SETUP.md`: dapatkan token dari konsol AnonyIG, pasang `ANONYIG_API_TOKEN` pada Environment Variables Netlify, lalu deploy ulang. Verifikasi dengan `?a=ping` dan `?a=igproviders`.

## Pengujian lokal

`npm run check` dan `npm test` memeriksa sintaks, UI native, adapter AnonyIG dengan respons tiruan, serta route Netlify melalui mock HTTP. Tes ini tidak menggantikan tes live; perlu token API yang valid dan kuota tersedia untuk memastikan respons aktual penyedia.
